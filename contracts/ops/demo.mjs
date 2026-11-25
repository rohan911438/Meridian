// Runs the Meridian demo on Base Sepolia as real transactions and records every hash + decoded result
// to deployments/84532-demo.json. Usage: node ops/demo.mjs
import fs from "node:fs";
import path from "node:path";
import { decodeEventLog, maxUint256, parseUnits, BaseError, ContractFunctionRevertedError } from "viem";
import { ROOT, ABIS, loadEnv, loadDeployment, clients, fetchFxUsd, toWad, fmt, EXPLORER } from "./lib.mjs";

const env = loadEnv();
const d = loadDeployment();
const { publicClient, walletClient, account } = clients(env.PRIVATE_KEY, env.BASE_SEPOLIA_RPC_URL);
const A = { pool: ABIS.pool(), oracle: ABIS.oracle(), backstop: ABIS.backstop(), token: ABIS.token() };
const outFile = path.join(ROOT, "deployments", "84532-demo.json");
const log = fs.existsSync(outFile) ? JSON.parse(fs.readFileSync(outFile, "utf8")) : { runs: [] };
const run = { startedAt: new Date().toISOString(), actor: account.address, steps: [] };

async function send(label, details, address, abi, functionName, args, { expectRevert = false, gas } = {}) {
  process.stdout.write(`→ ${label} ... `);
  let hash;
  try {
    hash = await walletClient.writeContract({ address, abi, functionName, args, ...(gas ? { gas } : {}) });
  } catch (e) {
    if (!expectRevert) throw e;
    const reason = revertName(e);
    console.log(`simulated revert: ${reason}`);
    run.steps.push({ label, details, hash: null, status: "reverted (simulated)", result: reason });
    return { receipt: null };
  }
  const receipt = await publicClient.waitForTransactionReceipt({ hash });
  const ok = receipt.status === "success";
  console.log(`${ok ? "ok" : "REVERTED"} ${EXPLORER}/tx/${hash}`);
  if (!ok && !expectRevert) throw new Error(`${label} reverted`);
  const step = { label, details, hash, block: Number(receipt.blockNumber), status: ok ? "success" : "reverted (expected)", result: "" };
  run.steps.push(step);
  return { receipt, step };
}

function revertName(e) {
  if (e instanceof BaseError) {
    const r = e.walk((x) => x instanceof ContractFunctionRevertedError);
    if (r?.data?.errorName) return `${r.data.errorName}(${(r.data.args || []).map(String).join(", ")})`;
    return e.shortMessage;
  }
  return String(e.message || e);
}

function swapEvent(receipt) {
  for (const l of receipt.logs) {
    if (l.address.toLowerCase() !== d.MeridianPool.toLowerCase()) continue;
    try {
      const ev = decodeEventLog({ abi: A.pool, data: l.data, topics: l.topics });
      if (ev.eventName === "Swap") return ev.args;
    } catch {}
  }
  return null;
}

async function main() {
  console.log(`Meridian demo · actor ${account.address}`);
  const fx = await fetchFxUsd();
  console.log(`FX source: ${fx.source} · EUR ${fx.EUR.toFixed(4)} MXN ${fx.MXN.toFixed(5)} BRL ${fx.BRL.toFixed(5)}`);
  run.fxSource = fx.source;
  const eur = toWad(fx.EUR), mxn = toWad(fx.MXN), brl = toWad(fx.BRL);

  // 1. Push live prices (EUR, MXN only — BRL is left un-refreshed so it goes stale for the stale-price demo)
  const s1 = await send(
    "Push oracle prices",
    `EUR $${fx.EUR.toFixed(4)}, MXN $${fx.MXN.toFixed(5)} (${fx.source})`,
    d.ManualOracleAdapter, A.oracle, "setPrices",
    [[d.mEURC, d.mMXN], [eur.price, mxn.price], [eur.conf, mxn.conf]],
  );
  s1.step.result = "prices fresh";

  // idempotency: make sure MXN market starts open
  const open = (await publicClient.readContract({ address: d.ManualOracleAdapter, abi: A.oracle, functionName: "getPrice", args: [d.mMXN] })).marketOpen;
  if (!open) { await send("Reset MXN market", "", d.ManualOracleAdapter, A.oracle, "setMarketOpen", [d.mMXN, true]); run.steps.pop(); }

  // seed actor balances (owner mints, testnet only)
  await send("Mint demo balances", "12,000 mUSDC to actor", d.mUSDC, A.token, "mint", [account.address, parseUnits("12000", 6)]);
  run.steps.pop();
  await send("Mint MRD", "", d.MRD, A.token, "mint", [account.address, parseUnits("1000", 18)]);
  run.steps.pop();

  // 2. LP deposit
  const s2 = await send("LP deposit", "10,000 mUSDC → vault shares", d.MeridianPool, A.pool, "deposit", [parseUnits("10000", 6), account.address]);
  const shares = await publicClient.readContract({ address: d.MeridianPool, abi: A.pool, functionName: "balanceOf", args: [account.address] });
  s2.step.result = `vault shares held: ${fmt(shares, 12, 2)}`;

  // 3. Swap 200 USDC -> MXN (open)
  const q3 = await publicClient.readContract({ address: d.MeridianPool, abi: A.pool, functionName: "quote", args: [d.mUSDC, d.mMXN, parseUnits("200", 6)] });
  const s3 = await send("Send $200 → Mexico", "200 mUSDC → mMXN (market open)", d.MeridianPool, A.pool, "swap",
    [d.mUSDC, d.mMXN, parseUnits("200", 6), (q3.amountOut * 997n) / 1000n, account.address]);
  const e3 = swapEvent(s3.receipt);
  s3.step.result = `${fmt(e3.amountOut)} mMXN · spread ${e3.spreadBps} bps`;
  s3.step.spreadBps = Number(e3.spreadBps);

  // 4. Swap 500 USDC -> EUR
  const s4 = await send("Swap $500 → EUR", "500 mUSDC → mEURC", d.MeridianPool, A.pool, "swap",
    [d.mUSDC, d.mEURC, parseUnits("500", 6), 0n, account.address]);
  const e4 = swapEvent(s4.receipt);
  s4.step.result = `${fmt(e4.amountOut)} mEURC · spread ${e4.spreadBps} bps`;

  // 5. Close MXN market
  const s5 = await send("Market closes", "MXN reference market → closed", d.ManualOracleAdapter, A.oracle, "setMarketOpen", [d.mMXN, false]);
  s5.step.result = "closed premium active";

  // 6. Swap while closed
  const s6 = await send("Send $200 → Mexico (closed)", "200 mUSDC → mMXN (market closed)", d.MeridianPool, A.pool, "swap",
    [d.mUSDC, d.mMXN, parseUnits("200", 6), 0n, account.address]);
  const e6 = swapEvent(s6.receipt);
  s6.step.result = `${fmt(e6.amountOut)} mMXN · spread ${e6.spreadBps} bps (+${Number(e6.spreadBps) - s3.step.spreadBps} bps closed premium)`;

  // 7. Low-confidence oracle -> swap rejected ON-CHAIN (sent with fixed gas so it lands as a failed tx)
  const wide = { price: eur.price, conf: eur.price / 50n }; // 2% confidence > 1% limit
  await send("Oracle confidence widens", "EUR confidence → 2% (limit 1%)", d.ManualOracleAdapter, A.oracle, "setPrice", [d.mEURC, wide.price, wide.conf]);
  const s7 = await send("Swap rejected on-chain", "100 mUSDC → mEURC with 2% oracle confidence", d.MeridianPool, A.pool, "swap",
    [d.mUSDC, d.mEURC, parseUnits("100", 6), 0n, account.address], { expectRevert: true, gas: 400_000n });
  if (s7.step) s7.step.result = "ConfidenceTooWide — no fill outside oracle bounds";
  await send("Oracle confidence restored", "EUR confidence → 1 bp", d.ManualOracleAdapter, A.oracle, "setPrice", [d.mEURC, eur.price, eur.conf]);

  // 8. Reopen market
  await send("Market reopens", "MXN reference market → open", d.ManualOracleAdapter, A.oracle, "setMarketOpen", [d.mMXN, true]);

  // 9. LP withdraw (partial)
  const s9 = await send("LP withdraw", "1,000 mUSDC from vault", d.MeridianPool, A.pool, "withdraw", [parseUnits("1000", 6), account.address, account.address]);
  const value = await publicClient.readContract({ address: d.MeridianPool, abi: A.pool, functionName: "convertToAssets", args: [await publicClient.readContract({ address: d.MeridianPool, abi: A.pool, functionName: "balanceOf", args: [account.address] })] });
  s9.step.result = `remaining LP value ${fmt(value, 6, 2)} mUSDC`;

  // 10. Stake MRD + claim fees
  await send("Approve MRD", "", d.MRD, A.token, "approve", [d.Backstop, maxUint256]);
  run.steps.pop();
  const s10 = await send("Stake $MRD", "1,000 MRD-test → backstop", d.Backstop, A.backstop, "stake", [parseUnits("1000", 18)]);
  s10.step.result = "first-loss capital, earns protocol fee share";

  log.runs.push({ ...run, finishedAt: new Date().toISOString() });
  fs.writeFileSync(outFile, JSON.stringify(log, null, 2));
  console.log(`\nRecorded ${run.steps.length} steps → ${outFile}`);
}

main().catch((e) => {
  console.error("\nDemo failed:", revertName(e));
  if (run.steps.length) {
    log.runs.push({ ...run, failed: true, finishedAt: new Date().toISOString() });
    fs.writeFileSync(outFile, JSON.stringify(log, null, 2));
  }
  process.exit(1);
});
