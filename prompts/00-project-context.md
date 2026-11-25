# 00 · Project context (paste first, every session)

You are helping build **Meridian**, a hackathon project on **Base** (Coinbase's L2).

## What Meridian is
The user-owned FX desk of Base:
- **Oracle-priced FX swaps** between currency stablecoins (USDC ↔ EURC · MXNe · BRZ · cNGN), priced at the oracle mid ± a dynamic spread.
- **An LP vault (ERC-4626, HLP-style).** Users deposit USDC, the vault is the market maker, and the spread raises NAV.
- **On-chain quote checks.** Every fill is bounded by oracle price, confidence and freshness.
- **Honest spreads.** Spreads widen when markets are closed, oracles are stale, confidence is low or inventory is skewed.
- **`$MRD` backstop.** Stakers take first loss and earn a share of protocol fees.

## Source of truth
Read these before writing code:
- `docs/02-final-idea.md`: problem and solution
- `docs/03-product.md`: users, flows, MVP scope, demo script
- `docs/04-architecture.md`: contracts, pricing formula, vault math, security
- `docs/05-tokenomics.md`: `$MRD`
- `docs/06-testnet-transactions.md`: where deployed addresses and tx hashes go

## Environment
- Chain: **Base Sepolia** (chain ID `84532`), RPC `https://sepolia.base.org`, explorer `https://sepolia.basescan.org`
- OS: Windows (PowerShell and Git Bash). Node 24, pnpm available. Python is **not** installed.
- Repo: `https://github.com/rohan911438/Meridian`, layout `/docs`, `/prompts`, `/contracts`, `/app`, `/services`

## Conventions
- Solidity `^0.8.24`, OpenZeppelin 5, NatSpec on public functions, custom errors, events for every state change.
- Token amounts use the token's decimals (test stablecoins use **6**). Prices are **1e18 USD per 1 whole token**.
- Spreads are in **basis points** (1 bp = 0.01%).
- Secrets live only in `.env` (gitignored). Never commit private keys.
- TypeScript strict on the front end and services.
- Small commits with clear messages.

## Rules
- Keep to the MVP scope in `docs/03-product.md`. Ask before adding scope.
- If code changes a behavior described in `/docs`, update the doc too.
- Testnet only. Mock tokens are clearly labeled as test assets.
- Don't impersonate real issuers. Test tokens are named `mUSDC`, `mEURC`, `mMXN`, `mBRL`, `MRD-test`.
