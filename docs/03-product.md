# 03 · Product

## Who it's for

| User | Job to be done | What they get |
|---|---|---|
| **Remittance sender** | "Send money home cheaply and instantly" | Near-market FX rate, cents in fees, arrives in seconds |
| **Merchant / business** | "Get paid in USDC, hold my local currency" | Automatic settlement into EURC / MXNe / BRZ / cNGN |
| **Saver / LP** | "Earn real yield on my dollars" | Vault APY from real FX spreads |
| **`$MRD` staker** | "Earn protocol fees in exchange for taking risk" | Fee share in return for backstopping vault losses |
| **Wallets, aggregators, payments apps** | "Best FX price for my users" | A single quote/swap API, routable by LiFi, 0x and Base App |

## Core flows

### 1. Send / swap (consumer)
1. Connect a Coinbase Smart Wallet (passkey login, gas sponsored by a paymaster).
2. Choose **"Send $200 → Mexico (MXNe)"** or a plain swap, e.g. USDC → EURC.
3. See the quote: **rate, spread in basis points, fee in $, and a comparison with a bank and Wise.**
4. Confirm. One signature, settled within a Flashblock (~200ms preconfirmation).
5. Receipt with a BaseScan link and a shareable "I saved $13.70" card.

### 2. Earn (LP vault)
1. Deposit USDC and receive vault shares (an ERC-4626 vault token).
2. The dashboard shows live NAV, APY from fees, volume, inventory mix, and current risk flags.
3. Withdraw any time, subject to available USDC and a short cooldown when inventory is under stress.

### 3. Stake (`$MRD` backstop)
1. Stake `$MRD` and receive a share of protocol fees.
2. Stakers absorb vault losses first, up to a cap. The UI shows the risk and history clearly.

### 4. Integrate (B2B / API)
- `quote(tokenIn, tokenOut, amount)` → price, spread, expiry
- `swap(...)` with a minimum-output guard
- Webhooks for payments apps (planned)

## Screens (UI direction: futuristic, glass, live)

1. **Landing:** a 3D globe with currency arcs flowing between countries. Live ticker: "$X swapped today · avg spread Y bps · Z saved vs banks."
2. **Swap / Send:** a Wise-style card with an animated rate line. The bank / Wise / Meridian comparison sits right under the input.
3. **Vault:** NAV chart, APY breakdown (spread income vs losses), inventory donut by currency, and a risk status pill (Markets open · Oracles fresh · Inventory healthy).
4. **Market status:** per-pair oracle freshness, market open/closed state, current dynamic spread, and the reason for any widening.
5. **Stake:** backstop size, fee share, loss history.
6. **Proof:** the live testnet transactions page (see [06](./06-testnet-transactions.md)).

## Hackathon MVP scope

**In scope**
- Base Sepolia contracts: test currency tokens, an oracle adapter, the FX pool / vault
- Swap with dynamic spread (base + market-closed + volatility + inventory skew)
- Vault deposit and withdraw with NAV from oracle prices
- Front end: landing, swap/send, vault dashboard, market status
- A demo script that produces real testnet transactions, linked in the docs

**Out of scope (later)**
- Real fiat on/off-ramps
- The `$MRD` token on mainnet (documented and mocked for the demo)
- Tokenized stocks
- Audits and mainnet

## Demo script (3 minutes)

1. **Problem (30s):** the EURC pool's 7.7× daily turnover and thin peso liquidity. "Base wants every currency and there's nowhere to swap them."
2. **Send (45s):** send $200 to Mexico. Show the bank/Wise/Meridian comparison and the BaseScan transaction.
3. **Earn (45s):** deposit into the vault and watch NAV tick up as swaps happen.
4. **Safety (30s):** flip the market to "closed" and watch the spread widen live. Try a stale-oracle swap and show the on-chain rejection.
5. **Vision (30s):** "the FX layer of Base," aggregators routing to us, `$MRD`.
