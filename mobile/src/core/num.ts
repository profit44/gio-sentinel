export const num = (v: unknown): number | null => {
  if (v === null || v === undefined || v === '') return null
  const n = typeof v === 'number' ? v : Number(v)
  return Number.isFinite(n) ? n : null
}
export const isSolanaAddress = (s: string): boolean => /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(s)
export const fmtUsd = (v: number | null | undefined): string => {
  if (v === null || v === undefined || !Number.isFinite(v)) return 'n/a'
  const a = Math.abs(v)
  if (a >= 1e9) return '$' + (v / 1e9).toFixed(2) + 'B'
  if (a >= 1e6) return '$' + (v / 1e6).toFixed(2) + 'M'
  if (a >= 1e4) return '$' + (v / 1e3).toFixed(1) + 'K'
  if (a >= 100) return '$' + Math.round(v).toLocaleString('en-US')
  if (a >= 1) return '$' + v.toFixed(2)
  if (a === 0) return '$0'
  return '$' + v.toPrecision(3)
}
export const fmtPct = (v: number | null | undefined, digits = 1): string =>
  v === null || v === undefined || !Number.isFinite(v) ? 'n/a' : (v > 0 ? '+' : '') + v.toFixed(digits) + '%'
export const ago = (iso: string, now = Date.now()): string => {
  const s = Math.max(0, (now - Date.parse(iso)) / 1000)
  if (s < 90) return Math.round(s) + 's ago'
  if (s < 5400) return Math.round(s / 60) + ' min ago'
  if (s < 172800) return Math.round(s / 3600) + ' h ago'
  return Math.round(s / 86400) + ' d ago'
}
