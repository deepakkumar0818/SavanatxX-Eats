import { FlatList, Text, View } from 'react-native'
import { useLocalSearchParams } from 'expo-router'
import QRCode from 'qrcode'
import Svg, { Path } from 'react-native-svg'
import { API_URL, get, post, type Row } from '@/lib/api'
import { print } from '@/lib/print'
import { changed, useAct, useLoad } from '@/lib/queries'
import { Button, Card, Empty, Loaded, Screen, useWide } from '@/ui/base'
import { ask } from '@/ui/sheet'

const linkOf = (t: Row) => `${API_URL}/t/${t.qrToken}`
/** The code as one shape: a square for every dark point. */
const shape = (text: string) => { const { modules } = QRCode.create(text, { errorCorrectionLevel: 'M' }); let d = ''; for (let y = 0; y < modules.size; y++) for (let x = 0; x < modules.size; x++) if (modules.get(y, x)) d += `M${x + 2} ${y + 2}h1v1h-1z`; return { d, size: modules.size + 4 } }
const safe = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)
const cards = (tables: Row[]) => `<!doctype html><meta charset="utf-8"><style>@page{size:A4;margin:12mm}body{font-family:sans-serif;margin:0}.c{display:inline-block;width:48%;box-sizing:border-box;text-align:center;border:1px dashed #999;padding:8mm 4mm;margin:0 0 6mm;page-break-inside:avoid;color:#351714}.c svg{width:55mm;height:55mm}h1{font-size:18px;margin:0}h2{font-size:26px;margin:4px 0 0}p{margin:4px 0 0}</style>${tables.map((t) => { const { d, size } = shape(linkOf(t)); return `<div class=c><h1>The Coterie House</h1><svg viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges"><path d="${d}" fill="#000"/></svg><h2>Table ${safe(String(t.tableNumber))}</h2><p>Scan to see the menu and order</p></div>` }).join(' ')}`

export default function QrCodes() {
  const { table } = useLocalSearchParams<{ table?: string }>()
  const loaded = useLoad('/api/dine/qr')
  const { busy, act } = useAct()
  const wide = useWide()
  // On a test server the printed code would lead to an address that guests cannot open
  const local = !API_URL.startsWith('https://')
  const tables = ((loaded.data?.tables ?? []) as Row[]).filter((t) => !table || t._id === table)
  const reset = async (t: Row) => { if (await ask({ title: `Make a new QR for Table ${t.tableNumber}?`, text: 'The printed one stops working at once.', yes: 'Make a new one', danger: true })) act(async () => { await post('/api/dine/qr/reset', { tableId: t._id }); await changed() }, `Print the new QR for Table ${t.tableNumber}`) }
  return (
    <Screen back title='Table QR codes'>
      {loaded.data ? <FlatList key={String(wide)} data={tables} numColumns={wide ? 2 : 1} columnWrapperStyle={wide ? { gap: 12 } : undefined} keyExtractor={(t) => t._id} contentContainerStyle={{ padding: 16, gap: 12 }} ListEmptyComponent={<Empty>This table is switched off or does not exist.</Empty>}
        ListHeaderComponent={<View className='gap-2'>{local && <Text className='text-[14px] font-semibold text-[#8A5300]'>This app uses a test server. These codes only work in the same Wi-Fi.</Text>}{tables.length > 1 && <Button icon='print-outline' label={`Print all ${tables.length}`} busy={busy} onPress={() => { act(async () => { const fresh = await get('/api/dine/qr'); await print(cards(fresh.tables)) }) }} />}</View>}
        renderItem={({ item: t }) => { const { d, size } = shape(linkOf(t)); return <View style={{ flex: wide ? 0.5 : 1 }}><Card className='items-center'><Text className='text-[20px] font-extrabold text-brown'>Table {t.tableNumber}</Text><View accessible accessibilityRole='image' accessibilityLabel={`QR code of table ${t.tableNumber}`} className='my-3 bg-white'><Svg width={230} height={230} viewBox={`0 0 ${size} ${size}`}><Path d={d} fill='#000' /></Svg></View><View className='flex-row gap-2'><Button small icon='print-outline' label='Print' busy={busy} onPress={() => { act(() => print(cards([t]))) }} /><Button small kind='danger' label='New code' disabled={busy} onPress={() => reset(t)} /></View></Card></View> }} />
        : <View className='p-4'><Loaded from={loaded}>{() => null}</Loaded></View>}
    </Screen>
  )
}
