import React, { useState } from 'react'
import { ScrollView, Text, TextInput, View } from 'react-native'
import { router } from 'expo-router'
import Clipboard from '@react-native-clipboard/clipboard'
import { useRadar } from '@/src/state/radar-context'
import { Btn } from '@/src/ui/components'
import { C, s } from '@/src/ui/theme'

export default function AddScreen() {
  const { addToken, loadWallet } = useRadar()
  const [mint, setMint] = useState('')
  const [pos, setPos] = useState('')
  const [addr, setAddr] = useState('')
  const [msg, setMsg] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  return (
    <ScrollView style={s.screen} contentContainerStyle={s.pad} keyboardShouldPersistTaps="handled">
      <View style={s.card}>
        <Text style={s.h2}>Watch a token</Text>
        <Text style={s.dim}>Paste a Solana mint address. Optional: the size of the position you are thinking about, so Sentinel can track its Exit Window.</Text>
        <TextInput testID="mint-input" style={s.input} value={mint} onChangeText={setMint} placeholder="Mint address" placeholderTextColor={C.dim} autoCapitalize="none" autoCorrect={false} />
        <Btn ghost title="Paste from clipboard" onPress={async () => setMint((await Clipboard.getString()).trim())} />
        <TextInput testID="position-input" style={s.input} value={pos} onChangeText={setPos} placeholder="Position size in USD (optional)" placeholderTextColor={C.dim} keyboardType="numeric" />
        <Btn testID="add-token" title={busy ? 'Adding…' : 'Add to radar'} disabled={busy} onPress={async () => {
          setBusy(true)
          const err = await addToken(mint, Number(pos) || undefined)
          setBusy(false)
          if (err) setMsg(err)
          else router.back()
        }} />
      </View>
      <View style={s.card}>
        <Text style={s.h2}>Watch any wallet (read-only)</Text>
        <Text style={s.dim}>Track the holdings of a public address without connecting it, e.g. a cold wallet. Nothing is signed.</Text>
        <TextInput testID="watch-address-input" style={s.input} value={addr} onChangeText={setAddr} placeholder="Wallet address" placeholderTextColor={C.dim} autoCapitalize="none" autoCorrect={false} />
        <Btn testID="watch-address" ghost title="Read holdings" disabled={busy} onPress={async () => {
          setBusy(true)
          try { setMsg(await loadWallet(addr.trim())) } catch (e) { setMsg((e as Error).message) } finally { setBusy(false) }
        }} />
      </View>
      {msg ? <Text style={[s.text, { color: C.accent }]} testID="add-msg">{msg}</Text> : null}
    </ScrollView>
  )
}
