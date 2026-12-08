import React from 'react'
import { FlatList, Pressable, RefreshControl, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { router } from 'expo-router'
import { useRadar } from '@/src/state/radar-context'
import { Attribution, Btn, ExitBar, LevelChip, SourceBadge } from '@/src/ui/components'
import { WalletCard } from '@/src/ui/wallet-card'
import { C, s } from '@/src/ui/theme'
import { fmtPct, fmtUsd } from '@/src/core/num'
import type { TokenReport } from '@/src/core/radar'

function TokenRow({ r }: { r: TokenReport }) {
  const p = r.snap.pool
  return (
    <Pressable testID={'token-' + r.snap.symbol} onPress={() => router.push({ pathname: '/token/[mint]', params: { mint: r.mint } })} style={({ pressed }) => [s.card, { opacity: pressed ? 0.8 : 1 }]}>
      <View style={s.between}>
        <View style={s.row}>
          <Text style={s.h2}>{r.snap.symbol}</Text>
          {r.held !== null ? <Text style={[s.dim, { color: C.accent }]}>HELD</Text> : null}
        </View>
        <LevelChip level={r.level} />
      </View>
      <Text style={s.dim}>
        {fmtUsd(r.snap.pool?.tokenPriceUsd ?? r.snap.priceUsd)} · 1h {fmtPct(p?.priceChangePct.h1 ?? null)} · liquidity {fmtUsd(p?.quoteSideUsd ?? null)} ({p?.quoteSymbol ?? '?'} side)
      </Text>
      <Text style={s.text}>{r.headline}</Text>
      {r.exit ? <ExitBar ew={r.exit} symbol={r.snap.symbol} /> : null}
    </Pressable>
  )
}

export default function Home() {
  const { result, running, error, check } = useRadar()
  return (
    <SafeAreaView style={s.screen} edges={['top']}>
      <FlatList
        testID="radar-list"
        contentContainerStyle={s.pad}
        data={result?.reports ?? []}
        keyExtractor={(r) => r.mint}
        refreshControl={<RefreshControl refreshing={running} onRefresh={() => check('pull')} tintColor={C.accent} />}
        ListHeaderComponent={
          <View style={{ gap: 12 }}>
            <View style={s.between}>
              <View>
                <Text style={s.h1}>GIO Sentinel</Text>
                <Text style={s.dim}>Personal risk radar for your Solana tokens</Text>
              </View>
              <Btn ghost title="⚙" onPress={() => router.push('/settings')} testID="open-settings" />
            </View>
            {result ? <SourceBadge source={result.source} asOf={result.dataAsOf} /> : null}
            {result?.status ? <Text style={s.dim} testID="status-line">{result.status}</Text> : null}
            {error ? <Text style={[s.dim, { color: '#E5484D' }]}>{error}</Text> : null}
            <WalletCard />
            <View style={s.row}>
              <View style={{ flex: 1 }}><Btn testID="check-now" title={running ? 'Checking…' : 'Check now'} disabled={running} onPress={() => check('manual')} /></View>
              <View style={{ flex: 1 }}><Btn ghost testID="open-add" title="+ Add token" onPress={() => router.push('/add')} /></View>
            </View>
            {result?.missing.length ? <Text style={s.dim}>{result.missing.length} token(s) not found on CoinGecko onchain data.</Text> : null}
          </View>
        }
        ItemSeparatorComponent={() => <View style={{ height: 10 }} />}
        renderItem={({ item }) => <TokenRow r={item} />}
        ListFooterComponent={<View style={{ paddingVertical: 16 }}><Attribution /></View>}
      />
    </SafeAreaView>
  )
}
