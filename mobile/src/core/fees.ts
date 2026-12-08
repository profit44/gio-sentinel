/**
 * Pool fee ASSUMPTIONS by CoinGecko dex id (CoinGecko does not publish pool fee tiers).
 * Copied from GIO Shield (lib/engine/fees.ts); shown to the user as assumptions.
 */
export const DEX_FEES: Record<string, { bps: number; poolType: 'constant-product' | 'concentrated' | 'bonding-curve' | 'unknown' }> = {
  pumpswap: { bps: 30, poolType: 'constant-product' },
  'pump-fun': { bps: 100, poolType: 'bonding-curve' },
  raydium: { bps: 25, poolType: 'constant-product' },
  'raydium-cp': { bps: 25, poolType: 'constant-product' },
  'raydium-launchlab': { bps: 100, poolType: 'bonding-curve' },
  'raydium-clmm': { bps: 25, poolType: 'concentrated' },
  orca: { bps: 30, poolType: 'concentrated' },
  meteora: { bps: 30, poolType: 'concentrated' },
  'meteora-damm-v2': { bps: 30, poolType: 'constant-product' },
  'meteora-dbc': { bps: 100, poolType: 'bonding-curve' },
}
export const feeFor = (dex: string) => DEX_FEES[dex] ?? { bps: 30, poolType: 'unknown' as const }
