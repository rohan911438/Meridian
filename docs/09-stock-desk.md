# 09 · Stock Desk: tokenized stocks that never close

> **Entry for Base Builder Quest: Stocks Maxxing Season** (Nov 5 – Dec 12, 2026)
> **Track: Programmable Stock Markets.** A net-new market primitive: session-aware, LP-owned liquidity for tokenized US equities.
> **Status: ✅ live on Base Sepolia**, 9 new contracts, all Sourcify exact-match verified, 9 recorded demo transactions.

## The problem

Coinbase's tokenized stocks are live on Base (138 of them on 2026-11-26), and they trade 24/7. Their reference prices don't.

- The NYSE regular session is **32.5 hours out of 168**. For the other **135.5 hours (80% of the week)**, Chainlink's NAV feeds hold the last close and stop updating.
- Base's own docs warn integrators: *never settle against a frozen feed*. During a corporate action, the feed freezes until the new multiplier is confirmed.
- So today a protocol that quotes a tokenized stock on a Saturday has two bad options. It can **refuse to trade**, which wastes the 24/7 promise. Or it can **trade at Friday's price as if it were live**, which hands free money to anyone who reads Sunday's news first, paid by the LPs.

Nobody prices the dark hours. That is the gap Meridian's Stock Desk fills.

## The primitive: an on-chain trading calendar plus a gap-risk spread

`EquitySessionOracle` wraps the raw price feed and adds three things the pool reads on every quote.

### 1. The NYSE calendar lives in the contract

`session(block.timestamp)` returns `Closed | PreMarket | Regular | AfterHours | Overnight`, computed entirely on-chain:

- UTC → New York local time with **US daylight-saving rules** (second Sunday of March to first Sunday of November). This uses Hinnant's civil-date algorithm in `UsEquityCalendar.sol`.
- **Holidays and early closes** come from an admin-set table covering the 2026-27 NYSE calendar. Thanksgiving 2026 is a holiday and the day after closes at 13:00.
- The overnight session runs from Sunday 20:00 to Friday 04:00. Friday night through Sunday is the weekend gap.

The pool's `marketOpen` flag for a stock is `session == Regular`. **No keeper can mark the market open when it isn't.**

### 2. Gap risk grows with √time

Outside the regular session, the confidence band widens by

```
gapConfBps = min(k · √(hours since last regular close), cap)        k = 8 bps, cap = 150 bps
```

Price uncertainty grows roughly with the square root of time (random-walk variance is linear in t). So:

| Moment | Hours dark | Gap risk |
|---|---|---|
| Tuesday 17:00 ET (1 h after close) | 1 | 8 bps |
| Wednesday 08:00 ET (pre-market) | 16 | 32 bps |
| Thanksgiving, 10 h after Wednesday's close | 10 | 25 bps (measured on-chain) |
| Monday 08:00 ET after a weekend | 64 | 64 bps |

The pool already turns confidence into spread (`confMultiplier`) and rejects anything beyond `maxConfBps` (3% for stocks). So gap risk flows straight into the quote with **no change to the audited pool code**.

### 3. Two keeper levers that can only make trading safer

- **Earnings window:** `setEventWindow(token, start, end, confBps ≤ 500, label)` adds extra confidence for up to 3 days.
- **Corporate-action freeze:** `setFrozen(token, true, reason)` sets confidence to 100%, so every swap reverts with `ConfidenceTooWide`. The keeper freezes automatically while Coinbase's API reports `paused_features` for that stock.

Neither lever can tighten a spread, mark a market open or move a price. A compromised keeper can at worst pause trading.

## The full spread on a stock

```
spread = base (8)
       + closed premium (15, outside the regular session)
       + confidence (feed 1 + gap risk k·√h + earnings window)
       + staleness (only if the feed is late during the session)
       + inventory skew (0 to 60)
       clamped to the 300 bps global max; reverts past 3% confidence
```

Size caps also follow the session: **$10,000 per trade during the regular session, $1,000 off-hours**.

## Architecture

```mermaid
flowchart LR
  CL["Chainlink NAV feeds<br/>Coinbase tokenized stocks<br/>(Base mainnet)"] --> K["Keeper<br/>services/keeper/stocks.mjs"]
  API["Coinbase Tokenized<br/>Stocks API"] -. fallback + paused flag .-> K
  K -- setPrices --> RAW["ManualOracleAdapter<br/>(raw prices)"]
  K -- setFrozen / setEventWindow --> EQ
  RAW --> EQ["EquitySessionOracle<br/>NYSE calendar + gap risk"]
  EQ --> SP["StockPool<br/>(MeridianPool, ERC-4626)"]
  SP -- protocol fees --> BS["$MRD Backstop<br/>(shared with FX desk)"]
  U["Trader / LP"] --> SP
```

- **Same pool contract, separate vault.** The Stock Desk is an unchanged `MeridianPool` with its own `RiskConfig`. FX LPs never carry equity risk. Stock LPs earn the off-hours premium.
- **One backstop for both desks.** The Stock Desk's protocol fees flow to the existing `$MRD` Backstop, which now pays rewards in six stock tokens too.
- **Real prices.** The keeper reads Chainlink's NAV feed for each Coinbase tokenized stock on Base mainnet (for example `0xFaf8…DCb4` for TSLA) and mirrors it onto Base Sepolia test tokens. If the source is older than 26 h (beyond the feed's 24 h heartbeat), it doesn't push, and the pool's own 1-hour staleness limit takes over.

## Proof on Base Sepolia (Thanksgiving Day 2026, NYSE closed)

| # | What happened | Result |
|---|---|---|
| 1 | Buy $500 of mTSLA while closed | ✅ 1.30256 mTSLA at **53 bps** = base 8 + closed 15 + confidence 27 (incl. 26 gap) + skew 3 |
| 2 | Buy $2,000 off-hours | 🛑 `TradeTooLarge(2000, 1000)` |
| 3 | Keeper opens an earnings window on mNVDA (+120 bps, 1 h) | ✅ |
| 4 | Buy $300 of mNVDA in the window | ✅ **172 bps** (confidence 147) |
| 5 | Keeper freezes mAAPL (simulated split) | ✅ |
| 6 | Swap into frozen mAAPL | 🛑 `ConfidenceTooWide(mAAPL, 10000, 300)` |
| 7 | Keeper unfreezes | ✅ |
| 8 | Same swap | ✅ 52 bps |
| 9 | Sell the mTSLA back | ✅ 494.86 mUSDC at 50 bps |

Every hash is in [docs/06](./06-testnet-transactions.md#stock-desk-tokenized-stocks) and on the [Proof page](https://meridian-iota-peach.vercel.app/proof).

## Tests

- `test/EquitySessionOracle.t.sol`: **19 tests**, including a fuzzed civil-date round trip, DST boundaries for 2026, every session boundary, holidays, early closes, weekend gap, √t gap risk, and pool integration (holiday pricing, off-hours cap, freeze → revert → unfreeze → fill, earnings window). The suite totals **96 tests**.
- `services/keeper/test/stocks.test.mjs`: **7 tests** for the keeper's decision logic (deviation, heartbeat, 6 h closed heartbeat, stale source never pushed, freeze/unfreeze, missing source).

## Compliance posture

- **Testnet mirrors, not securities.** `mAAPL`, `mNVDA`, `mTSLA`, `mGOOGL`, `mMSFT` and `mAMZN` are labelled on-chain as *"Meridian Testnet X (mirror, not a security)"*. They have no faucet, carry no shareholder rights, and are not affiliated with Coinbase or the listed companies.
- **No US users.** `/stocks` is geoblocked at the edge (`x-vercel-ip-country`), in line with Coinbase's eligibility rule and the Quest FAQ. This is a front-end control; the testnet contracts are permissionless.
- **No token launch.** `$MRD` is testnet-only and will not launch during the Quest.

## Submission checklist (deadline Dec 12, 2026, 23:59 UTC)

- [x] Built on Base (Base Sepolia; testnet entries are judged equally per Rules §5)
- [x] Fits the Programmable Stock Markets track (new market infrastructure)
- [x] Original work, with what was built during the Quest documented here and in git history
- [ ] Loom demo posted on X tagging @buildonbase (script in [docs/08](./08-pitch.md))
- [ ] Submission form with the X post link and track
