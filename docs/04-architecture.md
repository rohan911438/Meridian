# 04 · Architecture

> Skeleton design for the hackathon build. Contract names and parameters are proposals and will be finalized during implementation.

## System overview

```mermaid
flowchart LR
  subgraph Users
    U[Sender / Trader]
    LP[LP depositor]
    ST[$MRD staker]
    AGG[Aggregators & wallets<br/>LiFi · 0x · Base App]
  end

  subgraph Frontend
    APP[Next.js app<br/>OnchainKit · Smart Wallet · Paymaster]
  end

  subgraph Offchain
    Q[Quoter service<br/>spread engine]
    K[Keeper<br/>pushes oracle updates]
    IDX[Indexer<br/>volume · NAV · APY]
  end

  subgraph Base["Base (Sepolia → Mainnet)"]
    POOL[MeridianPool<br/>FX swaps + ERC-4626 vault]
    ORC[OracleAdapter<br/>Pyth / Chainlink]
    RISK[RiskConfig<br/>caps · spreads · market hours]
    BS[Backstop<br/>$MRD staking]
    TOK[(USDC · EURC · MXNe · BRZ · cNGN)]
  end

  U --> APP --> POOL
  AGG --> POOL
  LP --> APP
  ST --> BS
  APP --> Q
  Q -. signed quote (optional) .-> APP
  K --> ORC
  POOL --> ORC
  POOL --> RISK
  POOL <--> TOK
  POOL -- protocol fee --> BS
  BS -- covers losses --> POOL
  POOL --> IDX --> APP
```

## Components

### On-chain (Solidity, Base)

| Contract | Responsibility |
|---|---|
| **MeridianPool** | Holds multi-currency inventory. Runs swaps at oracle mid ± dynamic spread. It is also an **ERC-4626 vault** over USDC: LPs deposit USDC and receive shares, and NAV = Σ(balance × oracle price). |
| **OracleAdapter** | One interface over Pyth (pull) and Chainlink (push). Returns `price`, `confidence`, `updatedAt` and `marketOpen`. Rejects stale or low-confidence data. |
| **RiskConfig** | Per-asset parameters: base spread, max spread, target weight, max exposure, staleness limits, market-hours schedule. Governed by a timelocked multisig, later by `$MRD` governance. |
| **Backstop** | `$MRD` staking. Receives the protocol's share of fees and is slashed first to cover vault losses, up to a cap. |
| **Test tokens** (testnet only) | Mintable mUSDC / mEURC / mMXN / mBRL with 6 decimals, for the demo |

### Off-chain

| Service | Responsibility |
|---|---|
| **Quoter** | `GET /api/quote?in=USDC&out=MXN&amount=200` reads `MeridianPool.quote()` and returns the amount out, rate, mid, fee, full spread breakdown and the swap call to execute. On-chain reverts are mapped to named errors. Signed firm quotes are a mainnet stretch goal. |
| **Keeper** | `services/keeper`: pushes `setPrices` on a 480 s heartbeat or a >10 bps move, and flips `setMarketOpen` at Fri 22:00 / Sun 22:00 UTC. It runs as a loop or as a 5-minute GitHub Actions cron, and its key holds only the keeper role. |
| **Indexer** | `GET /api/stats` computes volume, fees, average spread, a per-pair breakdown and recent swaps from `Swap`/`Deposit`/`Withdraw` logs, cached for 30 s. The app also reads events directly for charts. At testnet volume this replaces a separate Ponder service; Ponder takes over at mainnet scale. |
| **Front end** | Next.js App Router with wagmi/viem, Coinbase Smart Wallet (passkeys), EIP-5792 batched approve+swap, and paymaster sponsorship when configured |

## Pricing engine

For a swap `tokenIn → tokenOut` with amount `a`:

```
usdIn   = a × P_in / 10^dec_in                 # oracle mid, 1e18 precision
spread  = clamp( base_in + base_out
               + closedPremium   (if either market is closed)
               + confPremium     (∝ oracle confidence / price)
               + stalePremium    (∝ age of price, up to the hard limit)
               + skewPremium     (if tokenOut inventory < target weight)
               , 0, maxSpread )
usdOut  = usdIn × (1 − spread)
out     = usdOut × 10^dec_out / P_out
require(out ≥ minOut)                         # user slippage guard
require(age ≤ maxAge && conf/price ≤ maxConf) # hard rejection
```

- **Fee split:** of the spread income, `protocolShare` (e.g. 10–20%) goes to the Backstop. The rest stays in the pool, which raises NAV for LPs.
- **Inventory skew:** the premium grows as tokenOut drops below its target share of NAV. This pushes flow back toward balance.
- **Market closed:** FX feeds go quiet on weekends. The spread widens and size caps shrink instead of quoting a frozen price.

## Vault accounting (ERC-4626)

- `asset()` = USDC
- `totalAssets()` = Σ balance_i × P_i / P_USDC, converted to USDC units
- Deposits are in USDC. Withdrawals are in USDC, limited by the USDC balance. A cooldown applies when the USDC share is below a floor.
- Inflation-attack protection: virtual shares/assets (OpenZeppelin `_decimalsOffset`)

## Risk and security

| Threat | Control |
|---|---|
| Stale or manipulated oracle | Hard max-age and confidence limits. Pyth + Chainlink cross-check on mainnet. |
| Trader picks off the pool before the price updates | Keeper updates land top-of-block (priority ordering + Flashblocks). Spread grows with confidence and age. |
| Quote fraud (the 0x report) | Every fill is bounded by the oracle on-chain. No off-chain quote can settle outside the bounds. |
| Inventory drain on one currency | Per-asset exposure caps and skew pricing |
| Vault bank run | USDC-floor cooldown, Backstop first-loss coverage |
| Admin key risk | Timelocked multisig, parameter bounds enforced in code |
| Reentrancy / token quirks | ReentrancyGuard, SafeERC20, allowlisted tokens only |

## Tech stack

- **Contracts:** Solidity 0.8.24, OpenZeppelin 5.1, Foundry
- **Chain:** Base Sepolia (chain ID 84532) → Base mainnet (8453)
- **Oracles:** Pyth (FX feeds), Chainlink (where available)
- **Front end:** Next.js 15 (App Router), wagmi/viem, Tailwind, framer-motion, Three.js / react-three-fiber (globe)
- **Wallet:** Coinbase Smart Wallet + paymaster (gasless)
- **Infra:** Vercel (front end + API routes), GitHub Actions (CI + keeper cron). A wide-range logs RPC is needed because sepolia.base.org caps `eth_getLogs` at 200 blocks.

## Repo layout

```
/docs        ← these documents
/contracts   ← Solidity + tests + deploy scripts
/app         ← Next.js front end + /api/quote, /api/stats
/services    ← keeper
```
