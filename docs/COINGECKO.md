# How GIO Sentinel uses the CoinGecko API

CoinGecko onchain data is the input to every risk card, every alert and the Exit Window. Without it Sentinel has nothing to show.

## Endpoints

| Endpoint (Pro base `https://pro-api.coingecko.com/api/v3`) | Used for | When | Credits |
|---|---|---|---|
| `/onchain/networks/solana/tokens/multi/{up to 30 mints}?include=top_pools&include_composition=true` | price, FDV, market cap, 24 h volume, **top pool** with **token/quote balances** (composition), pool liquidity per side, m5/h1/h6/h24 price change and volume, buyers/sellers per window, pool age, DEX | every radar pass (app open, pull to refresh, background task) | **1 call for the whole radar** |
| `/onchain/networks/solana/tokens/{mint}/info` | holder count, top-10 holder share | at most every 6 h per token, max 4 calls per pass | 1 per token per 6 h |
| `/onchain/networks/solana/trending_pools` | only to pick 3 long-tail tokens for the bundled snapshot | once, at build time (`scripts/make-snapshot.mjs`) | 1 |

All are called **only by the proxy** (`proxy/lib/cg.ts`) with the key in the `x-cg-pro-api-key` header.

## Credit budget
- Proxy responses are CDN-cached: tokens 60 s (`s-maxage=60`), info 1 h. Many phones watching the same tokens share one upstream call per minute.
- Per-instance in-memory cache + per-IP (20/min) and global (600/h) limits protect the key.
- A phone with 10 tokens and a 15-minute background check uses about 96 multi calls/day + ≤ 40 info calls/day.
- Building the bundled snapshot used 9 credits (8 Dec 2026).

## Fallback order (labelled in the app)
1. **Sentinel proxy → CoinGecko Pro API** (status line: "Live data: Sentinel proxy (CoinGecko Pro API)").
2. **CoinGecko's public keyless onchain API** (`https://api.geckoterminal.com/api/v2`, same JSON:API shape, ~30 calls/min per IP) when the proxy is down or has no key ("Live data: CoinGecko public onchain API (keyless)").
3. **The last live response stored on the phone** (badge CACHED + timestamp).
4. **A bundled real CoinGecko snapshot** captured on 2026-12-08T10:20:16Z (badge SNAPSHOT + timestamp). Never presented as live, never used for notifications or as history.

## Fields → features
- `base/quote_token_balance`, `*_liquidity_usd`, `*_price_usd` → Exit Window (constant-product sell simulation, see README) and liquidity-drop detection.
- `volume_usd.h1` vs `volume_usd.h24/24` + liquidity trend → Volume/liquidity divergence (the GIO Flowmap signal).
- `price_change_percentage.m5/h1` → price-shock cards (drops weigh more than jumps).
- `transactions.h1.buyers/sellers` → sell-pressure card.
- `holders.distribution_percentage.top_10` (info) → holder-concentration cards and change between checks.
- When our token is the pool's **quote** token, CoinGecko's price change refers to the base token, so Sentinel drops it instead of showing a wrong number.

## Attribution
Every screen ends with "Market and onchain data provided by CoinGecko" linking to https://www.coingecko.com/en/api, notifications end with "Data: CoinGecko", and the proxy returns `x-data-attribution` plus an `attribution` field.

## Known data limits
- CoinGecko does not publish pool fee tiers: fees are assumptions per DEX (copied from GIO Shield), shown as such.
- Concentrated-liquidity pools (Orca, Raydium CLMM, Meteora DLMM): total balances do not encode the price, so the Exit Window anchors depth on the quote side at the current price. It is labelled an approximation.
- Holder top-10 share can include pools, exchanges and locks.
