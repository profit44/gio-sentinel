import React, { useState } from 'react'
import { Text, View } from 'react-native'
import { useSeekerWallet } from '@/components/seeker-wallet-provider'
import { useRadar } from '../state/radar-context'
import { Btn } from './components'
import { C, s } from './theme'

const short = (a: string) => a.slice(0, 4) + '…' + a.slice(-4)

/**
 * Wallet flow through Mobile Wallet Adapter / Seeker Connect: connect, then sign a plain-text message (Sign In With Solana)
 * to prove the phone's owner controls the address. Sentinel never builds or signs a transaction.
 */
export function WalletCard() {
  const { account, connect, disconnect, signIn, chain, identity } = useSeekerWallet()
  const { holdings, loadWallet, clearWallet } = useRadar()
  const [msg, setMsg] = useState<string | null>(null)
  const [verified, setVerified] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const run = async (fn: () => Promise<string | void>) => {
    setBusy(true)
    setMsg(null)
    try {
      const r = await fn()
      if (r) setMsg(r)
    } catch (e) {
      setMsg('Wallet: ' + ((e as Error).message || 'request was cancelled'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <View style={s.card} testID="wallet-card">
      <View style={s.between}>
        <Text style={s.h2}>Your wallet</Text>
        <Text style={s.dim}>read-only · {chain}</Text>
      </View>
      {!account ? (
        <>
          <Text style={s.dim}>Connect through your wallet app (Mobile Wallet Adapter / Seeker Connect). Sentinel reads balances and never asks to sign a transaction.</Text>
          {/* Plain RN button: the SDK's Compose SeekerConnectButton crashed under Fabric when measured inside a FlatList header (emulator test, 8 Dec). The connect call itself is still SeekerConnect.connect() over MWA. */}
          <Btn testID="connect-wallet" title={busy ? 'Waiting for wallet…' : 'Connect wallet (MWA / Seeker Connect)'} disabled={busy} onPress={() => run(async () => { const a = await connect(); return loadWallet(a.address) })} />
        </>
      ) : (
        <>
          <Text style={s.text} testID="wallet-address">Connected: <Text style={{ fontWeight: '800' }}>{short(account.address)}</Text>{verified ? '  ✓ ownership verified' : ''}</Text>
          <View style={s.row}>
            <View style={{ flex: 1 }}>
              <Btn testID="verify-wallet" title="Verify ownership (sign message)" disabled={busy} onPress={() => run(async () => {
                const r = await signIn({ address: account.address, chainId: chain, uri: identity.uri, statement: 'GIO Sentinel read-only check. Signing this message proves you own this address. It is not a transaction and cannot move funds.' })
                setVerified(r.address)
                return 'Signed in with ' + short(r.address) + '. No transaction was created.'
              })} />
            </View>
          </View>
          <View style={s.row}>
            <View style={{ flex: 1 }}><Btn ghost title="Refresh holdings" disabled={busy} onPress={() => run(() => loadWallet(account.address))} /></View>
            <View style={{ flex: 1 }}><Btn ghost testID="disconnect-wallet" title="Disconnect" disabled={busy} onPress={() => run(async () => { await disconnect(); await clearWallet(); setVerified(null) })} /></View>
          </View>
        </>
      )}
      {holdings ? <Text style={s.dim} testID="holdings-line">Holdings of {short(holdings.owner)}: {holdings.items.length} tokens, read {new Date(holdings.at).toLocaleTimeString()}</Text> : null}
      {msg ? <Text style={[s.dim, { color: C.accent }]} testID="wallet-msg">{msg}</Text> : null}
    </View>
  )
}
