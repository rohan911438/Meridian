# 08 · Pitch

The deck, slide by slide, followed by the shot list for a demo video of 3 minutes or less. Every number here links back to a source in [07-research](./07-research.md) or to a transaction in [06-testnet-transactions](./06-testnet-transactions.md).

## Deck (10 slides)

### 1 · Title
**Meridian.** Every currency on Base, one tap apart.
*The user-owned FX desk of Base.*

### 2 · The problem
Stablecoins made dollars move at internet speed. Then they hit the currency wall.
- Sending $200 home still costs **about $12** through a bank (3–5% FX markup plus a wire fee).
- On Base, the main EUR/USD pool traded **7.7× its liquidity** in a day, and peso markets are thin.
- The leading on-chain FX venue launched on **Polygon**, not Base.

### 3 · Why now
- Non-USD stablecoins reached **$2B** in supply, up 43% this year.
- Base's own leadership names stablecoin payments and tokenization as its 2026 priorities.
- Oracle-priced markets are now proven: prop AMMs on Solana and HLP on Hyperliquid.

### 4 · The solution
One contract that prices every currency pair from oracles, with a spread you can read.
- **Send:** $200 → 3,931 MXN for about 40¢, settled in about a second.
- **Earn:** deposit USDC and become the market maker. The spread is your yield.
- **Safe by construction:** the spread widens when markets close, and the contract refuses to fill when data is stale or uncertain.

### 5 · Demo
Live on Base Sepolia. Nine verified contracts and 40+ real transactions.
(Screenshots: landing, send, markets. QR code to the app.)

### 6 · How it works
Oracle mid ± five-part spread: **base + closed + confidence + staleness + inventory skew**, capped at 300 bps.
Hard reverts beyond max age or max confidence. Every quote returns its own breakdown on-chain.
Keeper → Oracle → Pool ← LPs. 15% of the spread goes to the `$MRD` Backstop, which covers losses first.

### 7 · Proof
| Moment | Result |
|---|---|
| $200 → MXN, market open | 21 bps |
| Same send, market closed | 46 bps (+25 honest premium) |
| Oracle confidence at 2% | `ConfidenceTooWide`, no fill |
| BRL price 61 min old | `StalePrice`, no fill |
| Keeper refresh, retry | Fills at 22 bps |

77 contract tests, 3 invariants, 95% line coverage.

### 8 · `$MRD`
A token with a job: first-loss capital for the desk.
- Earns 15% of every spread, paid in USDC, EURC, MXN and BRL. No emissions.
- Slashable up to 30% per incident, with a cooldown that stays slashable.
- TGE only after a real fee track record exists.

### 9 · Roadmap
- **Now:** testnet desk with USD, EUR, MXN, BRL. Passkeys and a public quote API.
- **Next:** mainnet with real EURC / MXNe / BRZ, Pyth + Chainlink cross-check, timelocked multisig, aggregator routing.
- **Then:** cNGN and more emerging-market currencies, plus tokenized stocks and T-bills on the same engine during market hours.

### 10 · The ask
Make Meridian the FX layer of Base.
- Intros to wallets, payroll and remittance apps that need FX routing
- Issuer partnerships for local-currency stablecoins
- Support for the mainnet launch and audit

*Money should move like messages do.*

---

## Demo video shot list (≤ 3:00)

| Time | Screen | Voice-over |
|---|---|---|
| 0:00–0:25 | Landing hero, globe spinning, live quote card | "Stablecoins made dollars instant. But the moment you need pesos or euros, you're back to banks. On Base, demand already runs 7.7 times ahead of FX liquidity." |
| 0:25–0:40 | Sign in with passkey → Get test funds | "No seed phrase. A passkey, one tap, and we have test dollars." |
| 0:40–1:15 | /send: $200 → MXN, open the spread tooltip, press send, success screen, BaseScan tab | "$200 to Mexico at the real oracle rate. Here's every basis point we charge, and why. A bank takes about $12. We take about 40 cents. Settled in about a second." |
| 1:15–1:45 | /vault: deposit 1,000, NAV and fees earned, inventory donut | "Who earns that spread? Anyone. Deposit USDC and you are the market maker. Real yield from real trades." |
| 1:45–2:25 | /markets keeper panel: close MXN market → /send shows 46 bps with the closed notice → widen confidence → swap fails with plain-language error → BaseScan StalePrice revert | "When FX markets close, we don't pretend. The spread widens honestly. When data gets stale or uncertain, the contract refuses to trade. These are real reverted transactions on Base." |
| 2:25–2:50 | /stake, then /proof page scroll | "$MRD stakers back the desk, cover losses first, and earn a share of every spread. Nine verified contracts, every step on-chain." |
| 2:50–3:00 | Final CTA: "Money should move like messages do." | "Meridian. Every currency on Base, one tap apart." |

Recording tips: use the keeper wallet for the markets segment so the demo controls are visible. Reopen the MXN market and refresh prices afterwards: `cd services/keeper && npm run tick`.
