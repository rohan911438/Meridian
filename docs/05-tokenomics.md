# 05 · Tokenomics: `$MRD`

> Draft for discussion. Nothing here is final, and this is not an offer of securities. Get legal review before any launch.

## Design goal

The token needs a real job. `$MRD` is **first-loss capital for the FX vault.** Stakers take risk and earn real fees in return. No emissions-driven yield.

## Utility

| Utility | How it works |
|---|---|
| **Backstop staking** | Staked `$MRD` absorbs vault losses first, up to a cap per incident, before LPs are hit |
| **Fee share** | Stakers receive the protocol's share of swap spreads (e.g. 10–20% of spread income) |
| **Governance** | Vote on new pairs, risk parameters, fee splits and oracle sources (timelocked) |
| **Integrator perks** (optional) | Aggregators and apps that stake get better fee tiers or rebates |

## Value flow

```mermaid
flowchart LR
  T[Traders pay spread] --> P[MeridianPool]
  P -- 80–90% --> LP[LP vault NAV ↑]
  P -- 10–20% --> B[Backstop]
  B --> S[$MRD stakers]
  L[Vault loss event] --> B
  B -- first-loss cover --> P
```

## Proposed distribution (draft)

| Bucket | % | Notes |
|---|---|---|
| Community and liquidity incentives | 35% | Early LPs, traders, integrators. Vested and performance-based. |
| Ecosystem / treasury | 20% | Grants, partnerships, market making |
| Team | 18% | 1-year cliff, 3-year linear vesting |
| Investors | 15% | 1-year cliff, 2-year linear vesting |
| Backstop bootstrap | 7% | Seeds initial first-loss capital |
| Airdrop (early users, Base builders) | 5% | Testnet users, Base community |

## Launch plan (after mainnet)

1. **Hackathon:** document the token, demo the backstop flow with a testnet `$MRD`.
2. **Mainnet guarded launch:** no token. Capped vault, real fees, prove real yield first.
3. **Token generation event:** once the fee track record exists. Launch on Base, with initial liquidity paired against USDC.
4. **Turn on fee share and backstop:** stakers start earning from day one of the token generation event.

## Guardrails

- No yield funded by emissions in the vault. LP APY comes from fees only.
- Backstop slashing caps are published and enforced in code.
- Team and investor tokens can't be staked for fee share until their cliff ends.
