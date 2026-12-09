# GIO Sentinel

**A native Android risk radar for the Solana tokens you hold. It tells you how much of each position you could still sell right now, and alerts you when that window narrows.**

Built for the CoinGecko *Long Tail* hackathon, **Seeker Mobile Apps** track. Native Expo / React Native app scaffolded from the official Solana Mobile template `expo-kit-minimal` (`npx solana-mobile@latest create`). This is not a WebView or PWA.

- **APK:** [GitHub release v1.0-submission](https://github.com/profit44/gio-sentinel/releases/tag/v1.0-submission). Recommended: release-signed gio-sentinel-v1.0.1.apk (arm64-v8a + x86_64; registers the background radar at launch). v1.0.0 is the build used for the full demo test.
- **Demo video (2:54):** https://github.com/profit44/gio-sentinel/releases/download/v1.0-submission/SENTINEL_DEMO.mp4
- **Live proxy:** https://gio-sentinel-proxy.vercel.app (health: https://gio-sentinel-proxy.vercel.app/api/health)
- **Package:** `com.profit44.giosentinel` · minSdk 24 · mainnet

## How to test in 60 seconds
1. On an Android phone (Android 7.0+, arm64) or emulator (x86_64), open the [release v1.0-submission](https://github.com/profit44/gio-sentinel/releases/tag/v1.0-submission) and download **gio-sentinel-v1.0.1.apk** ([direct link](https://github.com/profit44/gio-sentinel/releases/download/v1.0-submission/gio-sentinel-v1.0.1.apk)). Install it, allowing "install unknown apps" when Android asks.
2. Open **GIO Sentinel**. If you want alerts and Android did not ask for notification permission, open Settings (gear icon) and tap **Allow notifications**. The radar fills with SKR and real long-tail tokens (JUP, BONK, WIF, CLAUDIA, SANTAHAT, Blip), and a source badge shows **LIVE**.
3. Tap a token card to see its risk cards and the **Exit Window** (how much can be sold in one swap under a 3% loss) plus the exit ladder for 1 / 3 / 5 / 10%.
4. Wallet (optional, needs a Solana wallet app): tap **Connect wallet (MWA / Seeker Connect)**, approve in the wallet. Sentinel reads the mainnet balances of that address. Tap **Verify ownership (sign message)** and approve the message in the wallet. No transaction is created.
5. Tap **+ Add token** to watch any SPL mint. Open **Settings** (gear icon) for the background check log and **Send a test alert**.
6. Demo video (2:54, real emulator footage): [SENTINEL_DEMO.mp4](https://github.com/profit44/gio-sentinel/releases/download/v1.0-submission/SENTINEL_DEMO.mp4)

## The problem
Long-tail Solana tokens rarely go to zero in one candle. More often, liquidity drains out of the pool while the price chart still looks fine. By the time a holder notices, selling even a quarter of the position costs 20-50% in price impact. Price alerts don't catch this. The pool's depth relative to *your* position does.

## What it does
| | |
|---|---|
| **Exit Window** (unique) | For every token you hold or watch, how much of the position you could sell in one swap right now while losing at most 1 / 3 / 5 / 10% to pool fee + price impact. It is computed from the top pool's live balances (CoinGecko pool composition). You get an alert when the window covers less than half the position or shrinks by 25% or more between checks. |
| **Background radar** | Android WorkManager (`expo-background-task`) re-checks the whole radar about every 15 min with **one** CoinGecko call for up to 30 tokens. |
| **Local push alerts** | `expo-notifications` alerts for Elevated/High signals, at most one per signal every 6 h unless it gets worse. No account and no server push. |
| **Plain-language risk cards** | Liquidity leaving (vs the 24 h peak this phone saw), volume up while liquidity is down (GIO Flowmap's divergence signal), sharp drops/jumps, sellers vs buyers, top-10 holder share rising, thin pool. Every card shows its evidence. It never says "safe": the no-alert state reads "No alert from these checks. This is not a safety rating." |
| **Read-only wallet via MWA / Seeker Connect** | Connect, then **Verify ownership** by signing a Sign-In-With-Solana *message*. Balances come from Solana mainnet RPC (SPL + Token-2022). The app contains no transaction-signing code. You can also watch any public address without connecting. |
| **Offline cache** | Last live response and 24 h history are stored on the phone. If the network is down you see the cached data with its timestamp. If there is no cache yet, a bundled **real** CoinGecko snapshot is shown, labelled SNAPSHOT with its capture time. |
| **Seeker** | SKR is on the default radar. The MWA identity uses https, as the Seeker wallet requires. |

## How CoinGecko API is used
CoinGecko onchain data drives every card, alert and Exit Window. Details are in [docs/COINGECKO.md](docs/COINGECKO.md).
- `/onchain/networks/solana/tokens/multi/{≤30 mints}?include=top_pools&include_composition=true` returns price, FDV, volume, the top pool's **token/quote balances**, per-side liquidity, m5–h24 price change and volume, buyers/sellers, pool age and DEX. One call covers the whole radar.
- `/onchain/networks/solana/tokens/{mint}/info` returns the holder count and top-10 share, refreshed every 6 h at most.
- Live calls go **first through the proxy** in `proxy/` (Vercel functions holding `COINGECKO_API_KEY`), with CDN caching of 60 s / 1 h and rate limits. **No key ships in the APK**: the release APK was scanned (see [docs/TESTING.md](docs/TESTING.md)).
- If the proxy is unavailable, the app falls back to CoinGecko's keyless public onchain API (GeckoTerminal), then to the phone cache, then to the bundled snapshot. The app shows which source answered.
- Attribution ("Market and onchain data provided by CoinGecko") appears on every screen and in every notification.

## How Solana Mobile is used
Details are in [docs/SOLANA.md](docs/SOLANA.md) and [docs/SEEKER-COMPAT.md](docs/SEEKER-COMPAT.md).
- **Seeker Connect / Mobile Wallet Adapter** (`@solana-mobile/seeker-connect-react-native`, from the official template) handles **connect**, **sign in (SIWS message)** and **disconnect** on `solana:mainnet`. The template's `sendTransactions` was removed.
- Holdings come from `getTokenAccountsByOwner` (SPL Token + Token-2022) on mainnet and feed the Exit Window for *your* position.
- Native Android features: WorkManager background task, notification channel, AsyncStorage offline cache.

## Exit Window math
For a constant-product pool with token reserve *T*, quote reserve *Q* and fee *f*, selling *q* tokens returns *q(1−f)Q / (T + q(1−f))* against a mid value of *qQ/T*. Setting the loss to *L* and solving gives the closed form

> **q\* = T · (1/(1−L) − 1/(1−f))**  (zero when the fee alone exceeds *L*)

which is unit-tested against the swap simulation. For concentrated-liquidity pools (Orca, Raydium CLMM, Meteora DLMM), the total balances don't encode the price. In that case Sentinel anchors depth on the quote side at CoinGecko's current price and labels the result an approximation. Pool fees are per-DEX assumptions, because CoinGecko doesn't publish fee tiers (the table comes from GIO Shield). The model ignores other sellers moving first.

## Screenshots
Emulator screenshots (Android 12, x86_64, fakewallet). All of them are in [docs/screenshots](docs/screenshots).

| Radar | Risk cards | Wallet connected |
|---|---|---|
| <img src="docs/screenshots/02-exit-window.png" width="240"> | <img src="docs/screenshots/03-token.png" width="240"> | <img src="docs/screenshots/05-wallet.png" width="240"> |

## Setup
```bash
# 1. App (Node 20+, JDK 17, Android SDK; NDK is installed by Gradle)
cd mobile && npm install
npm test                      # unit tests (no device needed)
npx expo run:android          # dev build on a device/emulator (Expo Go cannot load MWA native modules)
# Release APK, signed with your own keystore (see .env.example):
export SENTINEL_KEYSTORE=... SENTINEL_KEYSTORE_PASSWORD=... SENTINEL_KEY_ALIAS=... SENTINEL_KEY_PASSWORD=...
../build-apk.sh release       # → mobile/android/app/build/outputs/apk/release/app-release.apk

# 2. Proxy (Vercel)
cd proxy && npm install && npm test
# deploy proxy/ as a Vercel project and set COINGECKO_API_KEY (and COINGECKO_API_PLAN=pro|demo)
# then point the app at it: mobile/app.json → expo.extra.proxyUrl, or Settings → Data proxy in the app

# 3. Wallet for testing
gh release download v2.1.1 -R solana-mobile/mobile-wallet-adapter -p fakewallet-v1-debug.apk
adb install -r fakewallet-v1-debug.apk
```

## Repository layout
```
mobile/            Expo app (official solana-mobile expo-kit-minimal template, demo screens removed)
  app/             screens: radar, token risk cards, add, settings
  src/core/        pure TypeScript engine: normalize, exit-window, signals, radar pass, API clients (+ tests)
  src/services/    background task, notifications, runtime wiring
  src/snapshot/    real CoinGecko snapshot (2026-12-08T10:20:16Z) for offline/proxy-down mode
  plugins/         Expo config plugin for release signing from env vars
proxy/             Vercel functions: /api/tokens, /api/info, /api/health (+ tests)
scripts/           make-snapshot.mjs, make-icon.py
docs/              COINGECKO, SOLANA, SECURITY, TESTING, SEEKER-COMPAT, screenshots
```

## Built during the hackathon
Everything in this repo was written from 8 Dec 2026, starting from the official template (first commit). The risk thresholds, the fee table and the constant-product sell model were reused from the same author's GIO Shield and GIO Flowmap, which are separate products in other tracks. Sentinel is a separate mobile product with its own repo, APK and video.

## Limits (honest)
- Trend signals (liquidity drop, divergence, exit-window shrink) need at least one earlier check stored on the phone. They are never back-filled.
- Android decides when background work runs. Doze and battery savers can delay it.
- It has not been tested on a physical Seeker or with Seed Vault Wallet prompts. It has been tested on an emulator with fakewallet.
- Not financial advice. Passing these checks never means a token is safe.

License: MIT
