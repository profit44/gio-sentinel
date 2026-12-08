import { allow, ATTRIBUTION, cg, ipFrom, isSolanaAddress, json, UpstreamError } from './cg.js'

/** GET /api/tokens?mints=a,b,c  →  { fetchedAt, attribution, data: raw /onchain/networks/solana/tokens/multi/... } */
export async function tokensHandler(req: Request, fetchImpl?: typeof fetch): Promise<Response> {
  const url = new URL(req.url)
  const mints = [...new Set((url.searchParams.get('mints') ?? '').split(',').map((s) => s.trim()).filter(Boolean))]
  if (!mints.length || mints.length > 30 || !mints.every(isSolanaAddress)) return json({ error: 'mints must be 1-30 comma-separated Solana addresses' }, 400)
  if (!allow(ipFrom(req.headers))) return json({ error: 'rate limited' }, 429)
  mints.sort() // stable cache key
  try {
    const r = await cg(`/onchain/networks/solana/tokens/multi/${mints.join(',')}?include=top_pools&include_composition=true`, 60, fetchImpl)
    return json({ fetchedAt: r.fetchedAt, cached: r.cached, attribution: ATTRIBUTION, data: r.data }, 200, 60)
  } catch (e) {
    const st = e instanceof UpstreamError ? e.status : 502
    return json({ error: e instanceof Error ? e.message : 'upstream error' }, st)
  }
}

/** GET /api/info?mint=x  →  { fetchedAt, attribution, data: raw /onchain/networks/solana/tokens/{mint}/info } */
export async function infoHandler(req: Request, fetchImpl?: typeof fetch): Promise<Response> {
  const mint = new URL(req.url).searchParams.get('mint') ?? ''
  if (!isSolanaAddress(mint)) return json({ error: 'mint must be a Solana address' }, 400)
  if (!allow(ipFrom(req.headers))) return json({ error: 'rate limited' }, 429)
  try {
    const r = await cg(`/onchain/networks/solana/tokens/${mint}/info`, 3600, fetchImpl)
    return json({ fetchedAt: r.fetchedAt, cached: r.cached, attribution: ATTRIBUTION, data: r.data }, 200, 3600)
  } catch (e) {
    const st = e instanceof UpstreamError ? e.status : 502
    return json({ error: e instanceof Error ? e.message : 'upstream error' }, st)
  }
}

export function healthHandler(): Response {
  return json({ ok: true, service: 'gio-sentinel-proxy', keyConfigured: !!process.env.COINGECKO_API_KEY && process.env.COINGECKO_API_KEY.length >= 10, attribution: ATTRIBUTION, time: new Date().toISOString() })
}
