# 05 · MeridianPool: LP vault (ERC-4626)

**Goal:** anyone can deposit USDC, own a share of the multi-currency pool, and earn the spread.

**Read first:** `docs/04-architecture.md` (Vault accounting)
**Depends on:** 04

## Tasks
1. Make `MeridianPool` an **ERC-4626** with `asset() = mUSDC` and share token `mvUSDC` ("Meridian Vault USDC").
2. `totalAssets()` = Σ over enabled assets of `balance_i × price_i / price_USDC`, converted to USDC decimals. Use the oracle mid with **no spread**, and round down.
3. If any oracle used for NAV is stale beyond `maxAge`, **block deposits and withdrawals** (revert `NavUnavailable`). This prevents trading against a stale NAV.
4. Withdrawals are paid in USDC only, limited by the pool's USDC balance (`maxWithdraw` / `maxRedeem` reflect this).
5. **USDC floor:** if the USDC share of NAV is below `usdcFloorBps` (e.g. 20%), withdrawals are queued with a cooldown (e.g. 1h). Simple FIFO request/claim.
6. Inflation-attack protection: override `_decimalsOffset()` (e.g. 6).
7. Emit standard ERC-4626 events plus `WithdrawQueued` and `WithdrawClaimed`.

## Acceptance criteria
- Deposit 10,000 → run 20 swaps → `convertToAssets(shares)` > 10,000 (fees accrued).
- NAV matches a manual calculation across all four assets.
- The first-depositor inflation attack fails (test it).
- Withdrawals revert or queue correctly under the USDC floor and the stale-NAV condition.

## Don't
- Don't count the backstop's MRD in NAV.
