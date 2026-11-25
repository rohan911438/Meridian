# 13 · Market status + Stake

**Goal:** make the safety system visible (honest spreads) and show the `$MRD` backstop.

**Read first:** `docs/04-architecture.md` (Pricing engine, Risk), `docs/05-tokenomics.md`
**Depends on:** 09, contracts from 03 and 06

## Tasks
### `/markets`
1. A table per asset: oracle price, confidence, age, market open/closed, current spread vs USDC, and the reason for any widening.
2. **Demo controls** (shown only on testnet, keeper wallet only): toggle market open/closed, nudge a price, and simulate staleness. This powers the live "spread widens" moment in the demo.
3. A small chart of spread over time per pair (from the indexer).

### `/stake`
1. Stake / request unstake / unstake / claim for MRD-test.
2. Show the APR from fees, your share, claimable rewards per token, the cooldown timer, and the **max slash per event** stated clearly.
3. A loss-history table (`LossCovered` events).

## Acceptance criteria
- Toggling the MXN market to closed on `/markets` changes the quote on `/send` within one refresh.
- Staking, then a swap, then claiming shows real fee rewards.
