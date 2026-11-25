# 06 · Testnet transactions (Base Sepolia)

> Live proof that Meridian runs onchain. **Status: not yet deployed.** The table below gets filled in once contracts are deployed to Base Sepolia.

- **Network:** Base Sepolia
- **Chain ID:** 84532
- **Explorer:** https://sepolia.basescan.org
- **RPC:** https://sepolia.base.org

## Deployed contracts

| Contract | Address | BaseScan |
|---|---|---|
| MeridianPool (FX + vault) | `TBD` | — |
| OracleAdapter | `TBD` | — |
| RiskConfig | `TBD` | — |
| Backstop | `TBD` | — |
| mUSDC (test) | `TBD` | — |
| mEURC (test) | `TBD` | — |
| mMXN (test) | `TBD` | — |
| mBRL (test) | `TBD` | — |
| MRD (test) | `TBD` | — |

## Demo transactions

Each row is one step of the [demo script](./03-product.md#demo-script-3-minutes).

| # | Action | Details | Tx hash | Result |
|---|---|---|---|---|
| 1 | Deploy pool and tokens | — | `TBD` | — |
| 2 | Push oracle prices | EUR, MXN, BRL vs USD | `TBD` | — |
| 3 | LP deposit | 10,000 mUSDC → vault shares | `TBD` | — |
| 4 | Swap | 200 mUSDC → mMXN (market open) | `TBD` | rate · spread bps |
| 5 | Swap | 500 mUSDC → mEURC | `TBD` | rate · spread bps |
| 6 | Market closed | Flip MXN market to closed | `TBD` | — |
| 7 | Swap while closed | 200 mUSDC → mMXN | `TBD` | spread widens |
| 8 | Stale oracle rejection | Swap after max age | `TBD` | reverts on-chain (expected) |
| 9 | LP withdraw | Shares → mUSDC (NAV up from fees) | `TBD` | — |
| 10 | Stake `$MRD` | Backstop stake | `TBD` | — |

## How to verify

1. Open any tx hash above on [sepolia.basescan.org](https://sepolia.basescan.org).
2. Check the `Swap` event: `amountIn`, `amountOut`, `oraclePrice`, `spreadBps`.
3. Compare `spreadBps` between rows 4 and 7 to see the market-closed premium.

## Getting testnet ETH

Base Sepolia ETH is available from the faucets listed in Base's docs (for example the Coinbase Developer Platform faucet).
