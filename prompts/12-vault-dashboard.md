# 12 · Vault dashboard

**Goal:** make LP yield tangible: where it comes from, what the risks are, how to get in and out.

**Read first:** `docs/03-product.md` (Core flow 2), `docs/04-architecture.md` (Vault accounting)
**Depends on:** 09, contracts from 05

## Tasks
1. A `/vault` page with deposit/withdraw panels (ERC-4626 `previewDeposit`, `previewRedeem`, `maxWithdraw`).
2. **Your position:** shares, current value in USDC, PnL since deposit.
3. **Vault stats:** NAV, share price chart (from the indexer), APY (7d / 30d) **from fees only**, total volume, fees earned.
4. **Inventory donut:** current weight per currency vs `targetWeightBps`, with skew highlighted.
5. **Risk panel:** oracle freshness per asset, market open/closed, USDC floor status, withdrawal queue length, backstop size.
6. Withdrawal queue UX: when the USDC floor is hit, show "request → claimable in Xm" with a countdown.

## Acceptance criteria
- After a demo swap, the vault page shows NAV and fees increasing (live or after refresh).
- Every number has a tooltip explaining how it's calculated.
