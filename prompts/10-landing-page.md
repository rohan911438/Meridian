# 10 · Landing page

**Goal:** sell the dream in 10 seconds. "Every currency on Base, one tap apart."

**Read first:** `docs/01-vision.md`, `docs/02-final-idea.md`
**Depends on:** 09

## Tasks
1. **Hero:** an interactive 3D globe (Three.js / react-three-fiber) with glowing arcs between US ↔ Mexico, EU, Brazil and Nigeria. Headline: *"The FX desk of Base, owned by you."* Two CTAs: **Send money**, **Earn yield**.
2. **Live stats strip**, read from the indexer (or directly from the contracts as a fallback): total volume, average spread (bps), vault APY, "$ saved vs banks."
3. **Problem section:** three cards using the real data from `docs/02-final-idea.md` (EURC pool 7.7× daily turnover, thin peso liquidity, the leading FX venue isn't on Base). Cite sources.
4. **How it works:** three steps (Oracle price → Honest spread → LPs earn), with a small animated diagram.
5. **Comparison table:** Bank vs Wise vs Meridian for sending $200 to Mexico (fee, rate markup, time).
6. **Proof section:** the latest 5 testnet transactions with BaseScan links.
7. **Footer:** docs, GitHub, "Built on Base."

## Acceptance criteria
- First contentful paint < 2s. The globe lazy-loads and has a static fallback.
- All numbers are either live or clearly labeled as a "snapshot" with a source.

## Don't
- No fake real-time stats. If data is mocked for the demo, label it.
