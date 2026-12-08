import { StyleSheet } from 'react-native'
import type { Level } from '../core/types'

export const C = {
  bg: '#0B0F14',
  card: '#131A22',
  card2: '#1A2330',
  line: '#243142',
  text: '#E8EEF5',
  dim: '#8EA0B5',
  accent: '#4FD1C5',
  link: '#7CC4FF',
}
export const LEVEL_COLOR: Record<Level, string> = { info: '#3B8F6A', watch: '#C9A227', elevated: '#E07B39', high: '#E5484D' }
export const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  pad: { padding: 16, gap: 12 },
  h1: { color: C.text, fontSize: 24, fontWeight: '800' },
  h2: { color: C.text, fontSize: 17, fontWeight: '700' },
  text: { color: C.text, fontSize: 14, lineHeight: 20 },
  dim: { color: C.dim, fontSize: 12, lineHeight: 17 },
  card: { backgroundColor: C.card, borderRadius: 14, padding: 14, gap: 8, borderWidth: 1, borderColor: C.line },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  btn: { backgroundColor: C.accent, borderRadius: 10, paddingVertical: 11, paddingHorizontal: 14, alignItems: 'center' },
  btnText: { color: '#04201D', fontWeight: '800', fontSize: 14 },
  btnGhost: { borderColor: C.line, borderWidth: 1, borderRadius: 10, paddingVertical: 10, paddingHorizontal: 14, alignItems: 'center' },
  btnGhostText: { color: C.text, fontWeight: '700', fontSize: 14 },
  input: { backgroundColor: C.card2, color: C.text, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, borderWidth: 1, borderColor: C.line, fontSize: 14 },
  chip: { borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3 },
  chipText: { color: '#fff', fontSize: 11, fontWeight: '800' },
})
