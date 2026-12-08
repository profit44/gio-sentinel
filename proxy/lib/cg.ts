/**
 * Minimal CoinGecko client for the Sentinel proxy (pattern reused from GIO Shield's lib/cg/client.ts).
 * - The key is read from process.env and sent only as a request header. It is never returned, logged or sent to the app.
 * - In-memory TTL cache per instance, plus CDN caching via Cache-Control on every response, to save credits.
 * - Retries 429 (honours Retry-After) and 5xx with backoff; other 4xx fail fast.
 */
const PLAN = (process.env.COINGECKO_API_PLAN ?? 'pro').toLowerCase()
export const CG_BASE = process.env.COINGECKO_API_BASE ?? (PLAN === 'demo' ? 'https://api.coingecko.com/api/v3' : 'https://pro-api.coingecko.com/api/v3')
const HEADER = PLAN === 'demo' ? 'x-cg-demo-api-key' : 'x-cg-pro-api-key'
const memo = new Map<string, { exp: number; data: unknown; fetchedAt: string }>()
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

export class UpstreamError extends Error {
  constructor(public status: number, message: string) {
    super(message)
  }
}

export async function cg(path: string, ttlSeconds: number, fetchImpl: typeof fetch = fetch): Promise<{ data: unknown; fetchedAt: string; cached: boolean }> {
  const key = process.env.COINGECKO_API_KEY
  if (!key || key.length < 10) throw new UpstreamError(503, 'COINGECKO_API_KEY is not configured on the proxy')
  const hit = memo.get(path)
  if (hit && hit.exp > Date.now()) return { data: hit.data, fetchedAt: hit.fetchedAt, cached: true }
  let last: unknown
  for (let attempt = 0; attempt <= 2; attempt++) {
    let res: Response
    try {
      res = await fetchImpl(CG_BASE + path, { headers: { [HEADER]: key, accept: 'application/json' } })
    } catch (e) {
      last = e
      await sleep(400 * 2 ** attempt)
      continue
    }
    if (res.ok) {
      const data = await res.json()
      const fetchedAt = new Date().toISOString()
      memo.set(path, { exp: Date.now() + ttlSeconds * 1000, data, fetchedAt })
      if (memo.size > 300) memo.delete(memo.keys().next().value as string)
      return { data, fetchedAt, cached: false }
    }
    if (res.status === 429 || res.status >= 500) {
      last = new UpstreamError(res.status, `CoinGecko responded ${res.status}`)
      const ra = Number(res.headers.get('retry-after'))
      if (attempt < 2) await sleep(Number.isFinite(ra) && ra > 0 ? Math.min(ra, 10) * 1000 : 800 * 2 ** attempt)
      continue
    }
    throw new UpstreamError(res.status === 404 ? 404 : 502, `CoinGecko responded ${res.status}`)
  }
  throw last instanceof UpstreamError ? last : new UpstreamError(503, 'CoinGecko unavailable')
}

export const isSolanaAddress = (s: string): boolean => /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(s)

/** Best-effort per-instance limiter protecting credits: per IP per minute and a global hourly budget. */
const hits = new Map<string, number[]>()
let globalHits: number[] = []
export function allow(ip: string, perMin = 20, globalPerHour = 600): boolean {
  const now = Date.now()
  globalHits = globalHits.filter((t) => now - t < 3_600_000)
  if (globalHits.length >= globalPerHour) return false
  const h = (hits.get(ip) ?? []).filter((t) => now - t < 60_000)
  if (h.length >= perMin) {
    hits.set(ip, h)
    return false
  }
  h.push(now)
  hits.set(ip, h)
  globalHits.push(now)
  if (hits.size > 5000) hits.clear()
  return true
}
export const ipFrom = (h: Headers) => (h.get('x-forwarded-for') ?? '').split(',')[0].trim() || h.get('x-real-ip') || 'local'

export const ATTRIBUTION = 'Data provided by CoinGecko (https://www.coingecko.com/en/api)'
export function json(body: unknown, status = 200, sMaxAge = 0): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': sMaxAge > 0 ? `public, max-age=0, s-maxage=${sMaxAge}, stale-while-revalidate=${sMaxAge * 5}` : 'no-store',
      'x-data-attribution': ATTRIBUTION,
    },
  })
}
