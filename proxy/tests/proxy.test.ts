import { describe, expect, it, beforeEach } from 'vitest'
import { tokensHandler, infoHandler, healthHandler } from '../lib/handlers.js'

const MINT = 'SKRbvo6Gf7GondiT3BbTfuRDPqLWei4j2Qy2NPGZhW3'
const FAKE_KEY = 'test-key-not-real-0000'

describe('proxy handlers (fetch stubbed, no network)', () => {
  beforeEach(() => {
    process.env.COINGECKO_API_KEY = FAKE_KEY
  })
  it('rejects invalid mints before any upstream call', async () => {
    let called = 0
    const f = (async () => { called++; return new Response('{}') }) as unknown as typeof fetch
    const r = await tokensHandler(new Request('https://x/api/tokens?mints=../../etc'), f)
    expect(r.status).toBe(400)
    expect(called).toBe(0)
  })
  it('sends the key as a header only and never echoes it back', async () => {
    let seenUrl = ''
    let seenHeader = ''
    const f = (async (url: string, init: RequestInit) => {
      seenUrl = url
      seenHeader = (init.headers as Record<string, string>)['x-cg-pro-api-key']
      return new Response(JSON.stringify({ data: [] }), { status: 200 })
    }) as unknown as typeof fetch
    const r = await tokensHandler(new Request('https://x/api/tokens?mints=' + MINT), f)
    const text = await r.text()
    expect(r.status).toBe(200)
    expect(seenHeader).toBe(FAKE_KEY)
    expect(seenUrl).not.toContain(FAKE_KEY)
    expect(seenUrl).toContain('/onchain/networks/solana/tokens/multi/' + MINT)
    expect(text).not.toContain(FAKE_KEY)
    expect(r.headers.get('cache-control')).toContain('s-maxage=60')
    expect(r.headers.get('x-data-attribution')).toContain('CoinGecko')
  })
  it('maps upstream 404 to 404 without leaking details', async () => {
    const f = (async () => new Response('nope', { status: 404 })) as unknown as typeof fetch
    const r = await infoHandler(new Request('https://x/api/info?mint=JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN'), f)
    expect(r.status).toBe(404)
    expect(await r.text()).not.toContain(FAKE_KEY)
  })
  it('returns 503 when no key is configured', async () => {
    delete process.env.COINGECKO_API_KEY
    const r = await infoHandler(new Request('https://x/api/info?mint=DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263'))
    expect(r.status).toBe(503)
  })
  it('health reports key presence as a boolean only', async () => {
    const body = await healthHandler().json()
    expect(body.keyConfigured).toBe(true)
    expect(JSON.stringify(body)).not.toContain(FAKE_KEY)
  })
})
