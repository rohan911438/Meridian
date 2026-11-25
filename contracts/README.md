# Meridian contracts

Foundry project for Meridian on Base Sepolia.

## Setup
```bash
git submodule update --init --recursive
cp .env.example .env   # fill in keys (testnet only)
forge build
forge test
```

## Scripts (`npm run <name>`)
| Script | What it does |
|---|---|
| `build` | Compile with contract sizes |
| `test` | Run unit, fuzz and invariant tests |
| `coverage` | Coverage summary for `src/` |
| `deploy:sepolia` | Deploy and verify on Base Sepolia |
| `demo:sepolia` | Run the demo transactions on Base Sepolia |

Deployed addresses are written to `deployments/`.
