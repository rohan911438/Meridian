# 01 · Vision

## One line

**Every currency on Base, one tap apart, at prices better than a bank, with the profit going to the people who provide the liquidity.**

## The world today

- Sending $200 from the US to Mexico through a bank costs about $10–15 in fees and FX markup. Wise costs a few dollars. Both take one to several days.
- Stablecoins already move money in seconds for cents. The **last hop, converting dollars into a local currency, is still the expensive part**, onchain as much as off.
- Base is betting on exactly this. Its creator calls equities and **non-dollar stablecoins** the leaders of the coming "tokenization supercycle," and several teams in its own accelerator are building payments for Brazil, Africa and other emerging markets.
- But liquidity for those currencies on Base is thin. Spreads are wide, pools get drained, and the profit from market making goes to a few private operators.

## The world we're building

1. **A remittance sender in Texas** opens an app, types "send $200 to Mom in Monterrey," and the recipient gets MXNe in seconds. The total cost is cents, at a rate within a few basis points of the real market rate.
2. **A merchant in Lagos** accepts USDC and settles in cNGN automatically, without a bank FX desk.
3. **A saver anywhere** deposits USDC into the Meridian vault and earns yield from real FX trading fees, not token emissions.
4. **Every wallet and aggregator on Base** (Base App, LiFi, Coinbase Wallet) routes currency swaps through Meridian because it has the best price.
5. **Base becomes the global FX layer for stablecoins.** In practice that means the place where dollars turn into every other currency.

## Principles

- **Real yield only.** Liquidity providers earn from spreads paid by real traders. No emission farming.
- **Be honest about prices.** When markets are closed or oracles are stale, spreads widen visibly. We never quote a price we can't defend.
- **Check quotes on-chain.** Every fill is checked against oracle bounds on-chain.
- **User-owned.** Market-making profits belong to depositors and stakers, not a private desk.
- **Base-first.** Built on Base primitives: Smart Wallet, paymasters, B20 tokens, Flashblocks.

## Roadmap

| Phase | Timeline | Milestones |
|---|---|---|
| **0 · Hackathon** | Now | Docs, contracts on Base Sepolia, swap and vault demo, Wise-style send flow, live testnet transactions |
| **1 · Testnet beta** | +1–2 months | Pyth/Chainlink FX feeds, off-chain quoter, audits started, more pairs (EURC, MXNe, BRZ, cNGN) |
| **2 · Mainnet guarded launch** | +3–4 months | Capped vault TVL, USDC↔EURC and USDC↔MXNe, aggregator integrations (LiFi, 0x, Base App) |
| **3 · `$MRD` and backstop** | +5–6 months | Token launch, backstop staking, fee sharing, governance over pairs and parameters |
| **4 · Tokenized assets** | +6–12 months | Coinbase tokenized stocks via B20, FX for remittance and payroll APIs, B2B settlement |
| **5 · Global FX layer** | 12+ months | 20+ currencies, issuer mint/redeem integrations for inventory, institutional LP tranches |

## North-star metrics

- **Effective spread vs the real market rate**, per pair, in basis points
- **Monthly FX volume** routed through Meridian on Base
- **Vault APY from real fees** (not emissions)
- **Share of Base's non-USD stablecoin volume** that runs through Meridian
