import { useState } from 'react'
import { KeyboardAvoidingView, ScrollView, View } from 'react-native'
import { useQuery } from '@tanstack/react-query'
import { router, useIsFocused, useLocalSearchParams } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import type { Row as Data } from '@/lib/api'
import { success } from '@/lib/feel'
import { toast } from '@/ui/toast'
import { BillLines, cash, Total } from '@/shop/bill'
import { PaperButtons, receiptHtml } from '@/shop/invoice'
import { visit } from '@/shop/shell'
import { call, useKept } from '@/shop/store'
import { Btn, card, Entry, go, K, Loading, Logo, Row, T, Tap } from '@/shop/ui'

const PAID_BY: Record<string, string> = { cash: 'in cash', upi: 'by UPI', card: 'by card', aggregator: 'by the delivery app' }
const Stars = ({ label, value, onChange, small }: { label: string; value: number; onChange: (n: number) => void; small?: boolean }) => (
  <View style={small ? { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' } : { alignItems: 'center' }}><T s={small ? 16 : 20} w={600}>{label}</T><View style={{ flexDirection: 'row' }}>{[1, 2, 3, 4, 5].map((n) => <Tap key={n} role='radio' label={`${label} ${n} of 5`} on={n === value} onPress={() => onChange(n)} style={{ minWidth: small ? 34 : 48, minHeight: 46, alignItems: 'center', justifyContent: 'center' }}><T s={small ? 28 : 42} lh={small ? 34 : 48} c={n <= value ? '#e09b00' : '#c4c4c4'}>★</T></Tap>)}</View></View>
)

export default function Receipt() {
  const { receiptToken } = useLocalSearchParams<{ receiptToken: string }>()
  const { top, bottom } = useSafeAreaInsets()
  const table = useKept((s) => s.lastTable)
  const focused = useIsFocused()
  // A bill that is still open changes while others pay
  const { data, error, refetch } = useQuery({ queryKey: ['receipt', receiptToken], queryFn: () => call<{ receipt: Data }>(`/api/dine/receipt/${encodeURIComponent(receiptToken)}`), subscribed: focused, gcTime: 60000, refetchInterval: (q) => (focused && q.state.data?.receipt.status === 'open' ? 10000 : false) })
  const [stars, setStars] = useState(0)
  const [food, setFood] = useState(0)
  const [service, setService] = useState(0)
  const [comment, setComment] = useState('')
  const [busy, setBusy] = useState(false)
  const [google, setGoogle] = useState('')
  const r = data?.receipt
  const rate = async () => {
    setBusy(true)
    try { const answer = await call('/api/dine/rate', { receiptToken, rating: stars, comment, foodRating: food || undefined, serviceRating: service || undefined }); success(); setGoogle(answer.googleReviewUrl ?? ''); await refetch() } catch (e) { toast((e as Error).message, 'bad') }
    setBusy(false)
  }
  const place = r && (r.tableNumber ? `Table ${r.tableNumber}` : `Order ${r.orderNumber}`)
  const review = google || r?.googleReviewUrl
  return (
    <KeyboardAvoidingView behavior='padding' style={{ flex: 1, backgroundColor: '#f5f5f5' }}>
      <ScrollView keyboardShouldPersistTaps='handled' contentContainerStyle={{ alignItems: 'center', gap: 16, paddingTop: top + 20, paddingBottom: bottom + 24, paddingHorizontal: 16 }}>
        {!r ? (error ? <View style={{ alignItems: 'center', gap: 16, paddingVertical: 80 }}><T center>{(error as Error).message}</T><Btn label='Try again' onPress={() => { refetch() }} /><Btn kind='outline' label='Home' onPress={() => go('/')} /></View> : <Loading text='Loading receipt…' />) : <>
          <View style={[card, { width: '100%', maxWidth: 440, padding: 22, borderRadius: 16 }]}>
            <Logo height={86} />
            <T head s={26} w={600} style={{ marginTop: 12 }}>{r.status === 'paid' ? 'Paid. Thank you!' : r.status === 'void' ? 'This order was cancelled' : place}</T>
            <T c='#4a4a4a' style={{ marginBottom: 14 }}>{place}{r.paidAt ? ` · ${new Date(r.paidAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' })}` : ''}</T>
            {r.invoiceNumber ? <View style={{ marginBottom: 12 }}><T s={14} w={700}>{r.invoiceDetails.gstin ? 'Tax invoice' : 'Invoice'} {r.invoiceNumber}</T>{[r.invoiceDetails.name, r.invoiceDetails.address, r.invoiceDetails.gstin && `GSTIN ${r.invoiceDetails.gstin}`, r.invoiceDetails.fssai && `FSSAI ${r.invoiceDetails.fssai}`].filter(Boolean).map((x) => <T key={x} s={14} c='#4a4a4a'>{x}</T>)}</View> : null}
            {r.orders.flatMap((o: Data) => o.items.map((i: Data, n: number) => <Row key={o._id + n} left={`${i.quantity} × ${i.name}${i.options ? ` (${i.options})` : ''}`} right={cash(i.price * i.quantity)} />))}
            <BillLines bill={r} /><Total left='Total' right={r.total} />
            {r.payments.map((p: Data, n: number) => <Row key={n} s={14} color='#4a4a4a' left={`Paid ${PAID_BY[p.method] ?? 'online'}${p.tip > 0 ? ` (+ ${cash(p.tip)} tip)` : ''}`} right={cash(p.amount + p.tip)} />)}
            {r.refunded > 0 && <Row s={14} color='#4a4a4a' left='Given back' right={`−${cash(r.refunded)}`} />}
            {r.status === 'open' && r.remaining > 0 && <Total left='Left to pay' right={r.remaining} />}
            <PaperButtons html={() => receiptHtml(r)} name={`Receipt-${r.invoiceNumber || r.orderNumber || 'table'}`} />
          </View>
          {r.status === 'paid' && <View style={[card, { width: '100%', maxWidth: 440, gap: 12, padding: 22, borderRadius: 16 }]}>
            {r.rating ? <><T head s={20} w={600} center>Thank you for your rating!</T>{r.rating <= 3 && <T center>We are sorry it was not perfect. The owner has been told.</T>}{review ? <Btn square label='Share it on Google' onPress={() => visit(review)} style={{ alignSelf: 'stretch' }} /> : null}</> : <>
              <Stars label='How was your visit?' value={stars} onChange={setStars} />
              {stars > 0 && <><Stars small label='Food' value={food} onChange={setFood} /><Stars small label='Service' value={service} onChange={setService} /><Entry label='Comment (optional)' type='area' rows={3} max={500} placeholder={stars <= 3 ? 'What went wrong? Only the owner sees this.' : 'Anything to add? (optional)'} value={comment} onChange={setComment} /><Btn square label='Send' busy={busy} onPress={() => { rate() }} style={{ alignSelf: 'stretch' }} /></>}
            </>}
          </View>}
          {table ? <T onPress={() => router.replace(`/t/${table}`)} style={{ padding: 10, textDecorationLine: 'underline' }}>Order something else</T> : null}
          <T onPress={() => go('/')} style={{ padding: 10, textDecorationLine: 'underline' }}>Home</T>
        </>}
      </ScrollView>
    </KeyboardAvoidingView>
  )
}
