# Security review (GIO Sentinel)

Reviewed 8 Dec 2026 by the builder (self-review, not an external audit).

## Secrets
- **CoinGecko key**: only in the proxy's environment (`COINGECKO_API_KEY` on Vercel). Never in the app bundle, repo, logs or responses. Proxy tests assert the key is sent only as a header and never echoed (`proxy/tests/proxy.test.ts`).
- **APK scan**: the release APK was unpacked and grepped for the key value and for `CG-` prefixes; see TESTING.md for the result.
- **Signing keystore**: generated locally (RSA 2048, 10,000 days), stored outside the repo (`/workspace/GIO-LONGTAIL-V2/secrets/`, mode 600). `.gitignore` blocks `*.keystore`, `*.jks`, `.env*`. Release signing reads paths/passwords from environment variables via `mobile/plugins/with-release-signing.js`.
- `.env.example` contains placeholders only.

## Wallet
- No transaction building/signing code: `sendTransactions` removed from the wallet provider; a test asserts holdings use only `getTokenAccountsByOwner`.
- The only signature requested is a SIWS message whose text says it is not a transaction.
- No private keys, seed phrases or Seed Vault access in the app.

## Proxy
- Strict input validation: base58 regex for every mint, 1-30 mints, fixed upstream paths (no open relay, no path pass-through).
- Per-IP and global rate limits, CDN caching, upstream 4xx/5xx mapped to generic errors without upstream bodies.
- Security headers: `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`.
- Limitation: the limiter is per serverless instance (best effort), not global.

## App
- No WebView. External links open in the system browser (CoinGecko, GeckoTerminal).
- Data stored on the phone (AsyncStorage): watchlist, last responses, 24 h history, settings, public wallet address. No secrets.
- Android permissions: INTERNET, POST_NOTIFICATIONS, RECEIVE_BOOT_COMPLETED, VIBRATE (+ those added by Expo modules).

## Honesty rules
- Never says a token is "safe"; the no-alert state reads "No alert from these checks. This is not a safety rating." (unit-tested).
- Snapshot/cached data is labelled with its timestamp and never triggers notifications or enters trend history.
- Fee tiers and CLMM depth are labelled as assumptions/approximations.
