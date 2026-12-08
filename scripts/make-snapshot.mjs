// Builds the bundled REAL CoinGecko snapshot used when the proxy is unreachable.
// Key from env (never printed). Credits: 1 (trending) + 1 (multi) + 1 per token (info).
import fs from 'node:fs'
const key = process.env.COINGECKO_API_KEY
if (!key) throw new Error('COINGECKO_API_KEY missing')
const BASE = 'https://pro-api.coingecko.com/api/v3'
const get = async (p) => { const r = await fetch(BASE + p, { headers: { 'x-cg-pro-api-key': key, accept: 'application/json' } }); if (!r.ok) throw new Error(p.split('?')[0] + ' ' + r.status); return r.json() }
const CORE = ['SKRbvo6Gf7GondiT3BbTfuRDPqLWei4j2Qy2NPGZhW3', 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN', 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263', 'EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm']
const STABLE = new Set(['So11111111111111111111111111111111111111112','EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v','Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB', ...CORE])
const trending = await get('/onchain/networks/solana/trending_pools?duration=24h')
const longTail = []
for (const p of trending.data ?? []) {
  const base = p.relationships?.base_token?.data?.id?.replace('solana_', '')
  if (base && !STABLE.has(base) && !longTail.includes(base) && Number(p.attributes?.reserve_in_usd) > 20000) longTail.push(base)
  if (longTail.length >= 3) break
}
const mints = [...CORE, ...longTail]
const fetchedAt = new Date().toISOString()
const tokens = await get('/onchain/networks/solana/tokens/multi/' + mints.join(',') + '?include=top_pools&include_composition=true')
const info = {}
for (const m of mints) { try { info[m] = await get('/onchain/networks/solana/tokens/' + m + '/info') } catch (e) { console.log('info failed', m, String(e.message)) } }
const out = { fetchedAt, note: 'Real CoinGecko onchain API responses captured by scripts/make-snapshot.mjs. Bundled for offline/proxy-down mode; always shown with this timestamp.', mints, tokens, info }
fs.writeFileSync(new URL('../mobile/src/snapshot/snapshot.json', import.meta.url), JSON.stringify(out))
console.log('snapshot', fetchedAt, mints.length, 'tokens', (tokens.data||[]).length, 'credits ~', 2 + mints.length)
