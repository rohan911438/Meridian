# 02 · Test tokens + oracle adapter

**Goal:** test currency tokens and a single oracle interface the pool can trust.

**Read first:** `prompts/00-project-context.md`, `docs/04-architecture.md` (OracleAdapter, Risk and security)
**Depends on:** 01

## Tasks
1. **`TestStable.sol`**: an ERC-20 with **6 decimals**, name/symbol set in the constructor, and `mint(to, amount)`.
   - Public faucet: anyone can mint up to `FAUCET_LIMIT` (e.g. 10,000 tokens) per address per 24h, so judges can try it.
   - Deploy four: `mUSDC`, `mEURC`, `mMXN`, `mBRL`.
2. **`IOracleAdapter`** interface:
   ```solidity
   struct PriceData { uint256 price; uint256 conf; uint64 updatedAt; bool marketOpen; }
   function getPrice(address token) external view returns (PriceData memory);
   ```
   `price` and `conf` are 1e18 USD per 1 whole token.
3. **`ManualOracleAdapter.sol`** (testnet): a `keeper` role can `setPrice(token, price, conf)` and `setMarketOpen(token, bool)`. It stores `updatedAt = block.timestamp`. Emits `PriceUpdated` and `MarketStatusChanged`.
4. **`PythOracleAdapter.sol`** (stretch): wraps Pyth on Base Sepolia, maps token → Pyth feed ID, converts the exponent to 1e18, and exposes `updateAndGet` that takes Pyth update data plus a fee.
5. USDC is hard-pegged to `1e18` in the manual adapter (configurable).

## Acceptance criteria
- Unit tests: faucet limits, only the keeper can set prices, decimal conversion is correct, events are emitted.
- The pool can read every asset through `IOracleAdapter` alone.

## Don't
- Don't put staleness or confidence *policy* in the adapter. That belongs in RiskConfig and the pool.
