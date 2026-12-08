import React from 'react'
import { Linking, Pressable, Text, View } from 'react-native'
import type { DataSource, ExitWindow, Level } from '../core/types'
import { LEVEL_LABEL } from '../core/signals'
import { fmtUsd, ago } from '../core/num'
import { C, LEVEL_COLOR, s } from './theme'

export function LevelChip({ level }: { level: Level }) {
  return (
    <View style={[s.chip, { backgroundColor: LEVEL_COLOR[level] }]} testID={'level-' + level}>
      <Text style={s.chipText}>{LEVEL_LABEL[level].toUpperCase()}</Text>
    </View>
  )
}

export function Btn({ title, onPress, ghost, disabled, testID }: { title: string; onPress: () => void; ghost?: boolean; disabled?: boolean; testID?: string }) {
  return (
    <Pressable accessibilityRole="button" testID={testID} disabled={disabled} onPress={onPress} style={({ pressed }) => [ghost ? s.btnGhost : s.btn, { opacity: disabled ? 0.45 : pressed ? 0.75 : 1 }]}>
      <Text style={ghost ? s.btnGhostText : s.btnText}>{title}</Text>
    </Pressable>
  )
}

const SRC: Record<DataSource, { label: string; color: string }> = {
  live: { label: 'LIVE', color: '#3B8F6A' },
  cache: { label: 'CACHED', color: '#C9A227' },
  snapshot: { label: 'SNAPSHOT', color: '#7A5AF8' },
}
export function SourceBadge({ source, asOf }: { source: DataSource; asOf: string | null }) {
  return (
    <View style={s.row} testID={'source-' + source}>
      <View style={[s.chip, { backgroundColor: SRC[source].color }]}>
        <Text style={s.chipText}>{SRC[source].label}</Text>
      </View>
      <Text style={s.dim}>{asOf ? 'data as of ' + new Date(asOf).toLocaleString() + ' (' + ago(asOf) + ')' : 'no data yet'}</Text>
    </View>
  )
}

/** Exit Window bar: share of the position you can sell under the loss tolerance. */
export function ExitBar({ ew, symbol }: { ew: ExitWindow; symbol: string }) {
  const pct = ew.positionPct
  const color = pct === null ? C.accent : pct >= 80 ? LEVEL_COLOR.info : pct >= 50 ? LEVEL_COLOR.watch : pct >= 20 ? LEVEL_COLOR.elevated : LEVEL_COLOR.high
  return (
    <View style={{ gap: 4 }}>
      <View style={s.between}>
        <Text style={[s.dim, { color: C.text, fontWeight: '700' }]}>EXIT WINDOW</Text>
        <Text style={s.dim}>under {ew.maxLossPct}% loss</Text>
      </View>
      {pct !== null ? (
        <>
          <View style={{ height: 8, backgroundColor: C.card2, borderRadius: 4, overflow: 'hidden' }}>
            <View style={{ width: `${Math.max(2, pct)}%`, height: 8, backgroundColor: color }} />
          </View>
          <Text style={s.text}>
            You could sell <Text style={{ fontWeight: '800', color }}>{pct.toFixed(0)}%</Text> of your {symbol} ({fmtUsd(Math.min(ew.sellableUsd, ew.positionUsd ?? Infinity))} of {fmtUsd(ew.positionUsd)}) right now.
          </Text>
        </>
      ) : (
        <Text style={s.text}>Up to {fmtUsd(ew.sellableUsd)} of {symbol} can be sold in one swap right now.</Text>
      )}
    </View>
  )
}

export function Attribution() {
  return (
    <Pressable onPress={() => Linking.openURL('https://www.coingecko.com/en/api')} testID="cg-attribution">
      <Text style={[s.dim, { textAlign: 'center' }]}>
        Market and onchain data provided by <Text style={{ color: C.link, fontWeight: '700' }}>CoinGecko</Text>. Wallet balances read from Solana mainnet RPC. Not financial advice. Passing these checks never means a token is safe.
      </Text>
    </Pressable>
  )
}
