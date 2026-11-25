# 11 · Swap / Send flow

**Goal:** the hero interaction. Send money abroad in one tap and see exactly what you saved.

**Read first:** `docs/03-product.md` (Core flows 1, Demo script)
**Depends on:** 09, contracts from 04

## Tasks
1. A `/send` page with two tabs: **Send** (to an address or Basename, with a destination currency picker that uses country flags) and **Swap** (token → token).
2. Live quote: call `quote()` on every input change (debounced). Show:
   - rate, amount received
   - **spread in bps, with a breakdown tooltip** (base / closed / confidence / stale / skew, from `SpreadBreakdown`)
   - fee in $
   - market-status pill per currency
3. **Savings comparison:** Bank (≈ 5–7%), Wise (≈ 1–2%), Meridian (live). Label the bank and Wise numbers as estimates with a source.
4. Slippage setting (default 0.3%). Pass `minAmountOut` to `swap`.
5. Transaction flow: approve + swap batched through Smart Wallet (single confirmation), gas sponsored by the paymaster.
6. Success screen: amount delivered, BaseScan link, and a **shareable card** ("I sent $200 to Mexico for $0.30 on Base"), exportable as an image.
7. Error states: stale oracle, market-closed size cap, insufficient pool inventory. Each gets a human message explaining *why*.

## Acceptance criteria
- An end-to-end send works on Base Sepolia with zero ETH in the wallet.
- The quote shown equals the amount received (within the slippage setting).
- When the market is closed, the UI visibly shows the wider spread and the reason.
