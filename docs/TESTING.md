# Testing (real results, 8 Dec 2026, WIB)

Nothing below is simulated. Where something was not tested it says **BELUM TERVERIFIKASI**.

## 1. Unit tests (no device)
| Suite | Command | Result |
|---|---|---|
| App engine (`mobile/src/core/core.test.ts`) + template utils | `cd mobile && npx vitest run` | **30 / 30 passed** (3 files) |
| Proxy (`proxy/tests/proxy.test.ts`) | `cd proxy && npx vitest run` | **5 / 5 passed** |
| Type check / lint | `npx tsc --noEmit`, `npx expo lint` | clean |

The engine tests use the **real** bundled CoinGecko snapshot (2026-12-08T10:20:16Z). Trend fixtures are copies of real snapshots with pool balances scaled, and they are labelled as fixtures in the test code. The tests cover:
- the Exit Window closed form against the swap simulation (loss equals L to 1e-9; 1% more size goes over L)
- CLMM price anchoring
- no liquidity-drop alert without local history
- liquidity drop, divergence, drop vs jump severity, holder concentration rise and exit-window alerts
- "never calls a token safe"
- the fallback chain proxy → public API → cache → snapshot, with labels
- notification de-duplication
- the credit count (one multi call plus at most 4 info calls per pass)
- holdings reads use only `getTokenAccountsByOwner`
- proxy key handling (header only, never echoed, 503 when no key)

## 2. APK
- Built locally on Linux with Gradle (`build-apk.sh release`, JDK 17, Android SDK 35/36, NDK auto-installed). EAS cloud was not used.
- `apksigner verify` passes. Signer is `CN=GIO Sentinel, O=profit44, C=ID`, cert SHA-256 `622187468f99ff392423d0ad3482e4f63ed2f658db7db7838c39456246b618a0`.
- `aapt`: package `com.profit44.giosentinel`, minSdk 24, native code `arm64-v8a`, `x86_64`.
- **Key scan:** the APK was unzipped and grepped for the exact `COINGECKO_API_KEY` value and for `CG-[A-Za-z0-9]{20,}`. **Not found.**
- Bugs found by running the APK, and fixed:
  1. Startup crash: R8 stripped WorkManager's Room constructor. Fixed with keep rules (commit af844f3).
  2. Crash under Fabric: the SDK's Compose `SeekerConnectButton` inside the list header. Replaced with an RN button that still calls `SeekerConnect.connect()`.
  3. The background task was registered only when Settings opened. v1.0.1 registers it at launch. The v1.0.0 APK still has this gap; see the release notes.

## 3. Emulator run (Android 12 / API 31, x86_64, no KVM: software emulation)
The box egress goes through a proxy, so the emulator's global HTTP proxy was pointed at it (`settings put global http_proxy 10.0.2.2:8791`). Without that setting, DNS fails inside the emulator, and the app correctly showed the bundled SNAPSHOT with an explanation. That fallback was itself observed.

| Flow | Observed result | Evidence |
|---|---|---|
| Cold start, no network path | SNAPSHOT badge, timestamp, reason shown | first launch log line `app-open · snapshot` |
| Live data | LIVE badge, "Live data: CoinGecko public onchain API (keyless)". The proxy answers 503 because no key is set on Vercel, so the app fell through to the public API | `docs/screenshots/01-radar.png` |
| Add token + position ($3,000 GRINDOOR) | Exit Window bar "You could sell 33% … ($1,004 of $3,000)" | `02-exit-window.png` |
| Risk cards and exit ladder | Sharp price drop, thin pool, narrow exit window cards with evidence; ladder at 1/3/5/10% | `03-token.png`, `03b-exit-ladder.png` |
| MWA connect (fakewallet v2.1.1) | Seeker Connect sheet → fakewallet "Authorize dapp" (GIO Sentinel, mainnet-beta) → Authorize → app shows the connected address; RPC read "This wallet holds no SPL tokens." | `04-mwa-authorize.png`, `05-wallet.png` |
| Sign In With Solana | fakewallet "Sign message(s)" → Authorize → "✓ ownership verified · Signed in with …. No transaction was created." | `06-mwa-sign-message.png`, `05-wallet.png` |
| Disconnect → connect again | Works; a new fakewallet account was returned (fakewallet resets its key) | demo video |
| Local notifications | 4 real alerts on channel `sentinel-alerts` (`dumpsys notification`), e.g. "Elevated: Your exit window is narrow" | `07-notifications.png` |
| Background task | `cmd jobscheduler run -f com.profit44.giosentinel 0`, then logcat: `BackgroundTaskConsumer: Executing task 'gio-sentinel-radar'`, `Task successfully finished`, `Worker result SUCCESS`, re-enqueued with a 15 min delay; the in-app log shows `background · live` | `08-settings-background-log.png` |
| Offline | wifi + data off → Check now → CACHED badge with the fetch time of the last live data | `09-offline-cache.png` |

Not tested (**BELUM TERVERIFIKASI**):
- a physical Seeker, the Seed Vault Wallet, Solflare, Phantom or Jupiter wallets
- the live path through the proxy with a real key (the Vercel env var isn't set)
- unattended WorkManager timing under Doze on a real phone

## 4. Proxy (deployed)
- `GET https://gio-sentinel-proxy.vercel.app/api/health` → 200 `{"ok":true,"keyConfigured":false,…}` (8 Dec 2026, 17:30 WIB).
- `/api/tokens?mints=SKR…` → 503 "COINGECKO_API_KEY is not configured on the proxy". This is expected until the owner sets the key.

## 5. Credits used while building
Snapshot capture: about 9 CoinGecko Pro credits. Two probe calls before that. The emulator runs used the keyless public API.

## v1.0.1 re-check (8 Dec 2026, ~19:20 WIB, emulator API 31 x86_64)
- Release build succeeded. apksigner verifies with the same signer (SHA-256 6221...18a0). aapt shows versionName 1.0.1, versionCode 2. The key scan of the unpacked APK found NOT FOUND.
- Fresh install: dumpsys jobscheduler had 0 jobs for com.profit44.giosentinel before launch. About 90 s after launching (without opening Settings), the WorkManager SystemJobService job was registered.
- The radar loaded LIVE (CoinGecko public onchain API) in v1.0.1. A "System UI isn't responding" dialog appeared; it comes from the slow no-KVM emulator, not from the app.
- sha256 of gio-sentinel-v1.0.1.apk: 2dbcd9252d992aafbfff82bdb17d04fd1bda5cf67e4d144c262ae9fd44e5ae23
- The full flow (MWA, SIWS, notifications) was tested on v1.0.0. v1.0.1 changes only background registration plus the version.

