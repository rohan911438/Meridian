<div align="center">

# Meridian

### Every currency on Base, *one tap apart.*

**The user-owned FX desk of Base.** Swap dollars into pesos, euros and reais at real oracle rates. The spread goes to the people who supply the liquidity, not to a bank.

**[▶ Open the live app](https://meridian-iota-peach.vercel.app)** · [Proof on-chain](#proof-on-chain) · [Docs](./docs/README.md) · [Architecture](./docs/04-architecture.md) · [Every transaction](./docs/06-testnet-transactions.md)

![Meridian landing page](docs/assets/landing.jpg)

</div>

---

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
3. Go to **Send**, keep `$200 → MXN` and press send. Approve and swap land in one confirmation.
4. Open the BaseScan link on the success screen, then download your share card.

> Gas is sponsored when a paymaster URL is configured (`NEXT_PUBLIC_PAYMASTER_URL`). Without one, a little Base Sepolia ETH is needed.

## Proof on-chain

Nine contracts on **Base Sepolia (84532)**, all source-verified (Sourcify exact match).

| Contract | Address |
|---|---|
| MeridianPool (swaps + ERC-4626 vault) | [`0x78bE…485B`](https://sepolia.basescan.org/address/0x78bE46766E72FE391407f41dC551cC647e97485B) |
| ManualOracleAdapter | [`0x96A3…21b4`](https://sepolia.basescan.org/address/0x96A386f424893ccd91D08b74fDF964170c3721b4) |
| RiskConfig | [`0x7c51…73E2`](https://sepolia.basescan.org/address/0x7c5155C2E709112e007B6b046cC5875978b273E2) |
| Backstop | [`0xc1a5…1595`](https://sepolia.basescan.org/address/0xc1a51cD9785951C8402aeED4f11749D808c81595) |
| MRD-test · mUSDC · mEURC · mMXN · mBRL | see [docs/06](./docs/06-testnet-transactions.md) |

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
