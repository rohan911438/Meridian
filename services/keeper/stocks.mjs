// Stock Desk keeper module: mirrors real Coinbase tokenized-stock prices onto the Base Sepolia test mirrors.
//
// Price source, in order:
//   1. Chainlink NAV feeds for Coinbase tokenized stocks on Base mainnet (latestRoundData, 8 decimals)
//   2. Coinbase Tokenized Stocks API nav_price (https://api.coinbase.com/v1/tokenized-stocks, no key)
//
// The session (regular / pre / after / overnight / closed) is NOT decided here: EquitySessionOracle computes it
// on-chain from block.timestamp. The keeper only pushes prices and pulls the two safety levers:
//   - freeze a stock while Coinbase reports paused features (corporate action in progress)
//   - skip pushing when the source itself is stale, so the pool's own staleness limit kicks in
import { createPublicClient, http, parseAbi } from "viem";
import { base } from "viem/chains";

/** Coinbase tokenized stocks on Base mainnet (B20 tokens) mirrored by Meridian testnet tokens. */
export const MIRRORS = {
  AAPL: "0xb200000000000000000000C2e324d24d7eEcd1fb",
  NVDA: "0xb20000000000000000000078ee7ce2fE4908108C",
  TSLA: "0xb2000000000000000000001e800a7f5189430cD0",
  GOOGL: "0xb2000000000000000000002D0BA3164cc74f58B7",
  MSFT: "0xB200000000000000000000Ab99cFa739E253872B",
  AMZN: "0xb200000000000000000000d9192b6B456483C2E8",
};

/** Chainlink NAV feeds for those tokens on Base mainnet (from GET /v1/tokenized-stocks/nav-feeds, 2026-11-26). */
export const NAV_FEEDS = {
  AAPL: "0x787f13dEa48Db0897CbCDD985de77809D837F988",
  NVDA: "0x04689a41629776563E6822F76f2e57D148d28513",
  TSLA: "0xFaf869185383a24F8cb00e27BdA6b63B9905DCb4",
  GOOGL: "0x5bF49E0ffA937CE2FfF033c739aD7C634c4D34F2",
  MSFT: "0xeB10A6c9aa7E537aEd766C08c35Dae35B321b18c",
  AMZN: "0x06A8E4b3aBB3B7543d8396FB2B763d22820cB295",
};

export const SESSIONS = ["closed", "pre-market", "regular", "after-hours", "overnight"];
const API = "https://api.coinbase.com/v1/tokenized-stocks";
/** Chainlink NAV feeds heartbeat at least every 24 h in market hours; older than this means the source is stale. */
export const MAX_SOURCE_AGE_S = 26 * 3600;

const feedAbi = parseAbi([
  "function latestRoundData() view returns (uint80 roundId, int256 answer, uint256 startedAt, uint256 updatedAt, uint80 answeredInRound)",
  "function decimals() view returns (uint8)",
]);
const eqAbi = parseAbi([
  "function session(uint256 ts) view returns (uint8)",
  "function equities(address) view returns (bool listed, bool frozen, uint16 eventConfBps, uint64 eventStart, uint64 eventEnd)",
  "function setFrozen(address token, bool frozen, string reason)",
]);

async function getJson(url) {
  const r = await fetch(url, { signal: AbortSignal.timeout(15_000) });
  if (!r.ok) throw new Error(`${url} -> ${r.status}`);
  return r.json();
}

/**
 * Reference prices for every mirrored ticker: { TSLA: { price, updatedAt, source, paused } }.
 * Chainlink is preferred; the API fills gaps and always supplies the paused flag.
 */
export async function fetchStockRefs(mainnetRpc = "https://mainnet.base.org") {
  const refs = {};
  let tokens = [];
  let feeds = [];
  try {
    [{ tokens }, { nav_feeds: feeds }] = await Promise.all([
      getJson(`${API}?page_size=500&include_zero_supply=false`),
      getJson(`${API}/nav-feeds`),
    ]);
  } catch (e) {
    refs._apiError = String(e.message || e);
  }
  const mainnet = createPublicClient({ chain: base, transport: http(mainnetRpc, { retryCount: 2 }) });

  await Promise.all(
    Object.entries(MIRRORS).map(async ([ticker, cbToken]) => {
      const t = tokens.find((x) => x.contract_address?.toLowerCase() === cbToken.toLowerCase());
      const paused = Array.isArray(t?.paused_features) && t.paused_features.length > 0;
      const feed =
        feeds.find((f) => f.contract_address?.toLowerCase() === cbToken.toLowerCase())?.nav_feed_address ?? NAV_FEEDS[ticker];
      if (feed) {
        try {
          const [rd, dec] = await Promise.all([
            mainnet.readContract({ address: feed, abi: feedAbi, functionName: "latestRoundData" }),
            mainnet.readContract({ address: feed, abi: feedAbi, functionName: "decimals" }),
          ]);
          if (rd[1] > 0n) {
            refs[ticker] = { price: Number(rd[1]) / 10 ** dec, updatedAt: Number(rd[3]), source: "chainlink", paused };
            return;
          }
        } catch {
          /* fall through to API */
        }
      }
      if (t?.nav_price) {
        refs[ticker] = {
          price: Number(t.nav_price),
          updatedAt: Math.floor(Date.parse(t.nav_price_updated_at) / 1000) || 0,
          source: "coinbase-api",
          paused,
        };
      }
    }),
  );
  return refs;
}

/** Pure decision for one stock: what should the keeper do? */
export function decideStock({ ref, onchainPrice, onchainAge, frozen, session, now, heartbeatS, deviationBps }) {
  const actions = [];
  if (!ref) return { actions: ["no_source"], push: false };
  if (ref.paused !== frozen) actions.push(ref.paused ? "freeze" : "unfreeze");
  const sourceAge = now - ref.updatedAt;
  if (sourceAge > MAX_SOURCE_AGE_S) return { actions: [...actions, "source_stale"], push: false, sourceAge };
  const regular = session === 2;
  const hb = regular ? heartbeatS : 6 * 3600;
  const devBps = Math.abs(ref.price / onchainPrice - 1) * 10_000;
  const push = onchainAge >= hb || devBps >= deviationBps;
  if (push) actions.push(onchainAge >= hb ? "heartbeat" : "deviation");
  return { actions: actions.length ? actions : ["none"], push, devBps, sourceAge };
}

/** One Stock Desk tick. `stocks` = deployments/84532-stocks.json. */
export async function tickStocks({ pub, wallet, oracle, oracleAbi, stocks, now, dry, log, heartbeatS, deviationBps, mainnetRpc }) {
  const eq = stocks.EquitySessionOracle;
  const list = Object.keys(MIRRORS).map((ticker) => ({ ticker, token: stocks[`m${ticker}`] }));
  const [refs, session, onchain, eqState] = await Promise.all([
    fetchStockRefs(mainnetRpc),
    pub.readContract({ address: eq, abi: eqAbi, functionName: "session", args: [BigInt(now)] }),
    Promise.all(list.map((s) => pub.readContract({ address: oracle, abi: oracleAbi, functionName: "getPrice", args: [s.token] }))),
    Promise.all(list.map((s) => pub.readContract({ address: eq, abi: eqAbi, functionName: "equities", args: [s.token] }))),
  ]);
  if (refs._apiError) log("stock_api_error", { reason: refs._apiError });

  const push = [];
  for (const [i, s] of list.entries()) {
    const ref = refs[s.ticker];
    const cur = Number(onchain[i].price) / 1e18;
    const age = now - Number(onchain[i].updatedAt);
    const frozen = eqState[i][1];
    const d = decideStock({ ref, onchainPrice: cur, onchainAge: age, frozen, session: Number(session), now, heartbeatS, deviationBps });
    log("stock", {
      ticker: s.ticker,
      session: SESSIONS[Number(session)],
      onchain: cur,
      reference: ref?.price,
      source: ref?.source,
      sourceAgeS: d.sourceAge,
      ageS: age,
      devBps: d.devBps === undefined ? undefined : +d.devBps.toFixed(2),
      action: d.actions.join("+"),
    });
    for (const a of d.actions) {
      if ((a === "freeze" || a === "unfreeze") && !dry) {
        const hash = await wallet.writeContract({
          address: eq,
          abi: eqAbi,
          functionName: "setFrozen",
          args: [s.token, a === "freeze", a === "freeze" ? "Coinbase reports paused features" : "features resumed"],
        });
        await pub.waitForTransactionReceipt({ hash });
        log("stock_freeze_tx", { ticker: s.ticker, frozen: a === "freeze", hash });
      }
    }
    if (d.push) push.push({ ...s, price: BigInt(Math.round(ref.price * 1e8)) * 10_000_000_000n });
  }

  if (push.length && !dry) {
    const hash = await wallet.writeContract({
      address: oracle,
      abi: oracleAbi,
      functionName: "setPrices",
      args: [push.map((p) => p.token), push.map((p) => p.price), push.map((p) => p.price / 10_000n)],
    });
    const r = await pub.waitForTransactionReceipt({ hash });
    log("stock_prices_pushed", { tickers: push.map((p) => p.ticker), hash, status: r.status });
  } else {
    log("stock_tick_done", { pushed: dry ? `dry:${push.map((p) => p.ticker).join(",")}` : 0, session: SESSIONS[Number(session)] });
  }
}
