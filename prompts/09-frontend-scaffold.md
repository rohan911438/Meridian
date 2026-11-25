# 09 · Front-end scaffold

**Goal:** a Next.js app wired to Base Sepolia with gasless Smart Wallet login.

**Read first:** `docs/03-product.md` (Screens), `docs/04-architecture.md` (Tech stack)
**Depends on:** 08 (deployed addresses)

## Tasks
1. Create `/app` with **Next.js (App Router) + TypeScript + Tailwind**.
2. Add **OnchainKit** + **wagmi/viem**. Configure Base Sepolia. Use **Coinbase Smart Wallet** (passkeys) as the primary connector.
3. **Paymaster:** sponsor gas through a Coinbase Developer Platform paymaster (env `NEXT_PUBLIC_PAYMASTER_URL`), so new users pay $0.
4. Load contract addresses and ABIs from `contracts/deployments/base-sepolia.json` and the build artifacts (a typed `contracts.ts`).
5. Design system: dark-first, glassmorphism cards, one accent gradient, Inter/Geist font, tokens defined as CSS variables. Respect `prefers-reduced-motion`.
6. Routes: `/` (landing), `/send`, `/vault`, `/markets`, `/stake`, `/proof` (renders docs/06 data).
7. A global header showing network status, the connect button, and a **testnet faucet** button (mints test tokens).
8. Deploy to **Vercel** and get a preview URL.

## Acceptance criteria
- Connect with a passkey, mint test tokens, and see balances, all with zero ETH in the wallet.
- Lighthouse performance ≥ 85 on `/`.
- Works at mobile width (≥ 360px).
