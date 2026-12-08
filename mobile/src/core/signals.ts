import type { ExitWindow, HolderSnap, Level, Signal, TokenSnap } from './types'
import { fmtPct, fmtUsd } from './num'

/** Thresholds in one place so tests and the method doc can cite them. */
export const T = {
  liqDropWatch: -15,
  liqDropHigh: -35,
  divergenceVolRatio: 1.8,
  divergenceLiqDrop: -8,
  shockM5: 8,
  shockH1: 15,
  shockH1High: 30,
  holderTop10RisePp: 3,
  holderTop10High: 50,
  sellPressureRatio: 2.5,
  sellPressureMinSellers: 8,
  exitShrinkPct: -25,
  exitPositionPct: 50,
  thinPoolUsd: 25_000,
  historyWindowMs: 24 * 3600_000,
} as const

const rank: Record<Level, number> = { info: 0, watch: 1, elevated: 2, high: 3 }
export const maxLevel = (ls: Level[]): Level => ls.reduce<Level>((m, l) => (rank[l] > rank[m] ? l : m), 'info')

/**
 * Compare the newest snapshot of one token with its local history (oldest first) and return plain-language signals.
 * History is what THIS phone recorded on earlier checks; nothing is back-filled or invented.
 */
export function computeSignals(
  now: TokenSnap,
  history: TokenSnap[],
  holders: { prev: HolderSnap | null; cur: HolderSnap | null } = { prev: null, cur: null },
  exit: { cur: ExitWindow | null; prev: ExitWindow | null } = { cur: null, prev: null },
): Signal[] {
  const out: Signal[] = []
  const s = now.symbol
  const p = now.pool
  if (!p) {
    out.push({ key: 'data:' + now.mint, kind: 'data', level: 'watch', title: 'No pool data', plain: `CoinGecko returned no pool for ${s}. Sentinel cannot judge liquidity or exits for it.`, evidence: 'top_pools empty' })
    return out
  }
  const t0 = Date.parse(now.observedAt)
  const past = history.filter((h) => h.pool && h.pool.address === p.address && t0 - Date.parse(h.observedAt) <= T.historyWindowMs && t0 > Date.parse(h.observedAt))

  // 1. Liquidity drop vs the highest quote-side liquidity this phone saw in the last 24 h.
  const cur = p.quoteSideUsd
  const peak = past.reduce<number | null>((m, h) => (h.pool!.quoteSideUsd !== null && (m === null || h.pool!.quoteSideUsd! > m) ? h.pool!.quoteSideUsd : m), null)
  let liqChange: number | null = null
  if (cur !== null && peak !== null && peak > 0) {
    liqChange = ((cur - peak) / peak) * 100
    if (liqChange <= T.liqDropWatch) {
      const level: Level = liqChange <= T.liqDropHigh ? 'high' : 'elevated'
      out.push({ key: 'liq-drop:' + now.mint, kind: 'liquidity-drop', level, title: 'Liquidity is leaving', plain: `The money on the ${p.quoteSymbol} side of ${s}'s main pool fell from ${fmtUsd(peak)} to ${fmtUsd(cur)} (${fmtPct(liqChange, 0)}) since this phone's earlier checks. Selling gets more expensive as that number shrinks.`, evidence: `quote-side liquidity ${fmtUsd(peak)} → ${fmtUsd(cur)}, ${past.length} earlier checks, pool ${p.address}` })
    }
  }

  // 2. Liquidity divergence (GIO Flowmap's signal): volume running hot while liquidity weakens.
  const v1 = p.volumeUsd.h1
  const v24 = p.volumeUsd.h24
  if (v1 !== null && v24 !== null && v24 > 0) {
    const ratio = v1 / (v24 / 24)
    if (ratio >= T.divergenceVolRatio && liqChange !== null && liqChange <= T.divergenceLiqDrop) {
      out.push({ key: 'divergence:' + now.mint, kind: 'divergence', level: liqChange <= T.liqDropWatch ? 'high' : 'elevated', title: 'Volume up, liquidity down', plain: `Trading in the last hour ran ${ratio.toFixed(1)}× the 24 h hourly average while liquidity fell ${fmtPct(liqChange, 0)}. Rising activity into a thinning pool often means people are getting out.`, evidence: `vol h1 ${fmtUsd(v1)} vs avg ${fmtUsd(v24 / 24)}/h; liquidity ${fmtPct(liqChange, 1)}` })
    }
  }

  // 3. Price shock (CoinGecko m5 / h1 change for the pool's base token).
  const m5 = p.priceChangePct.m5
  const h1 = p.priceChangePct.h1
  const bigM5 = m5 !== null && Math.abs(m5) >= T.shockM5
  const bigH1 = h1 !== null && Math.abs(h1) >= T.shockH1
  if (bigM5 || bigH1) {
    const down = (bigH1 ? h1! : m5!) < 0
    const level: Level = down ? (h1 !== null && h1 <= -T.shockH1High ? 'high' : 'elevated') : 'watch'
    out.push({ key: 'shock:' + now.mint, kind: 'price-shock', level, title: down ? 'Sharp price drop' : 'Sharp price jump', plain: down ? `${s} moved ${fmtPct(m5)} in 5 minutes and ${fmtPct(h1)} in the last hour.` : `${s} jumped ${fmtPct(m5)} in 5 minutes and ${fmtPct(h1)} in the last hour. Fast pumps are often followed by fast selling.`, evidence: `price change m5 ${fmtPct(m5)}, h1 ${fmtPct(h1)} (CoinGecko pool data)` })
  }

  // 4. Sell pressure: many more sellers than buyers in the last hour.
  const tx = p.txH1
  if (tx && tx.sellers >= T.sellPressureMinSellers && tx.sellers >= T.sellPressureRatio * Math.max(1, tx.buyers)) {
    out.push({ key: 'sells:' + now.mint, kind: 'sell-pressure', level: 'watch', title: 'More sellers than buyers', plain: `In the last hour ${tx.sellers} wallets sold ${s} and ${tx.buyers} bought.`, evidence: `h1 sellers ${tx.sellers}, buyers ${tx.buyers}, sells ${tx.sells}, buys ${tx.buys}` })
  }

  // 5. Holder concentration.
  const hc = holders.cur
  if (hc?.top10Pct !== null && hc?.top10Pct !== undefined) {
    const prev = holders.prev?.top10Pct
    const rise = prev !== null && prev !== undefined ? hc.top10Pct - prev : null
    if (rise !== null && rise >= T.holderTop10RisePp) {
      out.push({ key: 'holders:' + now.mint, kind: 'holder-concentration', level: 'elevated', title: 'Supply is concentrating', plain: `The 10 largest wallets now hold ${hc.top10Pct.toFixed(1)}% of ${s}, up ${rise.toFixed(1)} points since the last holder check.`, evidence: `top-10 share ${prev!.toFixed(1)}% → ${hc.top10Pct.toFixed(1)}% (CoinGecko token info)` })
    } else if (hc.top10Pct >= T.holderTop10High) {
      out.push({ key: 'holders-high:' + now.mint, kind: 'holder-concentration', level: 'watch', title: 'Few wallets hold most of the supply', plain: `The 10 largest wallets hold ${hc.top10Pct.toFixed(1)}% of ${s} (this can include pools, exchanges and locks). A few of them selling could move the price a lot.`, evidence: `top-10 share ${hc.top10Pct.toFixed(1)}%${hc.count !== null ? ', ' + hc.count.toLocaleString('en-US') + ' holders' : ''}` })
    }
  }

  // 6. Thin pool.
  if (cur !== null && cur < T.thinPoolUsd) {
    out.push({ key: 'thin:' + now.mint, kind: 'thin-pool', level: 'watch', title: 'Thin pool', plain: `Only ${fmtUsd(cur)} sits on the ${p.quoteSymbol} side of ${s}'s main pool. Even small sells move the price.`, evidence: `quote-side liquidity ${fmtUsd(cur)} in ${p.name} (${p.dex})` })
  }

  // 7. Exit Window.
  const ew = exit.cur
  if (ew) {
    const prev = exit.prev
    const shrink = prev && prev.sellableUsd > 0 ? ((ew.sellableUsd - prev.sellableUsd) / prev.sellableUsd) * 100 : null
    if (ew.positionPct !== null && ew.positionPct < T.exitPositionPct) {
      out.push({ key: 'exit:' + now.mint, kind: 'exit-window', level: ew.positionPct < 20 ? 'high' : 'elevated', title: 'Your exit window is narrow', plain: `Right now you could sell only ${ew.positionPct.toFixed(0)}% of your ${s} (${fmtUsd(ew.sellableUsd)}) before losing more than ${ew.maxLossPct}% to fees and price impact. Selling everything at once would cost about ${ew.fullExitLossPct?.toFixed(1)}%.`, evidence: `window ${fmtUsd(ew.sellableUsd)} at ≤${ew.maxLossPct}% loss; position ${fmtUsd(ew.positionUsd)}; fee ${ew.feeBps / 100}% assumed` })
    } else if (shrink !== null && shrink <= T.exitShrinkPct) {
      out.push({ key: 'exit-shrink:' + now.mint, kind: 'exit-window', level: 'elevated', title: 'Exit window shrinking', plain: `The amount of ${s} you could sell under ${ew.maxLossPct}% loss fell from ${fmtUsd(prev!.sellableUsd)} to ${fmtUsd(ew.sellableUsd)} (${fmtPct(shrink, 0)}) since the last check.`, evidence: `window ${fmtUsd(prev!.sellableUsd)} → ${fmtUsd(ew.sellableUsd)}` })
    }
  }
  return out
}

/** One-line summary for a token card. Deliberately never says "safe". */
export function summarize(signals: Signal[]): { level: Level; headline: string } {
  const level = maxLevel(signals.map((x) => x.level))
  if (!signals.length) return { level, headline: 'No alert from these checks. This is not a safety rating.' }
  const top = [...signals].sort((a, b) => rank[b.level] - rank[a.level])[0]
  return { level, headline: top.title + (signals.length > 1 ? ` (+${signals.length - 1} more)` : '') }
}
export const LEVEL_LABEL: Record<Level, string> = { info: 'No alerts', watch: 'Watch', elevated: 'Elevated', high: 'High risk' }
