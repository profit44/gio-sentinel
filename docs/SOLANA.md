# How GIO Sentinel uses Solana and Solana Mobile

## Mobile Wallet Adapter / Seeker Connect (wallet flow)
- Library: `@solana-mobile/seeker-connect-react-native` (Seeker Connect, built on MWA) as wired by the official `expo-kit-minimal` template, plus `@wallet-ui/react-native-kit` for the cluster definition.
- Chain: `solana:mainnet`. Identity: name "GIO Sentinel", uri `https://github.com/profit44/gio-sentinel`.
- **Connect** (`SeekerConnect.connect()`) → the wallet app returns the account → Sentinel reads its token balances.
- **Verify ownership** (`SeekerConnect.signIn()` = Sign In With Solana) → the wallet signs a plain-text statement: "GIO Sentinel read-only check. Signing this message proves you own this address. It is not a transaction and cannot move funds."
- **Disconnect** clears the authorization and the stored holdings.
- The template's `sendTransactions` was **removed** from `components/seeker-wallet-provider.tsx`; Sentinel has no code path that builds, signs or sends a transaction.

## Onchain reads (no wallet needed)
- `getTokenAccountsByOwner` (jsonParsed) for the SPL Token program and Token-2022 on `https://api.mainnet-beta.solana.com`, aggregated by mint (`src/core/api.ts → fetchHoldings`). These balances drive the Exit Window ("you could sell X% of YOUR position").
- "Watch any wallet": paste a public address to track it read-only without connecting.

## Seeker specifics
- SKR (`SKRbvo6Gf7GondiT3BbTfuRDPqLWei4j2Qy2NPGZhW3`) is on the default radar.
- Seed Vault is reached only through the wallet app via MWA; Sentinel holds no keys.
- Not implemented: Seeker Genesis Token check, .skr domain resolution.

## Background + notifications (why it only makes sense on a phone)
- `expo-background-task` (Android WorkManager) runs the radar about every 15 minutes when Android allows it; `expo-notifications` posts a local notification for new Elevated/High signals on the "Risk alerts" channel. No server push and no account.
