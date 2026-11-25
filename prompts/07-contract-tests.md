# 07 · Contract test suite

**Goal:** confidence before deploying. Judges will look at the tests.

**Read first:** all contracts in `/contracts/src`
**Depends on:** 02–06

## Tasks
1. **Unit tests** for every public function, including every custom-error path.
2. **Fuzz tests:**
   - `quote` == `swap` output for random amounts and prices.
   - A swap never decreases pool NAV at constant prices.
   - `spreadBps` stays within `[0, maxSpreadBps]`.
   - Rounding always favors the pool.
3. **Invariant tests:** total shares ↔ NAV are consistent. The sum of staker rewards ≤ fees received.
4. **Scenario tests** that mirror the demo script in `docs/03-product.md`:
   1. LP deposits 10k
   2. Swap 200 USDC → MXN (open)
   3. Swap 500 USDC → EUR
   4. MXN market closes, then swap again (spread up)
   5. Stale oracle, then the swap reverts
   6. LP withdraws with a profit
   7. Backstop stakers claim fees
5. A coverage report. Target **≥ 90% lines** on the core contracts.

## Acceptance criteria
- All tests pass in CI, and coverage meets the target.
- Scenario test output prints a readable table (amounts, spreads) that can be pasted into docs.
