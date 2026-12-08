import { describe, expect, it } from 'vitest'
import snapshot from '../snapshot/snapshot.json'
import { normalizeMulti, normalizeHolders } from './normalize'
import { exitWindow, maxSellableTokens, sellLossPct, cpOut, virtualTokenReserve } from './exit-window'
import { computeSignals, summarize, T } from './signals'
import { runCheck, saveWatchlist, saveHoldings, KV, DataApi, loadLastRun } from './radar'
import { fetchHoldings, proxyApi, publicApi, chainApis } from './api'
import type { TokenSnap } from './types'

const snaps = normalizeMulti(snapshot.tokens, snapshot.fetchedAt, 'snapshot')
const SKR = 'SKRbvo6Gf7GondiT3BbTfuRDPqLWei4j2Qy2NPGZhW3'
const memKV = (): KV & { m: Map<string, string> } => {
  const m = new Map<string, string>()
  return { m, getItem: async (k) => m.get(k) ?? null, setItem: async (k, v) => void m.set(k, v) }
}
/** Test fixture helper: a copy of a REAL snapshot with the pool's balances scaled, to simulate a later observation. */
function scaled(s: TokenSnap, factor: number, minutesLater: number, patch: Partial<TokenSnap['pool']> = {}): TokenSnap {
  const p = s.pool!
  return {
    ...s,
    observedAt: new Date(Date.parse(s.observedAt) + minutesLater * 60_000).toISOString(),
    pool: { ...p, tokenReserve: p.tokenReserve! * factor, quoteReserve: p.quoteReserve! * factor, quoteSideUsd: p.quoteSideUsd! * factor, reserveUsd: p.reserveUsd! * factor, ...patch },
  }
}

describe('normalize (real CoinGecko snapshot ' + snapshot.fetchedAt + ')', () => {
  it('parses every token in the multi response with its top pool and composition', () => {
    expect(snaps.length).toBe(snapshot.mints.length)
    for (const s of snaps) {
      expect(s.pool).not.toBeNull()
      expect(s.pool!.tokenReserve).toBeGreaterThan(0)
      expect(s.pool!.quoteReserve).toBeGreaterThan(0)
      expect(s.pool!.quotePriceUsd).toBeGreaterThan(0)
    }
  })
  it('orients reserves to our token and anchors the exit model on the current price', () => {
    for (const s of snaps) {
      // Orientation: the token price stored on the pool must be OUR token's CoinGecko price (within 5%).
      expect(Math.abs(s.pool!.tokenPriceUsd! / s.priceUsd! - 1)).toBeLessThan(0.05)
      // The exit model's mid (quote reserve / virtual token reserve) equals that price, also for CLMM pools whose balances do not.
      const T = virtualTokenReserve(s.pool!)!
      const mid = (s.pool!.quoteReserve! / T) * s.pool!.quotePriceUsd!
      expect(Math.abs(mid / s.pool!.tokenPriceUsd! - 1)).toBeLessThan(0.021)
    }
  })
  it('reads holder count and top-10 share from token info', () => {
    const info = (snapshot.info as Record<string, unknown>)[SKR]
    const h = normalizeHolders(SKR, info, snapshot.fetchedAt)
    expect(h).not.toBeNull()
    expect(h!.count === null || h!.count > 0).toBe(true)
  })
})

describe('Exit Window math', () => {
  it('closed form matches the swap simulation exactly at the boundary', () => {
    for (const [Tr, Q, fee, L] of [[1e6, 5e3, 30, 3], [2.8e7, 2.3e5, 25, 1], [1e9, 10, 100, 10]] as const) {
      const q = maxSellableTokens(Tr, L, fee)
      expect(sellLossPct(q, Tr, Q, fee)!).toBeCloseTo(L, 9)
      expect(sellLossPct(q * 1.01, Tr, Q, fee)!).toBeGreaterThan(L)
    }
  })
  it('returns 0 when the pool fee alone exceeds the loss tolerance', () => {
    expect(maxSellableTokens(1e6, 0.2, 30)).toBe(0)
  })
  it('cpOut never returns more than the reserve', () => {
    expect(cpOut(1e9, 10, 5, 30)).toBeLessThan(5)
    expect(cpOut(-1, 10, 5, 30)).toBe(0)
  })
  it('computes a window for a real pool and caps position share at 100%', () => {
    const skr = snaps.find((s) => s.mint === SKR)!
    const small = exitWindow(skr.pool, 10, 3)!
    expect(small.positionPct).toBe(100)
    expect(small.sellableUsd).toBeGreaterThan(0)
    const huge = exitWindow(skr.pool, skr.pool!.tokenReserve! * 0.5, 3)!
    expect(huge.positionPct!).toBeLessThan(100)
    expect(huge.fullExitLossPct!).toBeGreaterThan(3)
  })
})

describe('signals', () => {
  const base = snaps.find((s) => s.mint === SKR)!
  it('needs local history before it reports a liquidity drop (no invented baseline)', () => {
    const sig = computeSignals(base, [])
    expect(sig.find((s) => s.kind === 'liquidity-drop')).toBeUndefined()
  })
  it('flags a liquidity drop against the 24 h peak seen on this phone', () => {
    const later = scaled(base, 0.6, 60)
    const sig = computeSignals(later, [base])
    const d = sig.find((s) => s.kind === 'liquidity-drop')!
    expect(d.level).toBe('high')
    expect(d.plain).toMatch(/-40%/)
  })
  it('flags volume/liquidity divergence (Flowmap signal)', () => {
    const p = base.pool!
    const later = scaled(base, 0.88, 30, { volumeUsd: { ...p.volumeUsd, h1: 3 * ((p.volumeUsd.h24 ?? 24) / 24), h24: p.volumeUsd.h24 ?? 24 } })
    const sig = computeSignals(later, [base])
    expect(sig.some((s) => s.kind === 'divergence')).toBe(true)
  })
  it('treats a sharp drop as more serious than a sharp jump', () => {
    const p = base.pool!
    const down = computeSignals({ ...base, pool: { ...p, priceChangePct: { ...p.priceChangePct, m5: -12, h1: -35 } } }, [])
    const up = computeSignals({ ...base, pool: { ...p, priceChangePct: { ...p.priceChangePct, m5: 12, h1: 35 } } }, [])
    expect(down.find((s) => s.kind === 'price-shock')!.level).toBe('high')
    expect(up.find((s) => s.kind === 'price-shock')!.level).toBe('watch')
  })
  it('flags a rise in top-10 holder share between holder checks', () => {
    const sig = computeSignals(base, [], { prev: { mint: SKR, count: 1, top10Pct: 40, observedAt: '' }, cur: { mint: SKR, count: 1, top10Pct: 40 + T.holderTop10RisePp + 1, observedAt: '' } })
    expect(sig.some((s) => s.kind === 'holder-concentration' && s.level === 'elevated')).toBe(true)
  })
  it('alerts when the exit window covers less than half the position', () => {
    const ew = exitWindow(base.pool, base.pool!.tokenReserve! * 0.3, 3)
    const sig = computeSignals(base, [], undefined, { cur: ew, prev: null })
    expect(sig.some((s) => s.kind === 'exit-window')).toBe(true)
  })
  it('never calls a token safe', () => {
    for (const s of snaps) {
      const text = JSON.stringify([computeSignals(s, []), summarize(computeSignals(s, []))])
      expect(text.toLowerCase()).not.toMatch(/\bsafe\b(?! ?ty rating)/)
    }
    expect(summarize([]).headline).toContain('not a safety rating')
  })
})

describe('radar pass', () => {
  const liveApi = (raw: unknown, fetchedAt: string): DataApi & { calls: number } => {
    const api = { calls: 0, tokens: async () => { api.calls++; return { fetchedAt, raw } }, info: async (m: string) => { api.calls++; return { fetchedAt, raw: (snapshot.info as Record<string, unknown>)[m] } } }
    return api
  }
  it('falls back to the bundled real snapshot and labels it', async () => {
    const kv = memKV()
    await saveWatchlist(kv, [{ mint: SKR, addedAt: '' }])
    const r = await runCheck({ kv, api: proxyApi('http://127.0.0.1:9', (async () => { throw new Error('ECONNREFUSED') }) as unknown as typeof fetch), snapshot: snapshot as never })
    expect(r.source).toBe('snapshot')
    expect(r.dataAsOf).toBe(snapshot.fetchedAt)
    expect(r.status).toMatch(/bundled real CoinGecko snapshot/)
    expect(r.notify).toHaveLength(0)
  })
  it('uses the phone cache when offline after one live pass', async () => {
    const kv = memKV()
    await saveWatchlist(kv, [{ mint: SKR, addedAt: '' }])
    await runCheck({ kv, api: liveApi(snapshot.tokens, '2026-12-08T10:00:00.000Z'), snapshot: null })
    const r = await runCheck({ kv, api: null, snapshot: snapshot as never })
    expect(r.source).toBe('cache')
    expect(r.dataAsOf).toBe('2026-12-08T10:00:00.000Z')
  })
  it('notifies once for a new elevated signal and de-duplicates the next pass', async () => {
    const kv = memKV()
    await saveWatchlist(kv, snapshot.mints.map((m) => ({ mint: m, addedAt: '' })))
    await saveHoldings(kv, { owner: 'x', at: '', items: [] })
    const t0 = '2026-12-08T10:00:00.000Z'
    const a = liveApi(snapshot.tokens, t0)
    await runCheck({ kv, api: a, snapshot: null, now: new Date(t0) })
    expect(a.calls).toBe(1 + 4) // 1 multi call for all tokens + at most 4 holder-info calls
    // second observation: every pool balance x0.5 (fixture derived from the real snapshot)
    const halved = JSON.parse(JSON.stringify(snapshot.tokens))
    for (const inc of halved.included) for (const k of ['base_token_balance', 'quote_token_balance', 'base_token_liquidity_usd', 'quote_token_liquidity_usd', 'reserve_in_usd']) inc.attributes[k] = String(Number(inc.attributes[k]) * 0.5)
    const t1 = '2026-12-08T10:30:00.000Z'
    const r1 = await runCheck({ kv, api: liveApi(halved, t1), snapshot: null, now: new Date(t1) })
    expect(r1.notify.filter((s) => s.kind === 'liquidity-drop').length).toBe(snapshot.mints.length)
    const t2 = '2026-12-08T10:45:00.000Z'
    const r2 = await runCheck({ kv, api: liveApi(halved, t2), snapshot: null, now: new Date(t2) })
    expect(r2.notify.filter((s) => s.kind === 'liquidity-drop')).toHaveLength(0)
    expect((await loadLastRun(kv))!.ranAt).toBe(t2)
  })
  it('uses held amounts from the wallet for the exit window', async () => {
    const kv = memKV()
    await saveHoldings(kv, { owner: 'x', at: '', items: [{ mint: SKR, amount: 1_000_000 }] })
    const r = await runCheck({ kv, api: liveApi(snapshot.tokens, snapshot.fetchedAt), snapshot: null })
    const rep = r.reports.find((x) => x.mint === SKR)!
    expect(rep.held).toBe(1_000_000)
    expect(rep.exit!.positionUsd).toBeGreaterThan(0)
  })
})

describe('read-only wallet holdings', () => {
  it('aggregates SPL + Token-2022 balances by mint and only calls read methods', async () => {
    const methods: string[] = []
    const f = (async (_u: string, init: RequestInit) => {
      const body = JSON.parse(String(init.body))
      methods.push(body.method)
      const prog = body.params[1].programId
      const acc = (mint: string, ui: string) => ({ account: { data: { parsed: { info: { mint, tokenAmount: { uiAmountString: ui } } } } } })
      const value = prog.startsWith('Tokenkeg') ? [acc(SKR, '10'), acc(SKR, '5'), acc('JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN', '0')] : [acc('2V1VcRwbu9qpdfApnZ8iMwX8dTjZJK8eRy55jR5Upump', '7')]
      return new Response(JSON.stringify({ jsonrpc: '2.0', id: 1, result: { value } }))
    }) as unknown as typeof fetch
    const h = await fetchHoldings('31CLguGYV2U2fccVYdhEp92M1RZy73VqrJr26qwkMtFr', 'https://rpc.invalid', f)
    expect(h).toEqual([{ mint: SKR, amount: 15 }, { mint: '2V1VcRwbu9qpdfApnZ8iMwX8dTjZJK8eRy55jR5Upump', amount: 7 }])
    expect(new Set(methods)).toEqual(new Set(['getTokenAccountsByOwner']))
  })
  it('rejects a malformed owner address', async () => {
    await expect(fetchHoldings('not-an-address', 'https://rpc.invalid')).rejects.toThrow()
  })
})

describe('data source chain', () => {
  it('falls through from a failing proxy to the public onchain API and reports which one answered', async () => {
    const urls: string[] = []
    const f = (async (u: string) => {
      urls.push(u)
      if (u.startsWith('https://proxy.invalid')) return new Response('down', { status: 503 })
      return new Response(JSON.stringify(snapshot.tokens), { status: 200 })
    }) as unknown as typeof fetch
    const api = chainApis([proxyApi('https://proxy.invalid', f), publicApi(f)])
    const r = await api.tokens([SKR])
    expect(r.via).toMatch(/public onchain API/)
    expect(urls[1]).toBe('https://api.geckoterminal.com/api/v2/networks/solana/tokens/multi/' + SKR + '?include=top_pools&include_composition=true')
  })
  it('joins errors when every source fails', async () => {
    const f = (async () => new Response('x', { status: 500 })) as unknown as typeof fetch
    await expect(chainApis([proxyApi('https://a.invalid', f), publicApi(f)]).tokens([SKR])).rejects.toThrow(/proxy HTTP 500; public API HTTP 500/)
  })
})
