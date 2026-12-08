import type { DataApi } from './radar'
import { isSolanaAddress } from './num'

/**
 * Client for the GIO Sentinel proxy (proxy/ in this repo, deployed to Vercel). The CoinGecko key lives ONLY on the proxy;
 * the APK contains no key. Every response carries the time CoinGecko data was fetched.
 */
export function proxyApi(baseUrl: string, fetchImpl: typeof fetch = fetch, timeoutMs = 12_000): DataApi {
  const base = baseUrl.replace(/\/+$/, '')
  async function get(path: string) {
    const ctl = new AbortController()
    const t = setTimeout(() => ctl.abort(), timeoutMs)
    try {
      const res = await fetchImpl(base + path, { signal: ctl.signal, headers: { accept: 'application/json' } })
      if (!res.ok) throw new Error(`proxy HTTP ${res.status}`)
      const body = (await res.json()) as { fetchedAt: string; data: any }
      if (!body?.fetchedAt || !body.data) throw new Error('proxy returned an unexpected body')
      return { fetchedAt: body.fetchedAt, raw: body.data, via: 'Sentinel proxy (CoinGecko Pro API)' }
    } catch (e) {
      if ((e as Error).name === 'AbortError') throw new Error('proxy timeout')
      throw e
    } finally {
      clearTimeout(t)
    }
  }
  return {
    tokens: (mints) => {
      const ok = mints.filter(isSolanaAddress).slice(0, 30)
      if (!ok.length) return Promise.reject(new Error('no valid mints'))
      return get('/api/tokens?mints=' + ok.join(','))
    },
    info: (mint) => (isSolanaAddress(mint) ? get('/api/info?mint=' + mint) : Promise.reject(new Error('invalid mint'))),
  }
}

/** Read-only wallet holdings over Solana JSON-RPC (no signing). Aggregates SPL Token and Token-2022 accounts by mint. */
export const TOKEN_PROGRAM = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA'
export const TOKEN_2022_PROGRAM = 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb'
export async function fetchHoldings(owner: string, rpcUrl: string, fetchImpl: typeof fetch = fetch): Promise<{ mint: string; amount: number }[]> {
  if (!isSolanaAddress(owner)) throw new Error('invalid owner address')
  const call = async (programId: string) => {
    const res = await fetchImpl(rpcUrl, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'getTokenAccountsByOwner', params: [owner, { programId }, { encoding: 'jsonParsed', commitment: 'confirmed' }] }),
    })
    if (!res.ok) throw new Error(`RPC HTTP ${res.status}`)
    const j = (await res.json()) as any
    if (j.error) throw new Error('RPC error: ' + (j.error.message ?? 'unknown'))
    return (j.result?.value ?? []) as any[]
  }
  const [a, b] = await Promise.all([call(TOKEN_PROGRAM), call(TOKEN_2022_PROGRAM)])
  const m = new Map<string, number>()
  for (const acc of [...a, ...b]) {
    const info = acc?.account?.data?.parsed?.info
    const amt = Number(info?.tokenAmount?.uiAmountString ?? info?.tokenAmount?.uiAmount ?? 0)
    if (info?.mint && amt > 0) m.set(info.mint, (m.get(info.mint) ?? 0) + amt)
  }
  return [...m.entries()].map(([mint, amount]) => ({ mint, amount })).sort((x, y) => y.amount - x.amount)
}

/**
 * Keyless fallback: CoinGecko's public onchain API (GeckoTerminal, api.geckoterminal.com/api/v2), same JSON:API shape as the
 * Pro /onchain endpoints, rate-limited to about 30 calls/min per IP. Used only when the proxy is unreachable or not keyed.
 */
export const PUBLIC_ONCHAIN = 'https://api.geckoterminal.com/api/v2'
export function publicApi(fetchImpl: typeof fetch = fetch, timeoutMs = 12_000): DataApi {
  async function get(path: string) {
    const ctl = new AbortController()
    const t = setTimeout(() => ctl.abort(), timeoutMs)
    try {
      const res = await fetchImpl(PUBLIC_ONCHAIN + path, { signal: ctl.signal, headers: { accept: 'application/json' } })
      if (!res.ok) throw new Error(`public API HTTP ${res.status}`)
      return { fetchedAt: new Date().toISOString(), raw: await res.json(), via: 'CoinGecko public onchain API (keyless)' }
    } catch (e) {
      if ((e as Error).name === 'AbortError') throw new Error('public API timeout')
      throw e
    } finally {
      clearTimeout(t)
    }
  }
  return {
    tokens: (mints) => {
      const ok = [...mints.filter(isSolanaAddress)].sort().slice(0, 30)
      if (!ok.length) return Promise.reject(new Error('no valid mints'))
      return get(`/networks/solana/tokens/multi/${ok.join(',')}?include=top_pools&include_composition=true`)
    },
    info: (mint) => (isSolanaAddress(mint) ? get(`/networks/solana/tokens/${mint}/info`) : Promise.reject(new Error('invalid mint'))),
  }
}

/** Try each source in order; the first that answers wins. Errors are joined so the UI can explain a full fallback. */
export function chainApis(apis: DataApi[]): DataApi {
  const run = async <T>(fn: (a: DataApi) => Promise<T>): Promise<T> => {
    const errs: string[] = []
    for (const a of apis) {
      try {
        return await fn(a)
      } catch (e) {
        errs.push((e as Error).message)
      }
    }
    throw new Error(errs.join('; ') || 'no data source')
  }
  return { tokens: (m) => run((a) => a.tokens(m)), info: (m) => run((a) => a.info(m)) }
}
