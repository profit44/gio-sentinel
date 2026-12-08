import type { ExitWindow, PoolSnap } from './types'
import { feeFor } from './fees'

/**
 * EXIT WINDOW: how much of a position you could sell RIGHT NOW in the token's top pool while losing at most
 * maxLossPct of its mid-price value to pool fee + price impact.
 *
 * Constant-product swap (x*y=k) on the pool's current balances (CoinGecko pool composition), same model as
 * GIO Shield's Transaction Reality Check (cpOut). Selling q tokens into reserves T (token) / Q (quote) with fee f:
 *   out = q(1-f)Q / (T + q(1-f)),  value at mid = qQ/T,  out/value = (1-f)T / (T + q(1-f))
 * Setting the loss 1 - out/value = L and solving for q gives the closed form
 *   q* = T * (1/(1-L) - 1/(1-f))     (0 when the fee alone exceeds L)
 * Network fees are ignored here (≈$0.02) because they do not scale with size.
 */
export const cpOut = (amountIn: number, reserveIn: number, reserveOut: number, feeBps: number): number => {
  if (!(amountIn > 0) || !(reserveIn > 0) || !(reserveOut > 0)) return 0
  const eff = amountIn * (1 - feeBps / 10_000)
  return (eff * reserveOut) / (reserveIn + eff)
}

export function maxSellableTokens(tokenReserve: number, maxLossPct: number, feeBps: number): number {
  const L = maxLossPct / 100
  const f = feeBps / 10_000
  if (!(tokenReserve > 0) || !(L > 0) || L >= 1) return 0
  return Math.max(0, tokenReserve * (1 / (1 - L) - 1 / (1 - f)))
}

/** Loss (percent of mid value) of selling `tokens` at once. */
export function sellLossPct(tokens: number, tokenReserve: number, quoteReserve: number, feeBps: number): number | null {
  if (!(tokens > 0) || !(tokenReserve > 0) || !(quoteReserve > 0)) return null
  const out = cpOut(tokens, tokenReserve, quoteReserve, feeBps)
  const mid = (tokens * quoteReserve) / tokenReserve
  return (1 - out / mid) * 100
}

export function virtualTokenReserve(pool: PoolSnap): number | null {
  if (pool.tokenReserve === null || pool.quoteReserve === null || pool.quotePriceUsd === null) return null
  const p = pool.tokenPriceUsd
  if (p === null || !(p > 0)) return pool.tokenReserve
  const balMid = (pool.quoteReserve / pool.tokenReserve) * pool.quotePriceUsd
  return Math.abs(balMid / p - 1) <= 0.02 ? pool.tokenReserve : (pool.quoteReserve * pool.quotePriceUsd) / p
}

export function exitWindow(pool: PoolSnap | null, positionTokens: number | null, maxLossPct = 3): ExitWindow | null {
  if (!pool || pool.tokenReserve === null || pool.quoteReserve === null || pool.quotePriceUsd === null) return null
  const Q = pool.quoteReserve
  if (!(pool.tokenReserve > 0) || !(Q > 0)) return null
  const fee = feeFor(pool.dex)
  // Concentrated-liquidity balances do not encode the price (x/y != price). Anchor depth on the quote side you would be
  // paid from and set the token side so the model's mid equals CoinGecko's current price: T = Q * quotePrice / tokenPrice.
  const T = virtualTokenReserve(pool)!
  const midUsd = (Q / T) * pool.quotePriceUsd
  const sellableTokens = maxSellableTokens(T, maxLossPct, fee.bps)
  const pos = positionTokens !== null && positionTokens > 0 ? positionTokens : null
  return {
    maxLossPct,
    sellableTokens,
    sellableUsd: sellableTokens * midUsd,
    positionPct: pos ? Math.min(100, (sellableTokens / pos) * 100) : null,
    positionUsd: pos ? pos * midUsd : null,
    fullExitLossPct: pos ? sellLossPct(pos, T, Q, fee.bps) : null,
    feeBps: fee.bps,
    approximation:
      fee.poolType === 'constant-product'
        ? null
        : fee.poolType === 'concentrated'
          ? 'Concentrated-liquidity pool: x·y=k on total pool balances is an approximation; real depth near the price can be higher or lower.'
          : fee.poolType === 'bonding-curve'
            ? 'Bonding-curve market: x·y=k is an approximation of the curve.'
            : 'Unknown pool type: x·y=k and a 0.30% fee are assumed.',
  }
}
