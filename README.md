<div align="center">

# Meridian

### Markets close. *Meridian doesn't.*

**The user-owned market maker for real-world assets on Base.** Buy tokenized Tesla on a Sunday or send dollars home as pesos, at real oracle prices, with a spread that tells you exactly how long the market has been dark. The spread goes to the people who supply the liquidity, not to a bank.

🏆 Built for **Base Builder Quest: Stocks Maxxing Season** · Track: **Programmable Stock Markets** · [Why it fits](./docs/09-stock-desk.md)

**[▶ Open the live app](https://meridian-iota-peach.vercel.app)** · [Proof on-chain](#proof-on-chain) · [Docs](./docs/README.md) · [Architecture](./docs/04-architecture.md) · [Every transaction](./docs/06-testnet-transactions.md)

![Meridian landing page](docs/assets/landing.jpg)

</div>

---

## The Stock Desk: tokenized stocks that never close

Coinbase's tokenized stocks trade on Base 24/7, but their prices stop moving when New York closes, which is **80% of the week**. Today a protocol either refuses to trade them off-hours or trades Friday's price as if it were live and lets LPs eat the gap.

Meridian prices the dark hours:

- **The NYSE calendar is in the contract.** `EquitySessionOracle` turns `block.timestamp` into New York time, with daylight saving, holidays and early closes. Regular, pre-market, after-hours, overnight or closed is decided by code, not by a keeper.
- **Gap risk grows like uncertainty does:** `8 bps × √hours since the close`, capped at 150. A Tuesday-night trade pays 8 bps; Monday's pre-market after a weekend pays 64.
- **Frozen feeds never settle.** During a split or dividend, a freeze makes every swap revert until the feed resumes. Earnings windows add extra confidence. Both levers can only make trading safer.
- **Real prices:** the keeper mirrors Chainlink's NAV feeds for Coinbase tokenized stocks on Base mainnet.
- **LP-owned:** a separate ERC-4626 vault earns the off-hours premium, so FX LPs never carry equity risk.

![Stock Desk: NYSE session read on-chain, gap-risk curve and spread breakdown](docs/assets/stocks.jpg)

Recorded on **Thanksgiving Day 2026**, with the NYSE closed and the contract knowing it:

| What happened | Result | Tx |
|---|---|---|
| Buy $500 of mTSLA on a market holiday | 1.30256 mTSLA at **53 bps** (incl. **26 bps gap risk**) | [0x14cd…069f](https://sepolia.basescan.org/tx/0x14cd680eb789789a4ec1217dd47471bcfc6f11c92d10cf2fa5a13fec875e069f) |
| Buy $2,000 off-hours (cap $1,000) | 🛑 `TradeTooLarge` | [0xbf18…537a](https://sepolia.basescan.org/tx/0xbf18a490b647d6ec4976f22ef16004824e35825a845d51bbdc5d5ba7a757537a) |
| Buy mNVDA inside an earnings window | **172 bps** (+120 event confidence) | [0xc48e…396b](https://sepolia.basescan.org/tx/0xc48ee2f233cef28342b9330e9e46b05c0309803246884e33d3bd2d9333da396b) |
| Swap into mAAPL during a corporate-action freeze | 🛑 `ConfidenceTooWide(10000, 300)` | [0x6507…2445](https://sepolia.basescan.org/tx/0x650767b258caf0bb4eeec7ca546660e1cfd2801139f918e38de691f458972445) |
| Same swap after unfreeze | fills at **52 bps** | [0x04c3…a6b9](https://sepolia.basescan.org/tx/0x04c320cdf5f989c8039f76270aa0bcf94d74efdb34ac2b9f783c3772eb7da6b9) |

Full design, math and tests: [docs/09-stock-desk.md](./docs/09-stock-desk.md).

---

# The FX desk

## Why this exists

Stablecoins made sending dollars instant and almost free. The last hop, turning those dollars into the currency people actually spend, is where the cost still hides.

- Base's main EUR/USD pool traded **7.7× its own liquidity** in a single day. Demand is far ahead of the depth available.
- Non-USD stablecoins crossed **$2B** in supply, up 43% this year, yet peso and real markets on Base are still thin.
- The leading on-chain FX venue launched on Polygon. **The chain built for global payments has no FX desk.**

Solana proved that oracle-priced markets beat thin AMM pools. Hyperliquid proved users can own the market maker. **Meridian brings both to Base.**

## What it does

| | |
|---|---|
| **Send** | $200 → Mexico in about a second, for about 40¢ instead of about $12. You trade at the oracle mid-market rate plus a spread you can inspect, basis point by basis point. |
| **Earn** | Deposit USDC into an ERC-4626 vault and become the market maker. Every spread paid raises your share value: real yield from real trades, not emissions. |
| **Stay safe** | When FX markets close, spreads widen honestly. If a price is stale or uncertain, the contract **refuses to trade**. Both cases are proven on-chain below. |
| **Back it** | Stake `$MRD` as first-loss capital (slash capped at 30% per incident) and take 15% of every spread, paid in the currencies traded. |

<table>
<tr>
<td><img src="docs/assets/send.jpg" alt="Send flow" /></td>
<td><img src="docs/assets/markets.jpg" alt="Markets and oracle status" /></td>
</tr>
<tr>
<td align="center"><sub>Send: live quote, honest spread, bank comparison</sub></td>
<td align="center"><sub>Markets: oracle freshness and the reason behind every bps</sub></td>
</tr>
</table>

## Try it in under 2 minutes

1. Open the app and **Sign in with a passkey** (Coinbase Smart Wallet, no seed phrase).
2. Tap **Get test funds**. One confirmation drips mUSDC, mEURC, mMXN, mBRL and MRD-test.
3. Go to **Stocks**, pick TSLA and buy $500. Watch the spread break down into base, closed premium and gap risk.
4. Go to **Send**, keep `$200 → MXN` and press send. Approve and swap land in one confirmation.
5. Open the BaseScan link on the success screen, then download your share card.

> Gas is sponsored for Smart Wallet users through a server-side Coinbase paymaster proxy (`/api/paymaster`). The Stock Desk is not available to US visitors.

## Proof on-chain

Eighteen contracts on **Base Sepolia (84532)**, all source-verified (Sourcify exact match).

| Contract | Address |
|---|---|
| MeridianPool (swaps + ERC-4626 vault) | [`0x78bE…485B`](https://sepolia.basescan.org/address/0x78bE46766E72FE391407f41dC551cC647e97485B) |
| ManualOracleAdapter | [`0x96A3…21b4`](https://sepolia.basescan.org/address/0x96A386f424893ccd91D08b74fDF964170c3721b4) |
| RiskConfig | [`0x7c51…73E2`](https://sepolia.basescan.org/address/0x7c5155C2E709112e007B6b046cC5875978b273E2) |
| Backstop | [`0xc1a5…1595`](https://sepolia.basescan.org/address/0xc1a51cD9785951C8402aeED4f11749D808c81595) |
| MRD-test · mUSDC · mEURC · mMXN · mBRL | see [docs/06](./docs/06-testnet-transactions.md) |
| **Stock Desk:** EquitySessionOracle | [`0x317a…3540`](https://sepolia.basescan.org/address/0x317ac79eBf725c4059c2425503F6208b52863540) |
| **Stock Desk:** StockPool (MeridianPool, separate vault) | [`0x9325…68a6`](https://sepolia.basescan.org/address/0x93252Bd29A18E7D502C70459d3496dCCC7D968a6) |
| **Stock Desk:** StockRiskConfig · mAAPL · mNVDA · mTSLA · mGOOGL · mMSFT · mAMZN | see [docs/06](./docs/06-testnet-transactions.md#stock-desk-tokenized-stocks) |

Key moments, as real transactions:

| What happened | Result | Tx |
|---|---|---|
| Send $200 → Mexico, market open | 3,931.73 MXN at **21 bps** | [0x1d15…ef73](https://sepolia.basescan.org/tx/0x1d152f14b615bd218cfd595c48db83eaacffd82d4bb4080c0ece0936230def73) |
| Same send, FX market closed | **46 bps** (+25 closed premium) | [0xf04f…31a9](https://sepolia.basescan.org/tx/0xf04fde1058b65ed6b6e4f7830d433eef68f5f1d442503272d79b9951159031a9) |
| Oracle confidence widened to 2% | 🛑 `ConfidenceTooWide`, no fill | [0xba51…22c7](https://sepolia.basescan.org/tx/0xba5199b0ce8245d57eb72de52642f2e4174382598cf9f453d939fcd84b0f22c7) |
| Swap against a 61-minute-old BRL price | 🛑 `StalePrice(mBRL, 3660, 3600)` | [0xd098…e9c3](https://sepolia.basescan.org/tx/0xd0985c7c58f9bfecb464c67b6b1b137ce00432aa3d4cac8c71ae86c207ece9c3) |
| Keeper refreshes, same swap retried | fills at **22 bps** | [0x3456…75d8](https://sepolia.basescan.org/tx/0x3456d4946db92435dde607f7d15c1455b807679dcaaf5cde8e8cb47a0e1175d8) |

## How it works

```mermaid
flowchart LR
  U[Sender / Smart Wallet] -->|swap| P[MeridianPool]
  LP[Liquidity providers] -->|deposit USDC| P
  K[Keeper] -->|setPrices · market hours| O[Oracle adapter]
  O --> EQ[EquitySessionOracle: NYSE calendar + gap risk]
  EQ --> SP[Stock Desk pool]
  SP -->|15% of spread| B
  O -->|price · confidence · age| P
  R[RiskConfig] -->|spreads · caps · pause| P
  P -->|15% of spread| B[$MRD Backstop]
  B -->|first-loss cover| P
  P -. events .-> API["/api/stats · /api/quote"]
```

Every quote is the oracle mid ± a **five-part spread**, and each part is returned on-chain in `SpreadBreakdown`:

```
spread = base + closed-market premium + confidence premium + staleness premium + inventory skew
         (clamped to 300 bps; hard reverts past max age or max confidence)
```

Read more in [docs/04-architecture.md](./docs/04-architecture.md) and [docs/05-tokenomics.md](./docs/05-tokenomics.md).

## Repo

```
contracts/   Solidity 0.8.24 · Foundry · 77 tests (unit, fuzz, invariants) · 95% line coverage
             ops/ — viem scripts that ran the on-chain demo and generate docs/06
app/         Next.js 15 · wagmi/viem · Smart Wallet · EIP-5792 batching · three.js globe
             /api/quote (public quoter) · /api/stats (event indexer)
services/    keeper/ — heartbeat + deviation price pushes, FX market hours, GitHub Actions cron
docs/        vision · idea · product · architecture · tokenomics · research · tx log
prompts/     the step-by-step build plan this repo was built from, with PROGRESS.md
```

## Run locally

```bash
# contracts
cd contracts && forge build && forge test

# app
cd app && npm install && npm run dev        # http://localhost:3000

# keeper (needs KEEPER_PRIVATE_KEY, which holds only the keeper role)
cd services/keeper && npm install && npm run dry
```

Public quote API:

```bash
curl "https://meridian-iota-peach.vercel.app/api/quote?in=USDC&out=MXN&amount=200"
```

## Status

Hackathon build on **Base Sepolia**. Test tokens have no value. Not audited. The mainnet path (Pyth + Chainlink cross-check, timelocked multisig, real EURC/MXNe/BRZ/cNGN) is in [docs/04](./docs/04-architecture.md).

MIT licensed.
