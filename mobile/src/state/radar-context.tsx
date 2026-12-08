import React, { createContext, PropsWithChildren, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { fetchHoldings } from '../core/api'
import { isSolanaAddress } from '../core/num'
import {
  loadHoldings, loadLastRun, loadSettings, loadWatchlist, saveHoldings, saveSettings, saveWatchlist,
  type Holding, type RadarResult, type Settings, type WatchItem,
} from '../core/radar'
import { kv, MAINNET_RPC, radarPass, snapshot } from '../services/runtime'
import { registerRadarTask } from '../services/background'

interface Ctx {
  result: RadarResult | null
  running: boolean
  error: string | null
  watchlist: WatchItem[]
  holdings: { owner: string; at: string; items: Holding[] } | null
  settings: Settings | null
  check: (trigger?: string) => Promise<void>
  addToken: (mint: string, positionUsd?: number) => Promise<string | null>
  removeToken: (mint: string) => Promise<void>
  loadWallet: (owner: string) => Promise<string>
  clearWallet: () => Promise<void>
  updateSettings: (s: Partial<Settings>) => Promise<void>
}
const RadarCtx = createContext<Ctx>({} as Ctx)
export const useRadar = () => useContext(RadarCtx)

export function RadarProvider({ children }: PropsWithChildren) {
  const [result, setResult] = useState<RadarResult | null>(null)
  const [running, setRunning] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [watchlist, setWatch] = useState<WatchItem[]>([])
  const [holdings, setHold] = useState<Ctx['holdings']>(null)
  const [settings, setSet] = useState<Settings | null>(null)

  const check = useCallback(async (trigger = 'manual') => {
    setRunning(true)
    setError(null)
    try {
      setResult(await radarPass(trigger))
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setRunning(false)
    }
  }, [])

  useEffect(() => {
    ;(async () => {
      let w = await loadWatchlist(kv)
      if (!w.length && !(await kv.getItem('sentinel:seeded'))) {
        // First launch: seed the watchlist with SKR (Seeker) and the tokens in the bundled snapshot.
        w = snapshot.mints.map((mint) => ({ mint, addedAt: new Date().toISOString() }))
        await saveWatchlist(kv, w)
        await kv.setItem('sentinel:seeded', '1')
      }
      setWatch(w)
      setHold(await loadHoldings(kv))
      setSet(await loadSettings(kv))
      const last = await loadLastRun(kv)
      if (last) setResult(last)
      await check('app-open')
      // Register the periodic background radar on first launch (v1.0.0 only registered it when Settings was opened).
      registerRadarTask().catch(() => undefined)
    })()
  }, [check])

  const value = useMemo<Ctx>(() => ({
    result, running, error, watchlist, holdings, settings, check,
    async addToken(mint, positionUsd) {
      const m = mint.trim()
      if (!isSolanaAddress(m)) return 'That is not a Solana mint address.'
      if (watchlist.some((x) => x.mint === m)) return 'Already on your radar.'
      if (watchlist.length >= 30) return 'The radar holds up to 30 tokens.'
      const next = [...watchlist, { mint: m, positionUsd: positionUsd && positionUsd > 0 ? positionUsd : undefined, addedAt: new Date().toISOString() }]
      await saveWatchlist(kv, next)
      setWatch(next)
      await check('add-token')
      return null
    },
    async removeToken(mint) {
      const next = watchlist.filter((x) => x.mint !== mint)
      await saveWatchlist(kv, next)
      setWatch(next)
      await check('remove-token')
    },
    async loadWallet(owner) {
      const items = await fetchHoldings(owner, MAINNET_RPC)
      const h = { owner, at: new Date().toISOString(), items: items.slice(0, 25) }
      await saveHoldings(kv, h)
      setHold(h)
      await check('wallet')
      return items.length ? `Read ${items.length} token balances (read-only).` : 'This wallet holds no SPL tokens.'
    },
    async clearWallet() {
      await saveHoldings(kv, null)
      setHold(null)
      await check('wallet-cleared')
    },
    async updateSettings(p) {
      const next = { ...(settings ?? (await loadSettings(kv))), ...p }
      await saveSettings(kv, next)
      setSet(next)
    },
  }), [result, running, error, watchlist, holdings, settings, check])

  return <RadarCtx.Provider value={value}>{children}</RadarCtx.Provider>
}
