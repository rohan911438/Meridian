# 03 · Risk config

**Goal:** one place for every per-asset risk parameter, with hard bounds enforced in code.

**Read first:** `docs/04-architecture.md` (Pricing engine, Risk and security)
**Depends on:** 02

## Tasks
1. **`RiskConfig.sol`**: owner-controlled (a timelocked multisig later). Stores per asset:
   - `enabled`
   - `baseSpreadBps` (e.g. USDC 0, EURC 4, MXN 10, BRL 12)
   - `closedPremiumBps` (added when the market is closed, e.g. 25)
   - `maxAge` (hard staleness limit, e.g. 1h when open, 72h when closed) and `staleKneeAge` (the age where the stale premium starts)
   - `stalePremiumBpsPerHour`
   - `maxConfBps` (confidence/price limit above which swaps revert)
   - `confMultiplier` (spread added per bp of confidence)
   - `targetWeightBps` (share of NAV, sums to 10,000)
   - `maxSkewPremiumBps`
   - `maxExposureUsd` (cap on the vault's holdings of this asset)
   - `maxTradeUsdOpen`, `maxTradeUsdClosed`
2. Global settings: `maxSpreadBps` (e.g. 300), `protocolShareBps` (e.g. 1500), `treasury/backstop` address, `paused`.
3. **Hard bounds in setters**, e.g. `baseSpreadBps ≤ 200`, `maxSpreadBps ≤ 1000`, `protocolShareBps ≤ 3000`. Revert with custom errors.
4. Emit `AssetConfigUpdated` and `GlobalConfigUpdated`.

## Acceptance criteria
- Tests: bounds enforced, only the owner can set values, weights validated, pause works.
- Default config for the four test assets lives in a script and matches `docs/04-architecture.md`.

## Don't
- No upgradeable proxies in the MVP. Keep it simple and auditable.
