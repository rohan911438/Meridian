# Build prompts

An ordered set of prompts that build Meridian from zero to a working demo with real Base Sepolia transactions. Each prompt is self-contained. Paste it into an AI coding agent (Claude Code, etc.) or hand it to a teammate.

## How to use

1. **Always start a session with [`00-project-context.md`](./00-project-context.md)**, then the prompt for the step you're on.
2. Run them **in order**. Each prompt lists what it depends on.
3. Don't move on until the **acceptance criteria** of the current prompt pass.
4. When a prompt changes behavior described in `/docs`, update the doc in the same step.

## Order

| # | Prompt | Area | Output |
|---|---|---|---|
| 00 | [Project context](./00-project-context.md) | All | Shared context, rules, conventions |
| 01 | [Contracts setup](./01-contracts-setup.md) | Contracts | Foundry/Hardhat project, CI, config |
| 02 | [Test tokens + oracle adapter](./02-test-tokens-and-oracle.md) | Contracts | mUSDC/mEURC/mMXN/mBRL, OracleAdapter |
| 03 | [Risk config](./03-risk-config.md) | Contracts | Per-asset parameters and market hours |
| 04 | [MeridianPool: swaps](./04-pool-swaps.md) | Contracts | Oracle-priced swaps with dynamic spread |
| 05 | [MeridianPool: vault](./05-pool-vault.md) | Contracts | ERC-4626 LP vault with multi-asset NAV |
| 06 | [Backstop + `$MRD`](./06-backstop-and-mrd.md) | Contracts | Test MRD token, staking, fee share, first-loss |
| 07 | [Contract test suite](./07-contract-tests.md) | Contracts | Unit, fuzz and scenario tests |
| 08 | [Deploy + demo transactions](./08-deploy-and-demo-txns.md) | Contracts | Base Sepolia deploy, demo script, docs/06 filled in |
| 09 | [Front-end scaffold](./09-frontend-scaffold.md) | App | Next.js + OnchainKit + Smart Wallet |
| 10 | [Landing page](./10-landing-page.md) | App | 3D globe, live stats, the pitch |
| 11 | [Swap / Send flow](./11-swap-send-flow.md) | App | Wise-style send with bank comparison |
| 12 | [Vault dashboard](./12-vault-dashboard.md) | App | Deposit/withdraw, NAV, APY, inventory |
| 13 | [Market status + Stake](./13-market-status-and-stake.md) | App | Oracle and market state, backstop staking |
| 14 | [Keeper, quoter, indexer](./14-services.md) | Services | Oracle pusher, quote API, event indexer |
| 15 | [Pitch, polish, submission](./15-pitch-and-polish.md) | All | Demo video, README, submission checklist |

## The prompt template

Every prompt follows the same shape:

- **Goal:** what this step delivers
- **Read first:** docs and files to load as context
- **Depends on:** earlier prompts
- **Tasks:** what to build
- **Acceptance criteria:** how we know it's done
- **Don't:** guardrails
