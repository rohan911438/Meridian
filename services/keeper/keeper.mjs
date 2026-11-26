#!/usr/bin/env node
// Meridian keeper: keeps oracle prices fresh and market-hours flags honest on Base Sepolia.
//
//   node keeper.mjs --once            single tick (for cron: GitHub Actions / Vercel cron)
//   node keeper.mjs --interval 120    loop forever, tick every 120 s
//   node keeper.mjs --once --dry-run  log what would be sent, send nothing
//
// Env (process env first, then ../../contracts/.env):
//   KEEPER_PRIVATE_KEY   key holding ONLY KEEPER_ROLE on ManualOracleAdapter (never the owner)
//   BASE_SEPOLIA_RPC_URL optional, defaults to https://sepolia.base.org
//   HEARTBEAT_SECONDS    push even without movement once a price is this old (default 480, under the 600 s knee)
//   DEVIATION_BPS        push early if the reference rate moved more than this (default 10)
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createPublicClient, createWalletClient, http, parseAbi } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { baseSepolia } from "viem/chains";
import { fxMarketOpen } from "./market-hours.mjs";
import { tickStocks } from "./stocks.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(here, "..", "..");

// ---------- config ----------
function loadDotEnv(file) {
  if (!fs.existsSync(file)) return {};
  return Object.fromEntries(
    fs
      .readFileSync(file, "utf8")
      .split(/\r?\n/)
      .filter((l) => l && !l.startsWith("#") && l.includes("="))
      .map((l) => [l.slice(0, l.indexOf("=")).trim(), l.slice(l.indexOf("=") + 1).trim()]),
  );
}
const env = { ...loadDotEnv(path.join(REPO, "contracts", ".env")), ...process.env };
const args = process.argv.slice(2);
const flag = (n) => args.includes(n);
const opt = (n, d) => (args.includes(n) ? args[args.indexOf(n) + 1] : d);

const ONCE = flag("--once");
const DRY = flag("--dry-run");
const INTERVAL = Number(opt("--interval", 120));
const HEARTBEAT = Number(env.HEARTBEAT_SECONDS || 480);
const DEVIATION_BPS = Number(env.DEVIATION_BPS || 10);
const RPC = env.BASE_SEPOLIA_RPC_URL || "https://sepolia.base.org";

const deployment = JSON.parse(fs.readFileSync(path.join(REPO, "contracts", "deployments", "84532.json"), "utf8"));
const ORACLE = deployment.ManualOracleAdapter;
const stocksFile = path.join(REPO, "contracts", "deployments", "84532-stocks.json");
const STOCKS = fs.existsSync(stocksFile) ? JSON.parse(fs.readFileSync(stocksFile, "utf8")) : null;
const MAINNET_RPC = env.BASE_MAINNET_RPC_URL || "https://mainnet.base.org";
const FEEDS = [
  { code: "EUR", token: deployment.mEURC },
  { code: "MXN", token: deployment.mMXN },
  { code: "BRL", token: deployment.mBRL },
];

const oracleAbi = parseAbi([
  "function getPrice(address token) view returns ((uint256 price, uint256 conf, uint64 updatedAt, bool marketOpen))",
  "function setPrices(address[] tokens, uint256[] prices, uint256[] confs)",
  "function setMarketOpen(address token, bool open)",
  "function hasRole(bytes32 role, address account) view returns (bool)",
  "function KEEPER_ROLE() view returns (bytes32)",
]);

// ---------- helpers ----------
const log = (event, data = {}) => console.log(JSON.stringify({ t: new Date().toISOString(), event, ...data }));

/** USD per 1 unit of each currency. ECB reference rates via Frankfurter, fallback open.er-api. */
async function fetchRates() {
  const get = async (url) => {
    const r = await fetch(url, { signal: AbortSignal.timeout(10_000) });
    if (!r.ok) throw new Error(`${url} -> ${r.status}`);
    return r.json();
  };
  try {
    const j = await get("https://api.frankfurter.app/latest?from=USD&to=EUR,MXN,BRL");
    return { source: `frankfurter:${j.date}`, rates: { EUR: 1 / j.rates.EUR, MXN: 1 / j.rates.MXN, BRL: 1 / j.rates.BRL } };
  } catch (e) {
    log("source_fallback", { reason: String(e.message || e) });
    const j = await get("https://open.er-api.com/v6/latest/USD");
    return { source: "open.er-api", rates: { EUR: 1 / j.rates.EUR, MXN: 1 / j.rates.MXN, BRL: 1 / j.rates.BRL } };
  }
}

const toWad = (x) => BigInt(Math.round(x * 1e12)) * 1_000_000n;

// ---------- main ----------
if (!env.KEEPER_PRIVATE_KEY) {
  log("fatal", { reason: "KEEPER_PRIVATE_KEY not set" });
  process.exit(1);
}
const account = privateKeyToAccount(env.KEEPER_PRIVATE_KEY);
const transport = http(RPC, { retryCount: 4, retryDelay: 1500 });
const pub = createPublicClient({ chain: baseSepolia, transport });
const wallet = createWalletClient({ chain: baseSepolia, transport, account });

async function tick() {
  const [{ source, rates }, block] = await Promise.all([fetchRates(), pub.getBlock()]);
  const now = Number(block.timestamp);
  const open = fxMarketOpen(new Date(now * 1000));
  const onchain = await Promise.all(
    FEEDS.map((f) => pub.readContract({ address: ORACLE, abi: oracleAbi, functionName: "getPrice", args: [f.token] })),
  );

  // 1. Market-hours flags.
  for (const [i, f] of FEEDS.entries()) {
    if (onchain[i].marketOpen !== open) {
      log("market_flip", { code: f.code, open, dry: DRY });
      if (!DRY) {
        const hash = await wallet.writeContract({ address: ORACLE, abi: oracleAbi, functionName: "setMarketOpen", args: [f.token, open] });
        await pub.waitForTransactionReceipt({ hash });
        log("market_flip_tx", { code: f.code, hash });
      }
    }
  }

  // 2. Prices: heartbeat or deviation. While closed, only refresh every 6 h to stay inside maxAgeClosed.
  const heartbeat = open ? HEARTBEAT : 6 * 3600;
  const push = [];
  for (const [i, f] of FEEDS.entries()) {
    const ref = rates[f.code];
    const cur = Number(onchain[i].price) / 1e18;
    const age = now - Number(onchain[i].updatedAt);
    const devBps = Math.abs(ref / cur - 1) * 10_000;
    const reason = age >= heartbeat ? "heartbeat" : open && devBps >= DEVIATION_BPS ? "deviation" : null;
    log("feed", { code: f.code, onchain: cur, reference: ref, ageS: age, devBps: +devBps.toFixed(2), action: reason ?? "none" });
    if (reason) push.push({ ...f, price: toWad(ref) });
  }
  if (push.length && !DRY) {
    const hash = await wallet.writeContract({
      address: ORACLE,
      abi: oracleAbi,
      functionName: "setPrices",
      args: [push.map((p) => p.token), push.map((p) => p.price), push.map((p) => p.price / 10_000n)],
    });
    const r = await pub.waitForTransactionReceipt({ hash });
    log("prices_pushed", { codes: push.map((p) => p.code), source, hash, status: r.status });
  } else {
    log("tick_done", { pushed: DRY ? `dry:${push.map((p) => p.code).join(",")}` : 0, marketOpen: open });
  }

  // 3. Stock Desk (tokenized stocks). Failures here never block the FX desk.
  if (STOCKS) {
    try {
      await tickStocks({
        pub,
        wallet,
        oracle: ORACLE,
        oracleAbi,
        stocks: STOCKS,
        now,
        dry: DRY,
        log,
        heartbeatS: HEARTBEAT,
        deviationBps: DEVIATION_BPS,
        mainnetRpc: MAINNET_RPC,
      });
    } catch (e) {
      log("stock_tick_error", { reason: String(e.shortMessage || e.message || e) });
    }
  }
}

async function main() {
  const role = await pub.readContract({ address: ORACLE, abi: oracleAbi, functionName: "KEEPER_ROLE" });
  const ok = await pub.readContract({ address: ORACLE, abi: oracleAbi, functionName: "hasRole", args: [role, account.address] });
  log("start", { keeper: account.address, hasKeeperRole: ok, once: ONCE, dry: DRY, heartbeatS: HEARTBEAT, deviationBps: DEVIATION_BPS });
  if (!ok) throw new Error("keeper address lacks KEEPER_ROLE");
  if (ONCE) return tick();
  for (;;) {
    try {
      await tick();
    } catch (e) {
      log("tick_error", { reason: String(e.shortMessage || e.message || e) });
    }
    await new Promise((r) => setTimeout(r, INTERVAL * 1000));
  }
}

main().catch((e) => {
  log("fatal", { reason: String(e.shortMessage || e.message || e) });
  process.exit(1);
});
