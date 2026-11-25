# 08 · Deploy + demo transactions on Base Sepolia

**Goal:** real, clickable proof on BaseScan, recorded in `docs/06-testnet-transactions.md`.

**Read first:** `docs/06-testnet-transactions.md`, `docs/03-product.md` (Demo script)
**Depends on:** 07 (all green)

## Pre-flight (human)
- Fund the deployer wallet with Base Sepolia ETH from a faucet (e.g. the Coinbase Developer Platform faucet).
- Fill in `.env`: `PRIVATE_KEY`, `BASE_SEPOLIA_RPC_URL`, `BASESCAN_API_KEY`.

## Tasks
1. **Deploy script:** tokens → ManualOracleAdapter → RiskConfig (defaults) → MeridianPool → MRDTest → Backstop. Wire roles (keeper, treasury). Write addresses to `contracts/deployments/base-sepolia.json`.
2. **Verify** every contract on BaseScan.
3. **Demo script.** Run each step of the demo as a real transaction and save the tx hash plus decoded results to `deployments/base-sepolia-demo.json`:
   1. Push prices (EUR ≈ 1.08, MXN ≈ 0.055, BRL ≈ 0.18, using realistic current values)
   2. LP deposit 10,000 mUSDC
   3. Swap 200 mUSDC → mMXN
   4. Swap 500 mUSDC → mEURC
   5. Close the MXN market
   6. Swap 200 mUSDC → mMXN (record the higher spread)
   7. Stale-oracle swap attempt. Record the expected revert by simulation, and do **not** waste gas on a failing tx unless you want it on-chain.
   8. LP withdraw (partial)
   9. Stake MRD-test, then claim fees
4. **Docs generator:** a script that rewrites the tables in `docs/06-testnet-transactions.md` from the JSON files, with BaseScan links (`https://sepolia.basescan.org/tx/<hash>`, `/address/<addr>`).

## Acceptance criteria
- Every row in `docs/06` has a real address or tx hash that opens on BaseScan.
- Contracts show as verified (green check) on BaseScan.
- Re-running the demo appends new rows and doesn't break old ones.

## Don't
- Never print or commit the private key. Never reuse a mainnet-funded key.
