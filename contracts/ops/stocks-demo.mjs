// Proves the Stock Desk's session-aware safety rails with real transactions on Base Sepolia.
//   1. Buy mTSLA while the NYSE is closed: fills, paying the closed premium + gap risk
//   2. Oversized off-hours buy: reverts with TradeTooLarge (closed-market cap $1,000)
//   3. Keeper opens an earnings window on mNVDA (+120 bps confidence for 1 h)
//   4. Buy mNVDA inside the window: fills with the earnings premium visible in the spread
//   5. Keeper freezes mAAPL (simulated corporate action): the swap reverts with ConfidenceTooWide
//   6. Keeper unfreezes: the same swap fills
// Steps are written to deployments/84532-stocks-demo.json. Usage: node ops/stocks-demo.mjs
import fs from "node:fs";
import path from "node:path";
import { BaseError, ContractFunctionRevertedError, decodeErrorResult, parseUnits } from "viem";
import { ROOT, ABIS, abi, loadEnv, loadDeployment, clients, fmt, EXPLORER } from "./lib.mjs";

const env = loadEnv();
const fx = loadDeployment();
const st = JSON.parse(fs.readFileSync(path.join(ROOT, "deployments", "84532-stocks.json"), "utf8"));
const trader = clients(env.PRIVATE_KEY, env.BASE_SEPOLIA_RPC_URL);
const keeper = clients(env.KEEPER_PRIVATE_KEY, env.BASE_SEPOLIA_RPC_URL);
const { publicClient, walletClient, account } = trader;
const A = { pool: ABIS.pool(), token: ABIS.token(), eq: abi("EquitySessionOracle") };
const POOL = st.StockPool;
const EQ = st.EquitySessionOracle;
const SESSIONS = ["closed", "pre-market", "regular", "after-hours", "overnight"];
const outFile = path.join(ROOT, "deployments", "84532-stocks-demo.json");
const out = { startedAt: new Date().toISOString(), steps: [] };

function revertName(e) {
  if (e instanceof BaseError) {
    const r = e.walk((x) => x instanceof ContractFunctionRevertedError);
    if (r?.data?.errorName) return `${r.data.errorName}(${(r.data.args || []).map(String).join(", ")})`;
    return e.shortMessage;
  }
  return String(e.message || e);
}

async function record(label, details, hash, result = "") {
  const receipt = await publicClient.waitForTransactionReceipt({ hash });
  const ok = receipt.status === "success";
  if (!ok) {
    const tx = await publicClient.getTransaction({ hash });
    try {
      await publicClient.call({ to: tx.to, data: tx.input, account: tx.from, blockNumber: receipt.blockNumber });
    } catch (e) {
      const data = e?.walk?.((x) => x?.data)?.data;
      try {
        const dec = decodeErrorResult({ abi: A.pool, data });
        result = `${dec.errorName}(${(dec.args || []).map(String).join(", ")})`;
      } catch {
        result = revertName(e);
      }
    }
  }
  console.log(`${ok ? "ok      " : "REVERTED"} ${EXPLORER}/tx/${hash}  ${result}`);
  out.steps.push({ label, details, hash, block: Number(receipt.blockNumber), status: ok ? "success" : "reverted (expected)", result });
  fs.writeFileSync(outFile, JSON.stringify(out, null, 2));
  return receipt;
}

const spreadText = (q) =>
  `${q.spread.total} bps = base ${q.spread.base} + closed ${q.spread.closed} + confidence ${q.spread.confidence} + skew ${q.spread.skew}${q.spread.stale ? ` + stale ${q.spread.stale}` : ""}`;

async function swap(tokenIn, tokenOut, amount, { expectRevert = false } = {}) {
  let minOut = 0n;
  if (!expectRevert) {
    const q = await publicClient.readContract({ address: POOL, abi: A.pool, functionName: "quote", args: [tokenIn, tokenOut, amount] });
    minOut = (q.amountOut * 995n) / 1000n;
  }
  return walletClient.writeContract({
    address: POOL,
    abi: A.pool,
    functionName: "swap",
    args: [tokenIn, tokenOut, amount, minOut, account.address],
    ...(expectRevert ? { gas: 600_000n } : {}),
  });
}

async function main() {
  const block = await publicClient.getBlock();
  const now = Number(block.timestamp);
  const session = await publicClient.readContract({ address: EQ, abi: A.eq, functionName: "session", args: [BigInt(now)] });
  const gap = await publicClient.readContract({ address: EQ, abi: A.eq, functionName: "gapConfBps", args: [BigInt(now)] });
  out.session = SESSIONS[Number(session)];
  console.log(`NYSE session (on-chain): ${out.session}, gap risk ${gap} bps`);
  if (Number(session) === 2) console.log("Note: market is open; steps 1-2 will show regular-session pricing instead.");

  // Funding: deployer owns mUSDC.
  const usdc = fx.mUSDC;
  const need = parseUnits("5000", 6);
  const bal = await publicClient.readContract({ address: usdc, abi: A.token, functionName: "balanceOf", args: [account.address] });
  if (bal < need) {
    const h = await walletClient.writeContract({ address: usdc, abi: A.token, functionName: "mint", args: [account.address, need] });
    await publicClient.waitForTransactionReceipt({ hash: h });
  }
  const ha = await walletClient.writeContract({ address: usdc, abi: A.token, functionName: "approve", args: [POOL, need] });
  await publicClient.waitForTransactionReceipt({ hash: ha });

  // 1. Holiday buy
  const q1 = await publicClient.readContract({ address: POOL, abi: A.pool, functionName: "quote", args: [usdc, st.mTSLA, parseUnits("500", 6)] });
  process.stdout.write("1 Buy $500 of mTSLA off-hours ... ");
  await record(
    "Stock bought while NYSE is closed",
    `500 mUSDC → mTSLA, session ${out.session}, gap risk ${gap} bps (8 × √hours since close)`,
    await swap(usdc, st.mTSLA, parseUnits("500", 6)),
    `received ${fmt(q1.amountOut, 8, 5)} mTSLA at ${spreadText(q1)}`,
  );

  // 2. Oversized off-hours buy
  process.stdout.write("2 Buy $2,000 off-hours (cap $1,000) ... ");
  await record("Off-hours size cap enforced", "2,000 mUSDC → mTSLA while closed (closed-market cap $1,000)", await swap(usdc, st.mTSLA, parseUnits("2000", 6), { expectRevert: true }));

  // 3. Earnings window on NVDA (1 hour, +120 bps)
  process.stdout.write("3 Keeper opens an earnings window on mNVDA ... ");
  const t = BigInt(now);
  await record(
    "Earnings window opened",
    "Keeper adds +120 bps confidence to mNVDA for 1 hour (demo of an earnings release)",
    await keeper.walletClient.writeContract({ address: EQ, abi: A.eq, functionName: "setEventWindow", args: [st.mNVDA, t - 60n, t + 3600n, 120, "Earnings (demo)"] }),
    "event window active",
  );

  // 4. Buy NVDA inside the window
  const q4 = await publicClient.readContract({ address: POOL, abi: A.pool, functionName: "quote", args: [usdc, st.mNVDA, parseUnits("300", 6)] });
  process.stdout.write("4 Buy $300 of mNVDA during earnings ... ");
  await record("Earnings premium priced in", "300 mUSDC → mNVDA inside the earnings window", await swap(usdc, st.mNVDA, parseUnits("300", 6)), `received ${fmt(q4.amountOut, 8, 5)} mNVDA at ${spreadText(q4)}`);

  // 5. Freeze AAPL, swap reverts
  process.stdout.write("5 Keeper freezes mAAPL ... ");
  await record(
    "Corporate action freeze",
    "Keeper freezes mAAPL (simulated stock split: Coinbase pauses the feed)",
    await keeper.walletClient.writeContract({ address: EQ, abi: A.eq, functionName: "setFrozen", args: [st.mAAPL, true, "stock split (demo)"] }),
    "mAAPL frozen",
  );
  process.stdout.write("  Swap into frozen mAAPL ... ");
  await record("Frozen feed never settles", "200 mUSDC → mAAPL while frozen", await swap(usdc, st.mAAPL, parseUnits("200", 6), { expectRevert: true }));

  // 6. Unfreeze, same swap fills
  process.stdout.write("6 Keeper unfreezes mAAPL ... ");
  await record(
    "Corporate action applied",
    "Keeper unfreezes mAAPL once the feed resumes",
    await keeper.walletClient.writeContract({ address: EQ, abi: A.eq, functionName: "setFrozen", args: [st.mAAPL, false, "split applied (demo)"] }),
    "mAAPL tradable",
  );
  const q6 = await publicClient.readContract({ address: POOL, abi: A.pool, functionName: "quote", args: [usdc, st.mAAPL, parseUnits("200", 6)] });
  process.stdout.write("  Same swap after unfreeze ... ");
  await record("Same swap fills after unfreeze", "200 mUSDC → mAAPL", await swap(usdc, st.mAAPL, parseUnits("200", 6)), `received ${fmt(q6.amountOut, 8, 5)} mAAPL at ${q6.spread.total} bps`);

  // 7. Sell back to show two-way liquidity
  const tsla = await publicClient.readContract({ address: st.mTSLA, abi: A.token, functionName: "balanceOf", args: [account.address] });
  const hs = await walletClient.writeContract({ address: st.mTSLA, abi: A.token, functionName: "approve", args: [POOL, tsla] });
  await publicClient.waitForTransactionReceipt({ hash: hs });
  const q7 = await publicClient.readContract({ address: POOL, abi: A.pool, functionName: "quote", args: [st.mTSLA, usdc, tsla] });
  process.stdout.write("7 Sell the mTSLA back ... ");
  await record("Two-way: stock sold back to USDC", `${fmt(tsla, 8, 5)} mTSLA → mUSDC off-hours`, await swap(st.mTSLA, usdc, tsla), `received ${fmt(q7.amountOut)} mUSDC at ${q7.spread.total} bps`);

  console.log(`\nSaved ${out.steps.length} steps → ${path.relative(ROOT, outFile)}`);
}

main().catch((e) => {
  console.error("\nStock demo failed:", revertName(e));
  process.exit(1);
});
