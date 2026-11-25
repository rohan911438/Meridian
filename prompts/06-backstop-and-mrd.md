# 06 · Backstop + `$MRD` (testnet)

**Goal:** show the token's real job. Stakers earn protocol fees and cover vault losses first.

**Read first:** `docs/05-tokenomics.md`
**Depends on:** 04, 05

## Tasks
1. **`MRDTest.sol`**: ERC-20 `MRD-test` (18 decimals), with a faucet for the demo. Label it clearly as a test token.
2. **`Backstop.sol`**:
   - `stake(amount)` / `requestUnstake(amount)` / `unstake()` with a cooldown (e.g. 7 days on mainnet, 5 minutes on testnet).
   - Receives protocol fees in any pool asset and distributes them pro rata to stakers. Use an accumulator per reward token (`rewardPerShare`). `claim()` pays out all reward tokens.
   - `coverLoss(asset, amountUsd)`, callable only by the pool's owner/guardian, sells (for the MVP, transfers) staked value to the pool, up to `maxSlashBps` per event (e.g. 30%). Emits `LossCovered`.
3. Point `RiskConfig.treasury` at the Backstop so swap fees flow there automatically.

## Acceptance criteria
- Two stakers in a 70/30 split receive 70/30 of the fees.
- The slash cap is enforced. Stakers who request unstake during the cooldown are still slashable.
- An end-to-end test: swaps → fees → stakers claim.

## Don't
- Don't do real token economics (vesting, governance) here. Those are mainnet work.
