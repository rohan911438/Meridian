# 08 · Pitch

**Base Builder Quest: Stocks Maxxing Season · Programmable Stock Markets track.**

This file has the deck slide by slide, the Loom demo shot list (≤ 3 minutes) and the X post to submit with. Every number links back to a source in [07-research](./07-research.md) or a transaction in [06-testnet-transactions](./06-testnet-transactions.md).

## Deck (10 slides)

### 1 · Title
**Meridian.** Markets close. Meridian doesn't.
*The user-owned market maker for real-world assets on Base.*

### 2 · The problem
Tokenized stocks made Apple tradable on a Saturday. Nobody made it *priceable* on a Saturday.
- The NYSE regular session is **32.5 of 168 hours**. For **80% of the week**, Chainlink's NAV feeds hold the last close.
- Base's docs say it plainly: *never settle against a frozen feed*.
- So protocols either **refuse to trade off-hours**, which wastes the 24/7 promise, or **trade Friday's price as if it were live**, which hands LPs' money to whoever reads Sunday's news first.

### 3 · Why now
- **138 Coinbase tokenized stocks** are live on Base, with Chainlink NAV feeds and a public API (Nov 2026).
- Base made tokenized stocks its season: Stocks Maxxing, $100k+.
- Oracle-priced, LP-owned markets are proven: prop AMMs on Solana, HLP on Hyperliquid.

### 4 · The solution
**A market maker that knows what time it is in New York.**
- **The NYSE calendar is in the contract:** daylight saving, holidays, early closes. `block.timestamp` is the only input.
- **Gap risk = 8 bps × √hours since the close.** 8 bps on Tuesday night, 64 bps on Monday's pre-market.
- **Frozen feeds never settle:** corporate-action freezes revert every swap, and earnings windows add confidence.
- **Owned by LPs:** deposit USDC, earn the off-hours premium.

### 5 · Demo
Live on Base Sepolia: **18 verified contracts**, recorded on Thanksgiving Day with the NYSE closed.
(Screenshots: landing, /stocks with the gap-risk curve, /proof. QR code to the app.)

### 6 · How it works
`Chainlink NAV (Base mainnet) → keeper → EquitySessionOracle (calendar + √t) → MeridianPool (Stock Desk vault)`.
Spread = base + closed premium + confidence (feed + gap + earnings) + staleness + inventory skew, capped at 300 bps. Reverts past 3% confidence.
Trades are capped at $10k during the session and $1k off-hours. The same unchanged pool contract also runs an FX desk (USD ⇄ EUR/MXN/BRL), which shows the primitive generalizes to any asset that trades in sessions.

### 7 · Proof (Thanksgiving 2026, NYSE closed)
| Moment | Result |
|---|---|
| Buy $500 mTSLA on the holiday | 53 bps, incl. 26 bps gap risk |
| Buy $2,000 off-hours | `TradeTooLarge`, no fill |
| Buy mNVDA in an earnings window | 172 bps (+120 confidence) |
| Swap into a frozen mAAPL | `ConfidenceTooWide`, no fill |
| Unfreeze, retry | fills at 52 bps |

96 contract tests (19 for the calendar and gap risk, including a fuzzed date round trip) and 13 keeper tests.

### 8 · Who wins
- **Traders:** a real price on a Sunday, with the cost of the weekend shown to the basis point.
- **LPs:** finally paid for warehousing gap risk, instead of being picked off by it.
- **Builders:** `GET /api/quote?in=USDC&out=TSLA` returns the quote plus the NYSE session and gap risk. Agents can decide *when* to trade.
- **`$MRD` stakers:** first-loss capital across both desks. Not launched; no token during the Quest.

### 9 · Roadmap
- **Now:** 6 megacaps plus FX on testnet, an on-chain calendar, a keeper mirroring real Chainlink NAVs.
- **Next:** list real Coinbase B20 stock tokens on mainnet, an audit, a timelocked multisig, aggregator routing.
- **Then:** every session-traded asset: ETFs, international exchanges (LSE, TSE calendars), T-bills, FX.

### 10 · The ask
Make Meridian the weekend liquidity layer for tokenized stocks on Base.
- Intros to wallets and apps listing Coinbase tokenized stocks
- Launch support with Base partners for a mainnet Stock Desk
- Audit support

*Markets close. Meridian doesn't.*

---

## Loom demo shot list (≤ 3:00)

| Time | Screen | Voice-over |
|---|---|---|
| 0:00–0:20 | Landing hero "Markets close. Meridian doesn't.", then scroll to the live NYSE card | "Tokenized stocks trade on Base all week. But Wall Street is dark 80% of the time, and protocols either stop trading or pretend Friday's price is live." |
| 0:20–0:35 | Sign in with passkey → Get test funds | "No seed phrase. A passkey and one tap, and we have test dollars." |
| 0:35–1:20 | /stocks: session panel ("Market holiday", opens in…), gap-risk curve with the "now" dot, pick TSLA, buy $500, open the spread breakdown, confirm | "Meridian reads the NYSE calendar inside the contract. Right now it's a holiday, ten hours since the close, so the band is 8 bps times the square root of ten. Here's every basis point: base, closed premium, gap risk. One confirmation and it's done." |
| 1:20–1:50 | Type $2,000 → the TradeTooLarge message; then /proof, the frozen mAAPL row and its BaseScan revert | "Off-hours, size is capped. And when a stock is mid-split, the keeper freezes it and the contract refuses to settle, exactly as Base's docs require. Real reverted transactions." |
| 1:50–2:15 | /stocks vault card → deposit 1,000 | "Who earns the weekend premium? Anyone. Deposit USDC and you're the market maker, in a vault separate from FX." |
| 2:15–2:40 | Terminal: `curl …/api/quote?in=USDC&out=TSLA&amount=500` showing `nyse.session` and `gapRiskBps`; then the Send page in 5 s | "Builders and agents get the session and gap risk in one call. And the same engine already runs an FX desk, because currencies close on weekends too." |
| 2:40–3:00 | /proof scroll: 18 verified contracts | "Eighteen verified contracts, every claim a transaction. Meridian: markets close, Meridian doesn't." |

## X post (submission)

> Tokenized stocks trade on Base 24/7. Wall Street is dark 80% of the week.
>
> Meridian prices the dark hours: the NYSE calendar lives in the contract, and gap risk = 8 bps × √hours since the close. Frozen feeds never settle.
>
> Live on Base Sepolia, recorded on Thanksgiving with the market closed 👇
> [Loom link] · [app link]
>
> Built for #StocksMaxxing, Programmable Stock Markets track @buildonbase

Recording tips:
- Record during a closed session (evenings, weekends or holidays) so the gap-risk dot is visible. During the regular session the panel shows "Regular session" with 0 bps, which is also a good contrast shot.
- Refresh prices first: `cd services/keeper && npm run tick`.
