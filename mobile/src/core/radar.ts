import type { DataSource, ExitWindow, HolderSnap, Signal, TokenSnap } from './types'
import { normalizeHolders, normalizeMulti } from './normalize'
import { computeSignals, summarize } from './signals'
import { exitWindow } from './exit-window'
import type { Level } from './types'

/** Minimal key-value storage (AsyncStorage-compatible) so the engine runs in tests, in the app and in the background task. */
export interface KV {
  getItem(key: string): Promise<string | null>
  setItem(key: string, value: string): Promise<void>
}
export interface WatchItem {
  mint: string
  /** Optional hypothetical position in USD for watch-only tokens (used by Exit Window). */
  positionUsd?: number
  addedAt: string
}
export interface Holding {
  mint: string
  amount: number
}
export interface Settings {
  maxLossPct: number
  notify: boolean
  proxyUrl: string
}
export interface TokenReport {
  mint: string
  snap: TokenSnap
  holders: HolderSnap | null
  exit: ExitWindow | null
  signals: Signal[]
  level: Level
  headline: string
  held: number | null
  historyPoints: number
}
export interface RadarResult {
  ranAt: string
  source: DataSource
  dataAsOf: string | null
  status: string
  reports: TokenReport[]
  notify: Signal[]
  missing: string[]
  creditsUsed: number
}
export interface DataApi {
  /** Raw /onchain/networks/solana/tokens/multi/{mints}?include=top_pools&include_composition=true */
  tokens(mints: string[]): Promise<{ fetchedAt: string; raw: any }>
  /** Raw /onchain/networks/solana/tokens/{mint}/info */
  info(mint: string): Promise<{ fetchedAt: string; raw: any }>
}
export interface Snapshot {
  fetchedAt: string
  tokens: any
  info: Record<string, any>
}

const K = {
  watch: 'sentinel:watchlist',
  holdings: 'sentinel:holdings',
  history: 'sentinel:history',
  holders: 'sentinel:holders',
  lastTokens: 'sentinel:last-tokens',
  notified: 'sentinel:notified',
  exits: 'sentinel:exits',
  settings: 'sentinel:settings',
  lastRun: 'sentinel:last-run',
  log: 'sentinel:check-log',
}
export const STORAGE_KEYS = K
export const DEFAULT_SETTINGS: Settings = { maxLossPct: 3, notify: true, proxyUrl: '' }
const HOLDER_TTL_MS = 6 * 3600_000
const MAX_HOLDER_CALLS = 4
const HISTORY_KEEP_MS = 26 * 3600_000
const NOTIFY_COOLDOWN_MS = 6 * 3600_000

async function getJson<T>(kv: KV, key: string, fallback: T): Promise<T> {
  try {
    const v = await kv.getItem(key)
    return v ? (JSON.parse(v) as T) : fallback
  } catch {
    return fallback
  }
}
const setJson = (kv: KV, key: string, v: unknown) => kv.setItem(key, JSON.stringify(v))

export const loadWatchlist = (kv: KV) => getJson<WatchItem[]>(kv, K.watch, [])
export const saveWatchlist = (kv: KV, w: WatchItem[]) => setJson(kv, K.watch, w)
export const loadHoldings = (kv: KV) => getJson<{ owner: string; at: string; items: Holding[] } | null>(kv, K.holdings, null)
export const saveHoldings = (kv: KV, h: { owner: string; at: string; items: Holding[] } | null) => setJson(kv, K.holdings, h)
export const loadSettings = async (kv: KV) => ({ ...DEFAULT_SETTINGS, ...(await getJson<Partial<Settings>>(kv, K.settings, {})) })
export const saveSettings = (kv: KV, s: Settings) => setJson(kv, K.settings, s)
export const loadLastRun = (kv: KV) => getJson<RadarResult | null>(kv, K.lastRun, null)
export const loadCheckLog = (kv: KV) => getJson<{ at: string; source: DataSource; alerts: number; trigger: string }[]>(kv, K.log, [])

/**
 * One radar pass. Order of data sources: live (proxy → CoinGecko) → the last live response cached on this phone → the bundled
 * real snapshot. The source and its timestamp travel with every report so the UI can say exactly how old the data is.
 */
export async function runCheck(opts: { kv: KV; api: DataApi | null; snapshot: Snapshot | null; now?: Date; trigger?: string }): Promise<RadarResult> {
  const { kv, api, snapshot } = opts
  const nowIso = (opts.now ?? new Date()).toISOString()
  const settings = await loadSettings(kv)
  const watch = await loadWatchlist(kv)
  const holdings = await loadHoldings(kv)
  const held = new Map<string, number>()
  for (const h of holdings?.items ?? []) held.set(h.mint, (held.get(h.mint) ?? 0) + h.amount)
  const mints = [...new Set([...watch.map((w) => w.mint), ...held.keys()])].slice(0, 30)
  let credits = 0
  let source: DataSource = 'live'
  let status = ''
  let snaps: TokenSnap[] = []
  let dataAsOf: string | null = null

  if (!mints.length) {
    return { ranAt: nowIso, source: 'live', dataAsOf: null, status: 'Add a token or connect a wallet to start the radar.', reports: [], notify: [], missing: [], creditsUsed: 0 }
  }
  try {
    if (!api) throw new Error('No proxy configured')
    const r = await api.tokens(mints)
    credits++
    snaps = normalizeMulti(r.raw, r.fetchedAt, 'live')
    dataAsOf = r.fetchedAt
    await setJson(kv, K.lastTokens, r)
    status = 'Live CoinGecko data via the Sentinel proxy.'
  } catch (e) {
    const cached = await getJson<{ fetchedAt: string; raw: any } | null>(kv, K.lastTokens, null)
    const cachedSnaps = cached ? normalizeMulti(cached.raw, cached.fetchedAt, 'cache') : []
    const have = new Set(cachedSnaps.map((x) => x.mint))
    if (cached && mints.some((m) => have.has(m))) {
      snaps = cachedSnaps
      source = 'cache'
      dataAsOf = cached.fetchedAt
      status = `Offline or proxy unavailable (${(e as Error).message}). Showing the last live data saved on this phone.`
    } else if (snapshot) {
      snaps = normalizeMulti(snapshot.tokens, snapshot.fetchedAt, 'snapshot')
      source = 'snapshot'
      dataAsOf = snapshot.fetchedAt
      status = `Proxy unavailable (${(e as Error).message}). Showing the bundled real CoinGecko snapshot.`
    } else {
      status = `No data: ${(e as Error).message}`
    }
  }
  snaps = snaps.filter((s) => mints.includes(s.mint))
  const found = new Set(snaps.map((s) => s.mint))
  const missing = mints.filter((m) => !found.has(m))

  // Holder info: refreshed at most every 6 h per token, at most 4 calls per pass (credit budget).
  const holders = await getJson<Record<string, { prev: HolderSnap | null; cur: HolderSnap | null; fetchedAt: string }>>(kv, K.holders, {})
  if (source === 'live' && api) {
    const stale = snaps.filter((s) => !holders[s.mint] || Date.parse(nowIso) - Date.parse(holders[s.mint].fetchedAt) > HOLDER_TTL_MS).slice(0, MAX_HOLDER_CALLS)
    for (const s of stale) {
      try {
        const r = await api.info(s.mint)
        credits++
        const h = normalizeHolders(s.mint, r.raw, r.fetchedAt)
        holders[s.mint] = { prev: holders[s.mint]?.cur ?? null, cur: h, fetchedAt: r.fetchedAt }
      } catch {
        /* keep previous */
      }
    }
  } else if (source === 'snapshot' && snapshot) {
    for (const s of snaps) if (!holders[s.mint] && snapshot.info[s.mint]) holders[s.mint] = { prev: null, cur: normalizeHolders(s.mint, snapshot.info[s.mint], snapshot.fetchedAt), fetchedAt: snapshot.fetchedAt }
  }
  await setJson(kv, K.holders, holders)

  const history = await getJson<Record<string, TokenSnap[]>>(kv, K.history, {})
  const exits = await getJson<Record<string, ExitWindow>>(kv, K.exits, {})
  const reports: TokenReport[] = []
  for (const snap of snaps) {
    const past = history[snap.mint] ?? []
    const w = watch.find((x) => x.mint === snap.mint)
    const heldAmt = held.get(snap.mint) ?? null
    const price = snap.pool?.tokenPriceUsd ?? snap.priceUsd
    const positionTokens = heldAmt ?? (w?.positionUsd && price ? w.positionUsd / price : null)
    const ex = exitWindow(snap.pool, positionTokens, settings.maxLossPct)
    const signals = computeSignals(snap, past, { prev: holders[snap.mint]?.prev ?? null, cur: holders[snap.mint]?.cur ?? null }, { cur: ex, prev: exits[snap.mint] ?? null })
    const sum = summarize(signals)
    reports.push({ mint: snap.mint, snap, holders: holders[snap.mint]?.cur ?? null, exit: ex, signals, level: sum.level, headline: sum.headline, held: heldAmt, historyPoints: past.length })
    // Only distinct observations go into history (cached or snapshot data replayed offline is not a new observation).
    if (!past.some((p) => p.observedAt === snap.observedAt)) {
      history[snap.mint] = [...past, snap].filter((p) => Date.parse(nowIso) - Date.parse(p.observedAt) <= HISTORY_KEEP_MS).slice(-120)
    }
    if (ex && source !== 'snapshot') exits[snap.mint] = ex
  }
  await setJson(kv, K.history, history)
  await setJson(kv, K.exits, exits)

  // Notifications: elevated/high only, live data only, one per signal key per 6 h unless it got worse.
  const notified = await getJson<Record<string, { at: string; level: Level }>>(kv, K.notified, {})
  const rankL: Record<Level, number> = { info: 0, watch: 1, elevated: 2, high: 3 }
  const notify: Signal[] = []
  if (source === 'live') {
    for (const r of reports)
      for (const s of r.signals) {
        if (rankL[s.level] < 2) continue
        const prev = notified[s.key]
        if (prev && Date.parse(nowIso) - Date.parse(prev.at) < NOTIFY_COOLDOWN_MS && rankL[prev.level] >= rankL[s.level]) continue
        notify.push(s)
        notified[s.key] = { at: nowIso, level: s.level }
      }
    await setJson(kv, K.notified, notified)
  }
  const order: Record<Level, number> = { high: 0, elevated: 1, watch: 2, info: 3 }
  reports.sort((a, b) => order[a.level] - order[b.level] || (b.exit?.positionUsd ?? 0) - (a.exit?.positionUsd ?? 0))
  const result: RadarResult = { ranAt: nowIso, source, dataAsOf, status, reports, notify, missing, creditsUsed: credits }
  await setJson(kv, K.lastRun, result)
  const log = await loadCheckLog(kv)
  await setJson(kv, K.log, [...log, { at: nowIso, source, alerts: notify.length, trigger: opts.trigger ?? 'manual' }].slice(-50))
  return result
}
