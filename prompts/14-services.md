# 14 · Keeper, quoter, indexer

**Goal:** the off-chain pieces that keep prices fresh and dashboards live.

**Read first:** `docs/04-architecture.md` (Off-chain)
**Depends on:** 08

## Tasks
1. **Keeper** (`/services/keeper`, TypeScript + viem):
   - Fetch FX rates (Pyth Hermes API, or a public FX API as a testnet fallback), and push `setPrice` to ManualOracleAdapter every N minutes and on deviations > X bps.
   - Flip `setMarketOpen` according to FX market hours (closed Fri 22:00 UTC → Sun 22:00 UTC).
   - Run as a Vercel cron or a small always-on worker. Log every update.
2. **Indexer** (`/services/indexer`, Ponder recommended):
   - Index `Swap`, `Deposit`, `Withdraw`, `PriceUpdated`, `MarketStatusChanged` and the backstop events.
   - Expose a GraphQL/REST API: volume, fees, NAV history, spread history, the latest transactions.
3. **Quoter API** (stretch): `GET /quote?in=&out=&amount=` mirroring the on-chain `quote()` for aggregators. Optional signed firm quotes with an expiry, verified on-chain against oracle bounds.

## Acceptance criteria
- Prices on Base Sepolia stay fresh (age < `staleKneeAge`) without manual action.
- The landing page and vault dashboard read their stats from the indexer.

## Don't
- The keeper key only holds the keeper role. It's never the owner key.
