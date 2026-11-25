# Meridian keeper

Keeps the on-chain oracle honest without anyone watching it.

Each tick, the keeper:

1. **Sets market hours.** FX trades 24/5, so feeds are flagged closed from Friday 22:00 UTC to Sunday 22:00 UTC. While closed, the pool widens spreads and caps trade size.
2. **Refreshes prices.** It pushes a fresh price in one `setPrices` batch when a feed is older than the heartbeat (480 s, under the 600 s knee where the age premium starts), or when the reference rate moved more than 10 bps. While markets are closed it refreshes every 6 h, inside `maxAgeClosed`.

The reference rates are ECB rates from Frankfurter, with open.er-api as a fallback. These are testnet sources. In production the adapter reads Pyth directly.

## Run

```bash
npm install
npm run dry     # one tick, logs what it would send
npm run tick    # one tick, sends transactions
npm start       # loop every 120 s
npm test        # market-hours unit tests
```

The keeper reads `KEEPER_PRIVATE_KEY` from the environment, falling back to `contracts/.env`. That key holds only `KEEPER_ROLE` and is never the owner key.

## Hosted

`.github/workflows/keeper.yml` runs a tick every 5 minutes once the repo secret `KEEPER_PRIVATE_KEY` is set. GitHub's scheduler can lag by several minutes. That is safe: a late tick only adds a small age premium, and the pool halts the feed at 1 h.

Every tick logs one JSON line per event (`feed`, `market_flip`, `prices_pushed`), so the logs double as an audit trail.
