import React, { useEffect, useState } from 'react'
import { ScrollView, Switch, Text, TextInput, View } from 'react-native'
import * as Notifications from 'expo-notifications'
import * as BackgroundTask from 'expo-background-task'
import { useRadar } from '@/src/state/radar-context'
import { Btn } from '@/src/ui/components'
import { C, s } from '@/src/ui/theme'
import { loadCheckLog } from '@/src/core/radar'
import { DEFAULT_PROXY, ensureChannel, kv, CHANNEL } from '@/src/services/runtime'
import { registerRadarTask } from '@/src/services/background'

export default function SettingsScreen() {
  const { settings, updateSettings, check } = useRadar()
  const [perm, setPerm] = useState('unknown')
  const [bg, setBg] = useState('')
  const [log, setLog] = useState<Awaited<ReturnType<typeof loadCheckLog>>>([])
  const [proxy, setProxy] = useState<string | null>(null)
  useEffect(() => {
    ;(async () => {
      setPerm((await Notifications.getPermissionsAsync()).status)
      setBg(await registerRadarTask().catch((e) => 'Background task error: ' + (e as Error).message))
      setLog(await loadCheckLog(kv))
    })()
  }, [])
  if (!settings) return null
  return (
    <ScrollView style={s.screen} contentContainerStyle={s.pad}>
      <View style={s.card}>
        <Text style={s.h2}>Exit Window loss limit</Text>
        <Text style={s.dim}>How much of a position&apos;s value you accept losing to fee + price impact when selling in one swap.</Text>
        <View style={s.row}>
          {[1, 3, 5, 10].map((L) => (
            <View key={L} style={{ flex: 1 }}><Btn ghost={settings.maxLossPct !== L} title={L + '%'} testID={'loss-' + L} onPress={async () => { await updateSettings({ maxLossPct: L }); await check('settings') }} /></View>
          ))}
        </View>
      </View>
      <View style={s.card}>
        <View style={s.between}><Text style={s.h2}>Push alerts</Text><Switch value={settings.notify} onValueChange={(v) => updateSettings({ notify: v })} /></View>
        <Text style={s.dim}>Permission: {perm}. Alerts fire for Elevated and High signals, once per signal every 6 h unless it gets worse.</Text>
        <Btn testID="allow-notifications" ghost title="Allow notifications" onPress={async () => { await ensureChannel(); setPerm((await Notifications.requestPermissionsAsync()).status) }} />
        <Btn testID="test-notification" ghost title="Send a test alert" onPress={async () => { await ensureChannel(); await Notifications.scheduleNotificationAsync({ content: { title: 'GIO Sentinel test alert', body: 'Local notifications work on this phone.' }, trigger: { channelId: CHANNEL } }) }} />
      </View>
      <View style={s.card}>
        <Text style={s.h2}>Background radar</Text>
        <Text style={s.dim}>{bg}</Text>
        {__DEV__ ? <Btn ghost title="Trigger background worker (debug)" onPress={() => BackgroundTask.triggerTaskWorkerForTestingAsync()} /> : null}
        <Text style={s.dim}>Last checks on this phone:</Text>
        {log.slice(-8).reverse().map((l) => <Text key={l.at} style={s.dim} testID="check-log-row">{new Date(l.at).toLocaleString()} · {l.trigger} · {l.source} · {l.alerts} alerts</Text>)}
      </View>
      <View style={s.card}>
        <Text style={s.h2}>Data proxy</Text>
        <Text style={s.dim}>CoinGecko is called through a small proxy that holds the API key, so no key ships in this app. Default: {DEFAULT_PROXY || 'none'}.</Text>
        <TextInput style={s.input} value={proxy ?? settings.proxyUrl} onChangeText={setProxy} placeholder={DEFAULT_PROXY || 'https://…'} placeholderTextColor={C.dim} autoCapitalize="none" />
        <Btn ghost title="Save proxy URL" onPress={async () => { await updateSettings({ proxyUrl: (proxy ?? settings.proxyUrl).trim() }); await check('settings') }} />
      </View>
    </ScrollView>
  )
}
