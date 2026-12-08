import AsyncStorage from '@react-native-async-storage/async-storage'
import Constants from 'expo-constants'
import * as Notifications from 'expo-notifications'
import { Platform } from 'react-native'
import snapshotJson from '../snapshot/snapshot.json'
import { chainApis, proxyApi, publicApi } from '../core/api'
import { loadSettings, runCheck, type KV, type RadarResult, type Snapshot } from '../core/radar'
import { LEVEL_LABEL } from '../core/signals'

export const kv: KV = AsyncStorage
export const snapshot = snapshotJson as unknown as Snapshot & { mints: string[] }
export const DEFAULT_PROXY: string = (Constants.expoConfig?.extra as { proxyUrl?: string } | undefined)?.proxyUrl ?? ''
export const MAINNET_RPC = 'https://api.mainnet-beta.solana.com'
export const CHANNEL = 'sentinel-alerts'

export async function ensureChannel() {
  if (Platform.OS === 'android') {
    // eslint-disable-next-line import/namespace -- AndroidImportance is re-exported by expo-notifications (tsc resolves it)
    await Notifications.setNotificationChannelAsync(CHANNEL, { name: 'Risk alerts', importance: Notifications.AndroidImportance.HIGH, vibrationPattern: [0, 200, 120, 200] })
  }
}

/** One radar pass + local notifications for new elevated/high signals. Used by the UI and by the background task. */
export async function radarPass(trigger: string): Promise<RadarResult> {
  const settings = await loadSettings(kv)
  const url = settings.proxyUrl || DEFAULT_PROXY
  // Proxy (Pro key, server side) first, then CoinGecko's keyless public onchain API; cache and bundled snapshot after that.
  const api = chainApis(url ? [proxyApi(url), publicApi()] : [publicApi()])
  const result = await runCheck({ kv, api, snapshot, trigger })
  if (settings.notify && result.notify.length) {
    await ensureChannel()
    const perm = await Notifications.getPermissionsAsync()
    if (perm.granted) {
      for (const s of result.notify.slice(0, 4)) {
        const mint = s.key.split(':')[1]
        await Notifications.scheduleNotificationAsync({
          content: { title: `${LEVEL_LABEL[s.level]}: ${s.title}`, body: s.plain + ' Data: CoinGecko.', data: { mint } },
          trigger: Platform.OS === 'android' ? { channelId: CHANNEL } : null,
        })
      }
    }
  }
  return result
}
