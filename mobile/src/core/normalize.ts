import type { HolderSnap, PoolSnap, TokenSnap, DataSource } from './types'
import { num } from './num'

/** Mints used to label the quote side of a pool. */
export const WSOL = 'So11111111111111111111111111111111111111112'
export const USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'
export const USDT = 'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB'
const QUOTE_SYMBOLS: Record<string, string> = { [WSOL]: 'SOL', [USDC]: 'USDC', [USDT]: 'USDT' }
const idAddr = (id: string | undefined | null) => (id ? String(id).replace(/^solana_/, '') : '')

/**
 * Pool from CoinGecko onchain JSON:API (included[] of /onchain/networks/solana/tokens/multi/{mints}?include=top_pools&include_composition=true).
 * Pattern reused from GIO Shield's normalizePools: reserves are expressed from the point of view of OUR token.
 */
export function normalizePool(tokenMint: string, p: any): PoolSnap | null {
  if (!p || p.type !== 'pool') return null
  const a = p.attributes ?? {}
  const r = p.relationships ?? {}
  const base = idAddr(r.base_token?.data?.id)
  const quote = idAddr(r.quote_token?.data?.id)
  const tokenIsBase = base === tokenMint
  const quoteMint = tokenIsBase ? quote : base
  const parts = String(a.name ?? '').split(' / ')
  const tx = (w: any, flip: boolean) =>
    w ? (flip ? { buys: w.sells ?? 0, sells: w.buys ?? 0, buyers: w.sellers ?? 0, sellers: w.buyers ?? 0 } : { buys: w.buys ?? 0, sells: w.sells ?? 0, buyers: w.buyers ?? 0, sellers: w.sellers ?? 0 }) : null
  const quoteReserve = num(tokenIsBase ? a.quote_token_balance : a.base_token_balance)
  const quotePriceUsd = num(tokenIsBase ? a.quote_token_price_usd : a.base_token_price_usd)
  // CoinGecko's price_change and volume are for the pool's BASE token; when our token is the quote we can only trust volume (USD, symmetric).
  const pc = (k: string) => (tokenIsBase ? num(a.price_change_percentage?.[k]) : null)
  return {
    address: a.address,
    name: a.name ?? '',
    dex: r.dex?.data?.id ?? 'unknown',
    createdAt: a.pool_created_at ?? null,
    tokenIsBase,
    quoteMint,
    quoteSymbol: QUOTE_SYMBOLS[quoteMint] ?? (tokenIsBase ? parts[1] : parts[0]) ?? '?',
    tokenReserve: num(tokenIsBase ? a.base_token_balance : a.quote_token_balance),
    quoteReserve,
    quotePriceUsd,
    tokenPriceUsd: num(tokenIsBase ? a.base_token_price_usd : a.quote_token_price_usd),
    reserveUsd: num(a.reserve_in_usd),
    quoteSideUsd: num(tokenIsBase ? a.quote_token_liquidity_usd : a.base_token_liquidity_usd) ?? (quoteReserve !== null && quotePriceUsd !== null ? quoteReserve * quotePriceUsd : null),
    volumeUsd: { m5: num(a.volume_usd?.m5), h1: num(a.volume_usd?.h1), h6: num(a.volume_usd?.h6), h24: num(a.volume_usd?.h24) },
    priceChangePct: { m5: pc('m5'), h1: pc('h1'), h6: pc('h6'), h24: pc('h24') },
    txH1: tx(a.transactions?.h1, !tokenIsBase),
    txH24: tx(a.transactions?.h24, !tokenIsBase),
  }
}

/** All tokens from one /tokens/multi response. Unknown mints are simply absent from the result. */
export function normalizeMulti(raw: any, observedAt: string, source: DataSource): TokenSnap[] {
  const pools = new Map<string, any>()
  for (const inc of raw?.included ?? []) if (inc?.type === 'pool') pools.set(inc.id, inc)
  return (raw?.data ?? [])
    .filter((t: any) => t?.type === 'token' && t.attributes?.address)
    .map((t: any): TokenSnap => {
      const a = t.attributes
      const firstPoolId = t.relationships?.top_pools?.data?.[0]?.id
      const pool = firstPoolId ? normalizePool(a.address, pools.get(firstPoolId)) : null
      return {
        mint: a.address,
        symbol: a.symbol ?? '?',
        name: a.name ?? '?',
        decimals: num(a.decimals),
        image: a.image_url && a.image_url !== 'missing.png' ? a.image_url : null,
        coingeckoId: a.coingecko_coin_id ?? null,
        priceUsd: num(a.price_usd),
        fdvUsd: num(a.fdv_usd),
        mcapUsd: num(a.market_cap_usd),
        volume24hUsd: num(a.volume_usd?.h24),
        totalReserveUsd: num(a.total_reserve_in_usd),
        pool,
        observedAt,
        source,
      }
    })
}

/** Holder count and top-10 share from /onchain/networks/solana/tokens/{mint}/info. */
export function normalizeHolders(mint: string, raw: any, fetchedAt: string): HolderSnap | null {
  const h = raw?.data?.attributes?.holders
  if (!h) return null
  return { mint, count: num(h.count), top10Pct: num(h.distribution_percentage?.top_10), observedAt: h.last_updated ?? fetchedAt }
}
