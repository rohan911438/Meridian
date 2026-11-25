# 04 · MeridianPool: swaps

**Goal:** oracle-priced swaps with an honest dynamic spread. This is the core of the product.

**Read first:** `docs/04-architecture.md` (Pricing engine, especially the formula), `docs/02-final-idea.md`
**Depends on:** 02, 03

## Tasks
1. **`MeridianPool.sol`** holds inventory of every enabled asset. Use ReentrancyGuard and SafeERC20.
2. `quote(tokenIn, tokenOut, amountIn) view returns (amountOut, spreadBps, SpreadBreakdown)`:
   - Read both prices through `IOracleAdapter`.
   - **Revert** if `age > maxAge`, `conf/price > maxConfBps`, the asset is disabled, or the pool is paused.
   - Compute `spreadBps = base_in + base_out + closedPremium + confPremium + stalePremium + skewPremium`, clamped to `maxSpreadBps`.
   - `skewPremium` grows linearly from 0 to `maxSkewPremiumBps` as tokenOut's post-trade share of NAV falls below its `targetWeightBps` (falling to 0 gives the max).
   - Return a `SpreadBreakdown` struct so the UI can explain every bp.
3. `swap(tokenIn, tokenOut, amountIn, minAmountOut, recipient) returns (amountOut)`:
   - Run the same math as `quote`.
   - Enforce `minAmountOut`, trade-size caps (open/closed), `maxExposureUsd` for tokenIn, and enough tokenOut inventory.
   - Fee split: `fee = usdIn × spreadBps`, and `protocolShareBps` of the fee (in tokenIn) goes to the backstop/treasury. The rest stays in the pool.
   - Emit `Swap(trader, recipient, tokenIn, tokenOut, amountIn, amountOut, priceIn, priceOut, spreadBps, protocolFee)`.
4. Math: use `Math.mulDiv` and round **against the trader** (in favor of the pool) everywhere.

## Acceptance criteria
- Swapping 200 mUSDC → mMXN at a known price gives the hand-calculated output within 1 wei.
- Closing the MXN market raises `spreadBps` by exactly `closedPremiumBps` (plus any skew change).
- A stale or low-confidence oracle makes `swap` revert with a clear custom error.
- `quote` and `swap` always agree.
- Protocol fee is sent correctly. Pool value only goes up from fees, before any price moves.

## Don't
- No off-chain signed quotes yet (that's prompt 14, stretch). Keep the on-chain path canonical.
