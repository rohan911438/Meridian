# 01 · Contracts setup

**Goal:** a clean smart-contract workspace in `/contracts`, ready for Base Sepolia.

**Read first:** `prompts/00-project-context.md`, `docs/04-architecture.md`
**Depends on:** nothing

## Tasks
1. Create a **Foundry** project in `/contracts`. If Foundry can't be installed on Windows, use **Hardhat 2.28+ with hardhat-toolbox** instead and say which one you picked.
2. Add OpenZeppelin Contracts v5.
3. Configure networks:
   - `baseSepolia`: RPC from `BASE_SEPOLIA_RPC_URL` (default `https://sepolia.base.org`), chain ID `84532`
   - BaseScan verification via `BASESCAN_API_KEY`
4. Add `.env.example` with `PRIVATE_KEY=`, `BASE_SEPOLIA_RPC_URL=`, `BASESCAN_API_KEY=`, and add `.env` to the root `.gitignore`.
5. Folder layout: `src/`, `test/`, `script/`, `deployments/` (JSON output of addresses).
6. Add scripts: `build`, `test`, `coverage`, `deploy:sepolia`, `demo:sepolia`.
7. Add a GitHub Actions workflow that runs build and tests on every push and PR.

## Acceptance criteria
- `build` and `test` pass on an empty sample contract.
- `.env` is gitignored, and `.env.example` is committed.
- CI is green on GitHub.

## Don't
- Don't commit keys, `node_modules`, `out/`, `cache/` or `artifacts/`.
