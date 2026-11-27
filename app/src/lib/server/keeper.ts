import { createPublicClient, createWalletClient, http, parseAbi, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { base, baseSepolia } from "viem/chains";
import { DEPLOYMENT, STOCK_DEPLOYMENT } from "../generated";
import { STOCKS } from "../stocks";

/**
 * Serverless port of services/keeper: one idempotent tick that keeps the oracle fresh.
 * It reads on-chain ages first and only sends a transaction when a feed actually needs it,
 * so calling it often (or from many browsers at once) costs RPC reads, not gas.
 * Requires KEEPER_PRIVATE_KEY (a key holding only KEEPER_ROLE on ManualOracleAdapter).
 */

const ORACLE = DEPLOYMENT.ManualOracleAdapter as `0x${string}`;
const EQ = STOCK_DEPLOYMENT.EquitySessionOracle as `0x${string}`;
const HEARTBEAT = 480; // s, below the 600 s stale knee
const CLOSED_HEARTBEAT = 6 * 3600;
const DEVIATION_BPS = 10;
const MAX_SOURCE_AGE_S = 26 * 3600;

const FEEDS = [
  { code: "EUR", token: DEPLOYMENT.mEURC as `0x${string}` },
  { code: "MXN", token: DEPLOYMENT.mMXN as `0x${string}` },
  { code: "BRL", token: DEPLOYMENT.mBRL as `0x${string}` },
] as const;

/** Coinbase tokenized stocks on Base mainnet: Chainlink NAV feeds (8 decimals). */
const NAV_FEEDS: Record<string, `0x${string}`> = {
  AAPL: "0x787f13dEa48Db0897CbCDD985de77809D837F988",
  NVDA: "0x04689a41629776563E6822F76f2e57D148d28513",
  TSLA: "0xFaf869185383a24F8cb00e27BdA6b63B9905DCb4",
  GOOGL: "0x5bF49E0ffA937CE2FfF033c739aD7C634c4D34F2",
  MSFT: "0xeB10A6c9aa7E537aEd766C08c35Dae35B321b18c",
  AMZN: "0x06A8E4b3aBB3B7543d8396FB2B763d22820cB295",
};

const oracleAbi = parseAbi([
  "function getPrice(address token) view returns ((uint256 price, uint256 conf, uint64 updatedAt, bool marketOpen))",
  "function setPrices(address[] tokens, uint256[] prices, uint256[] confs)",
  "function setMarketOpen(address token, bool open)",
]);
const feedAbi = parseAbi([
  "function latestRoundData() view returns (uint80, int256 answer, uint256, uint256 updatedAt, uint80)",
]);
const eqAbi = parseAbi(["function session(uint256 ts) view returns (uint8)"]);

/** FX trades 24/5: closed Friday 22:00 UTC to Sunday 22:00 UTC. */
export function fxMarketOpen(d: Date) {
  const day = d.getUTCDay();
  const h = d.getUTCHours() + d.getUTCMinutes() / 60;
  if (day === 6) return false;
  if (day === 5 && h >= 22) return false;
  if (day === 0 && h < 22) return false;
  return true;
}

async function fetchFxRates(): Promise<Record<string, number>> {
  const get = async (url: string) => {
    const r = await fetch(url, { signal: AbortSignal.timeout(8_000), cache: "no-store" });
    if (!r.ok) throw new Error(`${url} -> ${r.status}`);
    return r.json();
  };
  try {
    const j = await get("https://api.frankfurter.app/latest?from=USD&to=EUR,MXN,BRL");
    return { EUR: 1 / j.rates.EUR, MXN: 1 / j.rates.MXN, BRL: 1 / j.rates.BRL };
  } catch {
    const j = await get("https://open.er-api.com/v6/latest/USD");
    return { EUR: 1 / j.rates.EUR, MXN: 1 / j.rates.MXN, BRL: 1 / j.rates.BRL };
  }
}

const toWad = (x: number) => BigInt(Math.round(x * 1e12)) * 1_000_000n;

export type TickResult = { ok: boolean; txs: Hex[]; actions: string[]; error?: string };

let inflight: Promise<TickResult> | null = null;
let lastRun = 0;

/** Runs at most one tick at a time per instance, and at most one every 20 s. */
export function keeperTick(): Promise<TickResult> {
  if (inflight) return inflight;
  if (Date.now() - lastRun < 20_000) return Promise.resolve({ ok: true, txs: [], actions: ["throttled"] });
  lastRun = Date.now();
  inflight = runTick().finally(() => (inflight = null));
  return inflight;
}

async function runTick(): Promise<TickResult> {
  const key = process.env.KEEPER_PRIVATE_KEY as Hex | undefined;
  if (!key) return { ok: false, txs: [], actions: [], error: "KEEPER_PRIVATE_KEY not configured" };

  const transport = http(process.env.NEXT_PUBLIC_RPC_URL || "https://sepolia.base.org", { retryCount: 3 });
  const pub = createPublicClient({ chain: baseSepolia, transport });
  const wallet = createWalletClient({ chain: baseSepolia, transport, account: privateKeyToAccount(key) });
  const txs: Hex[] = [];
  const actions: string[] = [];

  try {
    const block = await pub.getBlock();
    const now = Number(block.timestamp);
    const open = fxMarketOpen(new Date(now * 1000));
    const onchain = await Promise.all(
      FEEDS.map((f) => pub.readContract({ address: ORACLE, abi: oracleAbi, functionName: "getPrice", args: [f.token] })),
    );

    // 1. Market-hours flags (this alone is what un-sticks weekend StalePrice reverts).
    for (const [i, f] of FEEDS.entries()) {
      if (onchain[i].marketOpen !== open) {
        const h = await wallet.writeContract({ address: ORACLE, abi: oracleAbi, functionName: "setMarketOpen", args: [f.token, open] });
        await pub.waitForTransactionReceipt({ hash: h });
        txs.push(h);
        actions.push(`${f.code}:${open ? "open" : "closed"}`);
      }
    }

    // 2. FX prices: heartbeat or deviation.
    const hb = open ? HEARTBEAT : CLOSED_HEARTBEAT;
    const needsFx = FEEDS.some((_, i) => now - Number(onchain[i].updatedAt) >= hb) || open;
    if (needsFx) {
      const rates = await fetchFxRates();
      const push = FEEDS.flatMap((f, i) => {
        const cur = Number(onchain[i].price) / 1e18;
        const age = now - Number(onchain[i].updatedAt);
        const dev = Math.abs(rates[f.code] / cur - 1) * 10_000;
        return age >= hb || (open && dev >= DEVIATION_BPS) ? [{ token: f.token, price: toWad(rates[f.code]), code: f.code }] : [];
      });
      if (push.length) {
        const h = await wallet.writeContract({
          address: ORACLE,
          abi: oracleAbi,
          functionName: "setPrices",
          args: [push.map((p) => p.token), push.map((p) => p.price), push.map((p) => p.price / 10_000n)],
        });
        await pub.waitForTransactionReceipt({ hash: h });
        txs.push(h);
        actions.push(`fx:${push.map((p) => p.code).join(",")}`);
      }
    }

    // 3. Stock Desk prices from Chainlink NAV feeds on Base mainnet. Never blocks the FX desk.
    try {
      const list = Object.values(STOCKS);
      const [session, onchainStocks] = await Promise.all([
        pub.readContract({ address: EQ, abi: eqAbi, functionName: "session", args: [BigInt(now)] }),
        Promise.all(list.map((s) => pub.readContract({ address: ORACLE, abi: oracleAbi, functionName: "getPrice", args: [s.address] }))),
      ]);
      const shb = Number(session) === 2 ? HEARTBEAT : CLOSED_HEARTBEAT;
      const due = list.filter((_, i) => now - Number(onchainStocks[i].updatedAt) >= shb || Number(session) === 2);
      if (due.length) {
        const mainnet = createPublicClient({ chain: base, transport: http(process.env.BASE_MAINNET_RPC_URL || "https://mainnet.base.org") });
        const refs = await Promise.all(
          due.map((s) =>
            NAV_FEEDS[s.key]
              ? mainnet.readContract({ address: NAV_FEEDS[s.key], abi: feedAbi, functionName: "latestRoundData" }).catch(() => null)
              : null,
          ),
        );
        const push = due.flatMap((s, j) => {
          const rd = refs[j];
          if (!rd || rd[1] <= 0n || now - Number(rd[3]) > MAX_SOURCE_AGE_S) return [];
          const i = list.indexOf(s);
          const ref = Number(rd[1]) / 1e8;
          const cur = Number(onchainStocks[i].price) / 1e18;
          const age = now - Number(onchainStocks[i].updatedAt);
          const dev = Math.abs(ref / cur - 1) * 10_000;
          return age >= shb || dev >= DEVIATION_BPS ? [{ token: s.address, price: rd[1] * 10_000_000_000n, key: s.key }] : [];
        });
        if (push.length) {
          const h = await wallet.writeContract({
            address: ORACLE,
            abi: oracleAbi,
            functionName: "setPrices",
            args: [push.map((p) => p.token), push.map((p) => p.price), push.map((p) => p.price / 10_000n)],
          });
          await pub.waitForTransactionReceipt({ hash: h });
          txs.push(h);
          actions.push(`stocks:${push.map((p) => p.key).join(",")}`);
        }
      }
    } catch (e) {
      actions.push(`stocks_error:${(e as Error).message?.slice(0, 80)}`);
    }

    return { ok: true, txs, actions: actions.length ? actions : ["fresh"] };
  } catch (e) {
    const err = e as { shortMessage?: string; message?: string };
    return { ok: false, txs, actions, error: err.shortMessage || err.message || String(e) };
  }
}
