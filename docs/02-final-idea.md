# 02 · Final idea

## The question we asked

> What core problem have Solana and Ethereum solved that is still holding Base back, and that real people would use a product to fix?

## How we got here (ideas we rejected)

We listed Base's gaps compared with Solana and Ethereum, checked each one against what is already live on Base, and dropped anything crowded or unfixable.

| Candidate | Why we rejected it |
|---|---|
| AI fund manager on tokenized stocks | A nice-to-have, not a fix for anything broken |
| 24/7 pricing for tokenized stocks on weekends | Many platforms already do 24h trading |
| MEV and spam recapture (about 20% of Base gas goes to failed arbitrage bots) | Already covered on Base: CoW and UniswapX for users, Angstrom for LPs. Users never feel it. |
| Private payments | Base has its own privacy team, and Privacy Pools v2 and Railgun are live on Base |
| Perps and order books | Hyperliquid already serves every chain |
| A Base network token | Only Coinbase can decide that |

## The problem we chose

**Base has no deep, fair place to swap between currencies, and currency stablecoins are the asset class Base is betting on.**

### Evidence

- **Base's own stated priority.** Jesse Pollak says equities and **non-dollar stablecoins** will lead the "tokenization supercycle." He also says Base's "liquidity and trading economy is still maturing" and that Base has to compete on "the deepest liquidity, the best execution."
- **Demand far beyond liquidity.** The main EURC/USDC pool on Aerodrome did **$8.33M of volume in 24h on $1.08M of TVL** (snapshot from April 2026). That is about 7.7× its liquidity in one day.
- **Thin local-currency markets.** MXNe on Base is "still thin for serious scale." The leading onchain FX venue (Curve FXSwap: BRZ, IDRX, tGBP, KRWQ…) launched on **Polygon, not Base**.
- **Builders need it.** Teams in Base's own accelerator cohort depend on FX: Conta (PIX in Brazil), LEDiG (FX hedging in Africa), Grow (local-currency investing), Saturday (stablecoin point-of-sale).
- **The asset class is growing fast.** Non-USD stablecoin supply has reached about **$2B, up roughly 43% in 2026**.

### What Solana and Hyperliquid solved

| Chain | What they solved | Status on Base |
|---|---|---|
| Solana | **Prop AMMs:** oracle-priced market makers that update prices cheaply and quote tighter than centralized exchanges | They exist (Tessera, ElfomoFi), but they are **private, mostly ETH/USDC**, and 0x reported **quote fraud** by some Base operators in March 2026 |
| Hyperliquid | **HLP:** a vault where ordinary users act as the exchange's market maker | **No equivalent for FX on Base** |
| Ethereum | Deep, composable money markets and stable AMMs (Curve) | Curve's FX markets are on Polygon. Base has no strong FX venue. |

## The solution: Meridian

**A user-owned FX desk for Base.**

1. **Oracle-priced swaps.** USDC ↔ EURC / MXNe / BRZ / cNGN (later tokenized stocks), priced at the oracle mid ± a dynamic spread.
2. **The Meridian vault.** Anyone deposits USDC and receives vault shares. The vault is the market maker and keeps the spread. This is real yield, like HLP on Hyperliquid.
3. **On-chain quote checks.** Every fill is checked on-chain against oracle price, confidence and freshness bounds. This targets the quote-fraud problem directly.
4. **Honest spreads.** Spreads widen automatically when markets are closed, oracles are stale, volatility is high or inventory is skewed.
5. **A Wise-style consumer app.** "Send $200 to Mexico: bank $14, Wise $4, Meridian $0.30."
6. **`$MRD` backstop.** Stakers cover vault losses first and earn a share of fees.

## Why we can win

- **Timing:** Base is publicly asking for FX and tokenized-asset liquidity, and non-USD stablecoins are growing quickly.
- **A proven model on a new market:** prop AMMs work on Solana and HLP works on Hyperliquid. We combine them for a market nobody owns on Base yet.
- **Distribution:** every wallet, aggregator and payments app on Base needs FX routing. We become infrastructure they plug into.
- **A token with a real job:** `$MRD` covers real losses and earns real fees.

## Honest risks

| Risk | Mitigation |
|---|---|
| **Stabull** already runs a passive oracle-based FX AMM on Base | Volume there is small. We differentiate on active quoting, a user-owned vault and quote checks. |
| Oracle quality for emerging-market currencies (official vs street rate, e.g. NGN) | Launch with EUR, MXN and BRL, which have strong feeds. Add others only with reliable data. |
| FX markets close on weekends | Wider spreads and lower size limits while closed. Never quote a frozen price as if it were live. |
| Inventory imbalance (everyone buys MXNe) | Inventory-skew pricing, per-asset caps, rebalancing through issuer mint/redeem |
| Regulation (FX, money transmission) | Non-custodial protocol. The consumer front end handles compliance per region. |

## Why Meridian fits the tracks

The hackathon's exact tracks still need confirming before submission. Meridian maps onto each of Base's stated priorities:

| Track / priority | Why Meridian fits | Evidence in the build |
|---|---|---|
| **Stablecoin payments** | It turns "send dollars" into "send pesos, euros or reais", which is the last mile Base's payment story is missing. | Wise-style `/send` flow, $200 → MXN for about 40¢ on-chain, share card |
| **DeFi** | An oracle-priced market maker with a user-owned ERC-4626 vault. That is a new primitive on Base: Solana-style prop-AMM pricing plus Hyperliquid-style HLP ownership. | `MeridianPool`, five-part spread, withdrawal queue, 77 tests, invariants |
| **RWA / tokenization** | FX stablecoins are the most-used real-world asset. The same oracle-priced engine extends to tokenized stocks and T-bills during market hours. | Market-hours logic and closed-market premium, already built for off-hours assets |
| **Consumer** | Passkey sign-in with no seed phrase, a one-tap faucet, batched approve+swap, and plain-language errors instead of hex. | Coinbase Smart Wallet, EIP-5792 batching, `ERROR_COPY` |
| **Infrastructure / builders** | Any wallet or payroll app can route FX through one contract or one HTTP call. | `GET /api/quote`, verified contracts, keeper as a reusable service |
| **Safety** | The contract refuses to fill rather than guess, and this is proven with real reverted transactions. | `ConfidenceTooWide` and `StalePrice` reverts on Base Sepolia (docs/06) |
