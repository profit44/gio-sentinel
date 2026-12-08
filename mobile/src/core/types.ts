/** Shared types for GIO Sentinel's risk engine (pure TypeScript, no React, no network). */
export type Level = 'info' | 'watch' | 'elevated' | 'high'
export type DataSource = 'live' | 'cache' | 'snapshot'

export interface PoolSnap {
  address: string
  name: string
  dex: string
  createdAt: string | null
  tokenIsBase: boolean
  quoteMint: string
  quoteSymbol: string
  tokenReserve: number | null
  quoteReserve: number | null
  quotePriceUsd: number | null
  tokenPriceUsd: number | null
  reserveUsd: number | null
  quoteSideUsd: number | null
  volumeUsd: { m5: number | null; h1: number | null; h6: number | null; h24: number | null }
  priceChangePct: { m5: number | null; h1: number | null; h6: number | null; h24: number | null }
  txH1: { buys: number; sells: number; buyers: number; sellers: number } | null
  txH24: { buys: number; sells: number; buyers: number; sellers: number } | null
}

export interface TokenSnap {
  mint: string
  symbol: string
  name: string
  decimals: number | null
  image: string | null
  coingeckoId: string | null
  priceUsd: number | null
  fdvUsd: number | null
  mcapUsd: number | null
  volume24hUsd: number | null
  totalReserveUsd: number | null
  /** The token's top pool by CoinGecko ranking (the deepest venue we can see). */
  pool: PoolSnap | null
  /** ISO time the data was fetched from CoinGecko (not the time it was displayed). */
  observedAt: string
  source: DataSource
}

export interface HolderSnap {
  mint: string
  count: number | null
  top10Pct: number | null
  observedAt: string
}

export interface Signal {
  /** Stable id used for notification de-duplication, e.g. "liq-drop:<mint>". */
  key: string
  kind: 'liquidity-drop' | 'divergence' | 'price-shock' | 'holder-concentration' | 'sell-pressure' | 'exit-window' | 'thin-pool' | 'data'
  level: Level
  title: string
  plain: string
  evidence: string
}

export interface ExitWindow {
  /** Loss tolerance used, in percent of the mid-price value (e.g. 3). */
  maxLossPct: number
  /** Tokens you could sell in one swap with loss <= maxLossPct (pool fee + price impact). */
  sellableTokens: number
  sellableUsd: number
  /** Share of your position (0..100) that fits in the window; null when there is no position. */
  positionPct: number | null
  positionUsd: number | null
  /** Loss if you sold the whole position at once, percent. */
  fullExitLossPct: number | null
  feeBps: number
  approximation: string | null
}
