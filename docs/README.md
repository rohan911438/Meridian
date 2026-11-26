# Meridian docs

> **Meridian: markets close, Meridian doesn't.** The user-owned market maker for real-world assets on Base: FX and tokenized stocks.
> Swap between currency stablecoins and tokenized assets at oracle-backed prices. The spread goes to the people who supply the liquidity.

*"Meridian" is a working name.*

| # | Doc | What's inside |
|---|-----|---------------|
| 01 | [Vision](./01-vision.md) | Why this matters, what the world looks like if we win, roadmap |
| 02 | [Final idea](./02-final-idea.md) | The problem, the evidence, ideas we rejected and why, the solution |
| 03 | [Product](./03-product.md) | Users, core flows, screens, MVP scope for the hackathon |
| 04 | [Architecture](./04-architecture.md) | System design, contracts, pricing engine, oracle, risk and security |
| 05 | [Tokenomics](./05-tokenomics.md) | `$MRD`: utility, backstop staking, fee flows, distribution |
| 06 | [Testnet transactions](./06-testnet-transactions.md) | Live Base Sepolia deployments and demo transactions, with BaseScan links |
| 07 | [Research & sources](./07-research.md) | Every data point used, with links |
| 08 | [Pitch](./08-pitch.md) | 10-slide deck content and a shot-by-shot demo video script |
| 09 | [Stock Desk](./09-stock-desk.md) | Tokenized stocks 24/7: on-chain NYSE calendar, √t gap-risk pricing, proof, Stocks Maxxing entry |

## The pitch in 30 seconds

Base wants every currency and every stock onchain, but there's no deep place to swap them.

- The main EURC/USDC pool on Base did **$8.3M of volume in a day on $1.08M of liquidity**.
- Peso stablecoins on Base are "still thin for serious scale."
- The leading onchain FX venue launched on Polygon, not Base.

Solana fixed execution with **prop AMMs** (oracle-priced market makers). Hyperliquid fixed ownership with **HLP** (a vault where users are the market maker). Base has neither for currencies.

**Meridian brings both to Base:** oracle-priced FX swaps, a vault anyone can deposit into to earn the spread, and on-chain checks on every quote.
