// End-to-end user journey on Base Sepolia, replaying exactly the contract calls the app makes,
// from a brand-new wallet with no history. Run: node ops/e2e-user.mjs
//   1. funds the fresh wallet with a little gas from the deployer
//   2. faucet (header "Get test funds")      5. FX vault deposit + instant withdraw (/vault)
//   3. FX send USDC → MXN (/send)            6. Stock vault deposit (/stocks)
//   4. Stock buy + sell TSLA (/stocks)       7. Stake MRD + claim (/stake)
// Prints a pass/fail table. Writes nothing to the repo.
import fs from "node:fs";
import path from "node:path";
import { createPublicClient, createWalletClient, http, parseEther, parseUnits, formatUnits, BaseError } from "viem";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { baseSepolia } from "viem/chains";
import { ROOT, loadEnv, loadDeployment, abi } from "./lib.mjs";

const env = loadEnv();
const RPCS = [env.BASE_SEPOLIA_RPC_URL, "https://sepolia.base.org", "https://base-sepolia-rpc.publicnode.com"].filter(Boolean);
const d = loadDeployment();
const s = JSON.parse(fs.readFileSync(path.join(ROOT, "deployments", "84532-stocks.json"), "utf8"));
const A = { pool: abi("MeridianPool"), token: abi("TestStable"), backstop: abi("Backstop") };

const pub = createPublicClient({ chain: baseSepolia, transport: http(RPCS[0], { retryCount: 4 }) });
const deployer = createWalletClient({ account: privateKeyToAccount(env.PRIVATE_KEY), chain: baseSepolia, transport: http(RPCS[0]) });
const userKey = generatePrivateKey();
const user = privateKeyToAccount(userKey);
const w = createWalletClient({ account: user, chain: baseSepolia, transport: http(RPCS[0], { retryCount: 4 }) });

const results = [];
const USDC = d.mUSDC, MXN = d.mMXN, TSLA = s.stocks?.TSLA ?? s.mTSLA ?? s.tokens?.mTSLA;
const POOL = d.MeridianPool, SPOOL = s.StockPool;

async function tx(label, req) {
  const hash = await w.writeContract(req);
  const r = await pub.waitForTransactionReceipt({ hash });
  if (r.status !== "success") throw new Error(`${label} reverted ${hash}`);
  return hash;
}
async function step(name, fn) {
  const t = Date.now();
  try {
    const note = await fn();
    results.push({ step: name, ok: "✅", note: note ?? "", s: ((Date.now() - t) / 1000).toFixed(1) });
  } catch (e) {
    const msg = e instanceof BaseError ? e.shortMessage : String(e.message ?? e);
    results.push({ step: name, ok: "❌", note: msg.slice(0, 120), s: ((Date.now() - t) / 1000).toFixed(1) });
  }
}
const bal = (t, who = user.address) => pub.readContract({ address: t, abi: A.token, functionName: "balanceOf", args: [who] });
const approve = (t, spender, amt) => tx("approve", { address: t, abi: A.token, functionName: "approve", args: [spender, amt] });
async function swap(pool, tin, tout, amt, outDec) {
  const q = await pub.readContract({ address: pool, abi: A.pool, functionName: "quote", args: [tin, tout, amt] });
  const minOut = (q.amountOut * 995n) / 1000n; // the app's 0.5% slippage guard
  await approve(tin, pool, amt);
  const h = await tx("swap", { address: pool, abi: A.pool, functionName: "swap", args: [tin, tout, amt, minOut, user.address] });
  return `${formatUnits(q.amountOut, outDec)} out · ${q.spread.total} bps · ${h.slice(0, 10)}…`;
}

console.log(`fresh wallet ${user.address}`);
if (!TSLA || !SPOOL) throw new Error("stock deployment addresses missing");

await step("Fund fresh wallet with gas", async () => {
  const h = await deployer.sendTransaction({ to: user.address, value: parseEther("0.0004") });
  await pub.waitForTransactionReceipt({ hash: h });
  return "0.0004 ETH";
});
await step("Get test funds (faucet ×5)", async () => {
  for (const [t, amt] of [[d.mUSDC, "1000"], [d.mEURC, "500"], [d.mMXN, "10000"], [d.mBRL, "2500"]]) {
    await tx("faucet", { address: t, abi: A.token, functionName: "faucet", args: [parseUnits(amt, 6)] });
  }
  await tx("faucet", { address: d.MRD, abi: A.token, functionName: "faucet", args: [parseUnits("100", 18)] });
  return `${formatUnits(await bal(USDC), 6)} mUSDC`;
});
await step("Send $200 → MXN (/send)", () => swap(POOL, USDC, MXN, parseUnits("200", 6), 6));
await step("Buy $300 of TSLA (/stocks)", () => swap(SPOOL, USDC, TSLA, parseUnits("300", 6), 8));
await step("Sell half the TSLA back (/stocks)", async () => swap(SPOOL, TSLA, USDC, (await bal(TSLA)) / 2n, 6));
await step("Deposit $100 in FX vault (/vault)", async () => {
  await approve(USDC, POOL, parseUnits("100", 6));
  await tx("deposit", { address: POOL, abi: A.pool, functionName: "deposit", args: [parseUnits("100", 6), user.address] });
  return `${formatUnits(await bal(POOL), await pub.readContract({ address: POOL, abi: A.pool, functionName: "decimals" }))} shares`;
});
await step("Instant withdraw $50 (/vault)", async () => {
  await tx("withdraw", { address: POOL, abi: A.pool, functionName: "withdraw", args: [parseUnits("50", 6), user.address, user.address] });
  return "ok";
});
await step("Deposit $100 in Stock Desk vault (/stocks)", async () => {
  await approve(USDC, SPOOL, parseUnits("100", 6));
  await tx("deposit", { address: SPOOL, abi: A.pool, functionName: "deposit", args: [parseUnits("100", 6), user.address] });
  return `${formatUnits(await bal(SPOOL), await pub.readContract({ address: SPOOL, abi: A.pool, functionName: "decimals" }))} shares`;
});
await step("Stake 50 MRD (/stake)", async () => {
  await approve(d.MRD, d.Backstop, parseUnits("50", 18));
  await tx("stake", { address: d.Backstop, abi: A.backstop, functionName: "stake", args: [parseUnits("50", 18)] });
  return "staked";
});
await step("Claim rewards (/stake)", async () => {
  await tx("claim", { address: d.Backstop, abi: A.backstop, functionName: "claim", args: [] });
  return "ok";
});

console.table(results);
const failed = results.filter((r) => r.ok !== "✅").length;
console.log(failed ? `${failed} step(s) failed` : "ALL USER FLOWS PASS");
process.exit(failed ? 1 : 0);
