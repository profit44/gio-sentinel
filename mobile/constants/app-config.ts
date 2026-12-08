import { DappIdentity } from '@solana-mobile/seeker-connect-react-native'
import { createSolanaMainnet, SolanaCluster } from '@wallet-ui/react-native-kit'

export class AppConfig {
  // Mobile Wallet Adapter requires an absolute https identity URI.
  static identity: DappIdentity = { name: 'GIO Sentinel', uri: 'https://github.com/profit44/gio-sentinel', icon: 'favicon.ico' }
  // Sentinel reads real mainnet balances; it never sends transactions.
  static cluster: SolanaCluster = createSolanaMainnet({ url: 'https://api.mainnet-beta.solana.com' })
}
