# Seeker / Solana Mobile compatibility (verified 8 Dec 2026, WIB)

Everything below was read from the official pages on 8 Dec 2026 (Asia/Jakarta). Items not confirmed are marked **BELUM TERVERIFIKASI**.

## 1. Hackathon track

- Listing: **Long Tail: Seeker Mobile Apps with Coingecko Data**
- URL: https://superteam.fun/earn/listing/long-tail-seeker-mobile-apps-with-coingecko-data/
  (fetched through `GET https://superteam.fun/api/listings/details/long-tail-seeker-mobile-apps-with-coingecko-data`, listing id `acbcc366-12a7-4ace-a10f-5414e8b41e9d`, status OPEN)
- Deadline: `2026-12-15T23:59:59Z` = **16 Dec 2026 06:59:59 WIB**. Results 22 Dec.
- Prizes (total value per place): 1st $6,048, 2nd $4,548, 3rd $3,298, 4th $1,274, 5th $1,274. USDC only for 1st-3rd ($3,000 / $2,000 / $1,250); 8 Seeker devices and CoinGecko Analyst plans across the five places.

### Submission form fields (from the listing API)
1. Public GitHub repository
2. Link to your installable APK (a GitHub release works)
3. Demo video, up to 3 minutes (YouTube, Loom or X), viewable by anyone with the link, **showing the wallet flow**
4. Project name and one-line pitch
5. What role does Coingecko API play in your project?
6. How does your app use Solana (Mobile Wallet Adapter or Seeker Connect)?
7. Team members' X handles
8. (optional) Feedback on building with Coingecko API

### Rules that shape this build
- **Start from an official template** (`npx solana-mobile@latest create`, templates.solanamobile.com). → Sentinel was scaffolded with `npx solana-mobile@latest create mobile --template expo-kit-minimal` (first commit `cc6cb32`), then the demo screens were removed and replaced.
- **Native Android app** (Expo, React Native or Kotlin). Wrapped web apps, PWAs, Bubblewrap and the Solana Mobile webshell are **not accepted**. → Sentinel is Expo/React Native with native modules (Seeker Connect / MWA Kotlin module, WorkManager background task, Android notifications). No WebView.
- **Working wallet flow: the app must connect and sign through MWA or Seeker Connect.** → Sentinel connects with Seeker Connect (built on MWA) and signs a **Sign In With Solana message** to verify ownership. It never builds or signs a transaction (owner requirement). Signing a message satisfies "connect and sign" as written; BELUM TERVERIFIKASI whether judges expect a transaction specifically.
- **CoinGecko at the core and attributed wherever shown** (attribution guide). → Attribution footer on every screen, notification bodies end with "Data: CoinGecko", proxy sends an `x-data-attribution` header.
- **Keep the API key out of the APK**; call CoinGecko through a proxy you control; never commit a key. → `proxy/` (Vercel functions) holds the key; the APK only knows the proxy URL. Keyless fallback is CoinGecko's public onchain API.
- **Deployed: works against devnet or mainnet.** → mainnet (read-only RPC + MWA chain `solana:mainnet`).
- Judges **install the APK and run the connect-and-sign flow themselves**; demo must show the wallet flow on a Seeker, Android device or emulator **with the Fake Wallet**.
- README must include setup steps, `.env.example`, "How Coingecko API is used", "How Solana Mobile is used", 2-4 screenshots/GIFs.
- One project, one track: a mobile app enters this track **or** Consumer Apps, not both. Sentinel is a separate product from GIO Shield (Consumer).
- Bonus: SKR, Seeker Genesis Token, dApp-Store readiness. → SKR (`SKRbvo6Gf7GondiT3BbTfuRDPqLWei4j2Qy2NPGZhW3`, from docs.solanamobile.com/solana-mobile-stack/skr) is on the default radar. Genesis Token check: not implemented.

## 2. Is a dApp Store submission required for the hackathon?
**No.** The listing asks for "an installable APK, linked from the README (a GitHub release works)". dApp-Store readiness is only a bonus. Sentinel is published as a signed release APK on a GitHub release.

## 3. Solana dApp Store requirements (docs.solanamobile.com, 8 Dec 2026)
From *Submit a New App* and *Build and Sign an APK*:
- Signed **release** APK, **debug builds are rejected**, must support **arm64-v8a**, max 2 GB. → Sentinel's release APK is signed with its own RSA-2048 key and contains `arm64-v8a` (+ `x86_64` for emulators).
- Each app needs its own signing key; if also on Google Play, use a **separate** key for the dApp Store. → dedicated keystore, kept outside the repo.
- Listing assets: 512×512 icon (no transparency), 1200×600 banner, 4-8 screenshots. → not produced yet (BELUM).
- Public website, terms of service and privacy policy on public HTTPS pages. → not produced yet (BELUM).
- Publisher Portal (publish.solanamobile.com): account, KYC/KYB, a publisher wallet with a small amount of SOL; saving the dApp mints an App NFT. → **needs the owner** (KYC, wallet, SOL). Not done; not required for the hackathon.
- Package name must match the APK's application id and cannot change later. → `com.profit44.giosentinel`.
- Publisher Policy: https://solanamobile.com/publisher-policy-web (linked from the docs; full text not reviewed — BELUM TERVERIFIKASI).

## 4. Mobile Wallet Adapter, Seeker Connect, Seed Vault
- **MWA** is the protocol that lets an app ask an installed wallet app to authorize, sign messages and sign transactions (docs: get-started/mobile-wallet-adapter). Android only; uses Kotlin native modules, so **Expo Go cannot be used** — a custom dev/release build is required (Sentinel builds its own APK).
- **Seeker Connect** (`@solana-mobile/seeker-connect-react-native`, included by the template) is "a dapp SDK for connecting directly to a certified device's own wallet, built on Mobile Wallet Adapter". It requires RN ≥ 0.81, compileSdk 36, AGP ≥ 8.9.1, Kotlin ≥ 2.0 (package README). On non-Seeker devices it goes through MWA to any installed wallet (tested with fakewallet, see TESTING.md).
- MWA identity URI must be an absolute **https** URI (Seeker wallet ends the session for custom schemes, per the Seeker Connect README). → `https://github.com/profit44/gio-sentinel`.
- **Seed Vault** is a system service on Seeker that keeps keys in the secure environment and requires biometric/PIN for each signature. The Seed Vault SDK is for **wallet** developers; dApps use MWA and reach Seed Vault indirectly through the Seed Vault Wallet. Sentinel therefore needs no Seed Vault code. On a real Seeker, the SIWS prompt would be approved through the Seed Vault Wallet — **BELUM TERVERIFIKASI** (no Seeker device available).
- Development wallet: Solana Mobile's mock wallet / **fakewallet** (`fakewallet-v1-debug.apk` from solana-mobile/mobile-wallet-adapter release v2.1.1), as the listing suggests.

## 5. What was actually verified on this build
See TESTING.md for real results (unit tests, APK signature, emulator run). Not verified: behaviour on a physical Seeker, Seed Vault Wallet prompts, SKR-specific UI on a Seeker, Seeker Genesis Token.
