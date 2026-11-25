# Build progress

| # | Prompt | Status | Notes |
|---|---|---|---|
| 00 | Project context | ✅ | Loaded each session |
| 01 | Contracts setup | ✅ | Foundry 1.5.1, OZ 5.1.0, forge-std 1.9.4 (submodules), CI workflow, Base Sepolia RPC + Etherscan V2 config |
| 02 | Test tokens + oracle | ✅ | TestStable (6dp, rate-limited faucet), IOracleAdapter, ManualOracleAdapter (keeper role, batch push, market hours, pegs). Pyth adapter deferred (stretch). 18 tests |
| 03 | Risk config | ✅ | Per-asset params with hard bounds, guardian pause, Ownable2Step, defaults in script/RiskDefaults.sol. 11 tests |
| 04 | Pool swaps | ✅ | Oracle mid ± 5-part spread (base, closed, confidence, stale, skew), clamp, size/exposure/inventory checks, protocol fee split, SpreadBreakdown for UI. 20 tests incl. hand-calc + fuzz |
| 05 | Pool vault | ✅ | Fresh-NAV gating, USDC-floor instant liquidity, request/claim/cancel withdrawal queue, pause blocks deposits not withdrawals, inflation-attack test. 13 tests |
| 06 | Backstop + MRD | ✅ | Share-based staking (pro-rata slashing, no loops), multi-token fee accumulators, cooldown unstake (still slashable), capped coverLoss. MRD-test = TestStable(18dp). Fuzz found + fixed 1-wei rounding underflow. 11 tests |
| 07 | Contract tests | ✅ | 77 tests: unit, fuzz, 3 invariants (8,192 calls each), demo scenario printing a table. Coverage 95.3% lines (Pool 90.7, Risk 95.3, Backstop 100, Oracle 100, Token 100) |
| 08 | Deploy + demo txns | ✅ | 29/29 deploy txs, 9 contracts Sourcify exact-match, 12-step demo on-chain (incl. on-chain rejection), docs/06 auto-generated. BaseScan (Etherscan V2) verification pending API key |
| 09 | Front-end scaffold | ✅ | Next.js 15 + Tailwind tokens, wagmi/viem, Coinbase Smart Wallet (passkeys) + injected, EIP-5792 batched calls with optional paymaster + sequential fallback, typed bindings generated from Foundry, faucet, live block chip. Chose wagmi directly over OnchainKit UI for full design control |
| 10 | Landing page | ✅ | r3f globe with currency corridors, live on-chain quote card, indexer stats + FX tape, sourced problem cards, how it works, interactive spread anatomy, bank vs fintech vs Meridian, proof list, final CTA. Reduced-motion fallback |
| 11 | Swap / Send | ✅ | Send + swap modes, live quote with per-component spread tooltip, market pills + closed-market notice, slippage, recipient validation, approve+swap in one confirm, success screen + PNG share card |
| 12 | Vault dashboard | ✅ | Deposit / withdraw / auto-queue past instant liquidity (previewWithdraw), NAV, share price, fees earned (indexer), inventory donut vs target, oracle risk panel |
| 13 | Markets + Stake | ✅ | Markets: per-asset oracle table with live spread + reasons, spread chart + recent swaps from events, keeper-only demo controls. Stake: stake/cooldown/withdraw/claim, max slash, loss history. Plus /proof page |
| 14 | Services | ✅ | Keeper (heartbeat 480 s / 10 bps deviation, market hours, 6 tests, GH Actions cron, live ticks on Sepolia). /api/stats event indexer, /api/quote public quoter. Stale-price circuit breaker proven on-chain (StalePrice revert → keeper refresh → fill) |
| 15 | Pitch + polish | ✅ | Judge-ready README (screenshots, 2-min try path, proof table, mermaid architecture), track mapping in docs/02, 10-slide deck content + demo shot list (docs/08) and a Slides deck, MIT license, QA pass (console, overflow, links, loading states, branded 404). Open items for the user: Vercel deploy, paymaster URL, demo video recording, hackathon track confirmation |

## Decisions log
- **Foundry over Hardhat:** native fuzz and invariant testing (prompt 07), fast builds. Windows binaries installed to `~/.foundry/bin`.
- **Secrets:** keys live in `contracts/.env` (gitignored). The front end gets its own `app/.env.local`.
