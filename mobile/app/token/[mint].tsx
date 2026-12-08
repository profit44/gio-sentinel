import React from 'react'
import { Linking, ScrollView, Text, View } from 'react-native'
import { useLocalSearchParams, router } from 'expo-router'
import { useRadar } from '@/src/state/radar-context'
import { Attribution, Btn, ExitBar, LevelChip, SourceBadge } from '@/src/ui/components'
import { C, LEVEL_COLOR, s } from '@/src/ui/theme'
import { exitWindow } from '@/src/core/exit-window'
import { fmtPct, fmtUsd, ago } from '@/src/core/num'

export default function TokenScreen() {
  const { mint } = useLocalSearchParams<{ mint: string }>()
  const { result, removeToken, watchlist } = useRadar()
  const r = result?.reports.find((x) => x.mint === mint)
  if (!r) return <View style={[s.screen, s.pad]}><Text style={s.text}>No data for this token yet.</Text></View>
  const p = r.snap.pool
  const ladder = [1, 3, 5, 10].map((L) => ({ L, ew: exitWindow(p, r.exit?.positionUsd ? (r.held ?? (r.exit.positionUsd / (p?.tokenPriceUsd ?? 1))) : null, L) }))
  return (
    <ScrollView style={s.screen} contentContainerStyle={s.pad} testID="token-screen">
      <View style={s.between}>
        <View>
          <Text style={s.h1}>{r.snap.symbol}</Text>
          <Text style={s.dim}>{r.snap.name}</Text>
        </View>
        <LevelChip level={r.level} />
      </View>
      <SourceBadge source={r.snap.source} asOf={r.snap.observedAt} />
      <Text style={s.dim}>{r.historyPoints} earlier checks of this token are stored on this phone (last 24 h). Trend signals need at least one.</Text>

      <Text style={s.h2}>Risk cards</Text>
      {r.signals.length === 0 ? (
        <View style={s.card}><Text style={s.text}>No alert from Sentinel&apos;s checks right now. This is not a safety rating: liquidity can be pulled and prices can fall at any time.</Text></View>
      ) : (
        r.signals.map((sg) => (
          <View key={sg.key} style={[s.card, { borderLeftWidth: 4, borderLeftColor: LEVEL_COLOR[sg.level] }]} testID={'signal-' + sg.kind}>
            <View style={s.between}><Text style={s.h2}>{sg.title}</Text><LevelChip level={sg.level} /></View>
            <Text style={s.text}>{sg.plain}</Text>
            <Text style={s.dim}>Evidence: {sg.evidence}</Text>
          </View>
        ))
      )}

      {r.exit ? (
        <View style={s.card} testID="exit-window">
          <ExitBar ew={r.exit} symbol={r.snap.symbol} />
          <Text style={[s.dim, { marginTop: 6 }]}>How much you could sell in one swap at each loss limit:</Text>
          {ladder.map(({ L, ew }) => (
            <View key={L} style={s.between}><Text style={s.text}>≤ {L}% loss</Text><Text style={s.text}>{fmtUsd(ew?.sellableUsd ?? null)}{ew?.positionPct != null ? `  (${ew.positionPct.toFixed(0)}% of position)` : ''}</Text></View>
          ))}
          {r.exit.fullExitLossPct != null ? <Text style={s.text}>Selling everything at once: about {r.exit.fullExitLossPct.toFixed(1)}% lost to fee and price impact.</Text> : null}
          <Text style={s.dim}>Model: constant-product swap on {p?.name} ({p?.dex}), pool fee {r.exit.feeBps / 100}% assumed (CoinGecko does not publish fee tiers). {r.exit.approximation ?? ''} It does not include other sellers moving first.</Text>
        </View>
      ) : null}

      {p ? (
        <View style={s.card}>
          <Text style={s.h2}>Main pool</Text>
          <Text style={s.text}>{p.name} on {p.dex}{p.createdAt ? ', created ' + ago(p.createdAt) : ''}</Text>
          <Text style={s.dim}>Price {fmtUsd(p.tokenPriceUsd)} · 5m {fmtPct(p.priceChangePct.m5)} · 1h {fmtPct(p.priceChangePct.h1)} · 24h {fmtPct(p.priceChangePct.h24)}</Text>
          <Text style={s.dim}>Liquidity {fmtUsd(p.reserveUsd)} total, {fmtUsd(p.quoteSideUsd)} on the {p.quoteSymbol} side</Text>
          <Text style={s.dim}>Volume 1h {fmtUsd(p.volumeUsd.h1)} · 24h {fmtUsd(p.volumeUsd.h24)}{p.txH1 ? ` · last hour ${p.txH1.buyers} buyers / ${p.txH1.sellers} sellers` : ''}</Text>
          {r.holders ? <Text style={s.dim}>Holders {r.holders.count?.toLocaleString('en-US') ?? 'n/a'} · top 10 hold {r.holders.top10Pct?.toFixed(1) ?? 'n/a'}% (as of {new Date(r.holders.observedAt).toLocaleDateString()})</Text> : <Text style={s.dim}>Holder data not fetched yet (refreshed every 6 h to save API credits).</Text>}
          <Text style={[s.dim, { color: C.link }]} onPress={() => Linking.openURL(`https://www.geckoterminal.com/solana/pools/${p.address}`)}>Open pool on GeckoTerminal</Text>
        </View>
      ) : null}
      {r.held !== null ? <Text style={s.dim}>You hold {r.held.toLocaleString('en-US')} {r.snap.symbol} (read from your wallet).</Text> : null}
      {watchlist.some((w) => w.mint === r.mint) ? <Btn ghost title="Remove from radar" onPress={async () => { await removeToken(r.mint); router.back() }} /> : null}
      <Text style={s.dim} selectable>Mint {r.mint}</Text>
      <Attribution />
    </ScrollView>
  )
}
