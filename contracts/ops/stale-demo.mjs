// Proves the staleness circuit-breaker on Base Sepolia:
//   1. BRL's oracle price has aged past maxAgeOpen → a real swap reverts on-chain with StalePrice
//   2. the keeper pushes a fresh BRL price
//   3. the same swap now fills
// Steps are appended to deployments/84532-extra.json (picked up by gen-docs). Usage: node ops/stale-demo.mjs
import fs from "node:fs";
import path from "node:path";
import { BaseError, ContractFunctionRevertedError, decodeErrorResult, parseUnits } from "viem";
import { ROOT, ABIS, loadEnv, loadDeployment, clients, fetchFxUsd, toWad, fmt, EXPLORER } from "./lib.mjs";

const env = loadEnv();
const d = loadDeployment();
const trader = clients(env.PRIVATE_KEY, env.BASE_SEPOLIA_RPC_URL);
const keeper = clients(env.KEEPER_PRIVATE_KEY, env.BASE_SEPOLIA_RPC_URL);
const { publicClient } = trader;
const A = { pool: ABIS.pool(), oracle: ABIS.oracle(), token: ABIS.token() };
const outFile = path.join(ROOT, "deployments", "84532-extra.json");
const extra = fs.existsSync(outFile) ? JSON.parse(fs.readFileSync(outFile, "utf8")) : { steps: [] };
const AMOUNT = parseUnits("100", 6); // 100 mUSDC → mBRL

function revertName(e) {
  if (e instanceof BaseError) {
    const r = e.walk((x) => x instanceof ContractFunctionRevertedError);
    if (r?.data?.errorName) return `${r.data.errorName}(${(r.data.args || []).map(String).join(", ")})`;
    return e.shortMessage;
  }
  return String(e.message || e);
}

async function record(label, details, hash, extraResult = "") {
  const receipt = await publicClient.waitForTransactionReceipt({ hash });
  const ok = receipt.status === "success";
  let result = extraResult;
  if (!ok) {
    // Re-run the call at the failing block to decode the custom error.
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
  console.log(`${ok ? "ok" : "REVERTED"} ${EXPLORER}/tx/${hash}  ${result}`);
  extra.steps.push({ label, details, hash, block: Number(receipt.blockNumber), status: ok ? "success" : "reverted (expected)", result });
  return receipt;
}

async function main() {
  const p = await publicClient.readContract({ address: d.ManualOracleAdapter, abi: A.oracle, functionName: "getPrice", args: [d.mBRL] });
  const block = await publicClient.getBlock();
  const age = Number(block.timestamp) - Number(p.updatedAt);
  console.log(`BRL price age: ${age}s (maxAgeOpen 3600s)`);
  if (age <= 3600) throw new Error("BRL is not stale yet; wait and re-run");

  // Ensure balance + allowance (deployer owns the test tokens).
  const { walletClient, account } = trader;
  const bal = await publicClient.readContract({ address: d.mUSDC, abi: A.token, functionName: "balanceOf", args: [account.address] });
  if (bal < AMOUNT * 2n) {
    const h = await walletClient.writeContract({ address: d.mUSDC, abi: A.token, functionName: "mint", args: [account.address, AMOUNT * 10n] });
    await publicClient.waitForTransactionReceipt({ hash: h });
  }
  const h0 = await walletClient.writeContract({ address: d.mUSDC, abi: A.token, functionName: "approve", args: [d.MeridianPool, AMOUNT * 2n] });
  await publicClient.waitForTransactionReceipt({ hash: h0 });

  // 1. Stale swap: send with fixed gas so it lands on-chain and reverts there.
  process.stdout.write("→ Swap against a stale BRL price ... ");
  const h1 = await walletClient.writeContract({
    address: d.MeridianPool,
    abi: A.pool,
    functionName: "swap",
    args: [d.mUSDC, d.mBRL, AMOUNT, 0n, account.address],
    gas: 400_000n,
  });
  await record("Stale price rejected", `100 mUSDC → mBRL with BRL price ${Math.ceil(age / 60)} min old (limit 60 min)`, h1);

  // 2. Keeper refreshes BRL.
  const fx = await fetchFxUsd();
  const { price, conf } = toWad(fx.BRL);
  process.stdout.write("→ Keeper refreshes BRL ... ");
  const h2 = await keeper.walletClient.writeContract({ address: d.ManualOracleAdapter, abi: A.oracle, functionName: "setPrice", args: [d.mBRL, price, conf] });
  await record("Keeper refreshes BRL", `BRL $${fx.BRL.toFixed(5)} (${fx.source}) pushed by keeper ${keeper.account.address.slice(0, 8)}…`, h2, "price fresh");

  // 3. Same swap fills.
  const q = await publicClient.readContract({ address: d.MeridianPool, abi: A.pool, functionName: "quote", args: [d.mUSDC, d.mBRL, AMOUNT] });
  process.stdout.write("→ Same swap, fresh price ... ");
  const h3 = await walletClient.writeContract({
    address: d.MeridianPool,
    abi: A.pool,
    functionName: "swap",
    args: [d.mUSDC, d.mBRL, AMOUNT, (q.amountOut * 997n) / 1000n, account.address],
  });
  await record("Same swap fills after refresh", "100 mUSDC → mBRL", h3, `received ${fmt(q.amountOut)} mBRL at ${q.spread.total} bps`);

  fs.writeFileSync(outFile, JSON.stringify(extra, null, 2));
  console.log(`\nSaved ${extra.steps.length} extra steps → ${path.relative(ROOT, outFile)}`);
}

main().catch((e) => {
  console.error("\nStale demo failed:", revertName(e));
  process.exit(1);
});
