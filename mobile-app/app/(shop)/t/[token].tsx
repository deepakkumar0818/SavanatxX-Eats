import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { FlatList, KeyboardAvoidingView, RefreshControl, View } from 'react-native'
import { useQuery } from '@tanstack/react-query'
import { router, useIsFocused, useLocalSearchParams } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { categoryLabel, isSameCategory, uniqueCategories } from '@site/utils/category'
import { ApiError, type Row as Data } from '@/lib/api'
import { success, warn } from '@/lib/feel'
import { secure } from '@/lib/storage'
import { toast } from '@/ui/toast'
import { BillLines, cash, Total } from '@/shop/bill'
import { COLOR, confirmPaid } from '@/shop/checkout'
import { SPICE } from '@/shop/dish'
import { canPay, openPayment } from '@/shop/pay'
import { call, keepTable, newId, useKept, type Dish, type TableCart } from '@/shop/store'
import { Btn, Entry, go, K, Label, Loading, Logo, Photo, Popup, Problem, Row, T, Tap } from '@/shop/ui'

const STATUS: Record<string, string> = { New: 'Sent to kitchen', Accepted: 'Accepted by the kitchen', Cooking: 'Being cooked', Ready: 'Ready, coming to you', Served: 'Served', Cancelled: 'Cancelled' }
const NONE: TableCart['lines'] = []
type Line = TableCart['lines'][number]
const keyOf = (id: string, options: Line['options'], note: string) => JSON.stringify([id, options, note])
const priceOf = (d: Dish, options: Line['options']) => d.price + options.reduce((sum, { group, choice }) => sum + (Number(d.options?.find((g) => g.name === group)?.choices.find((c) => c.name === choice)?.price) || 0), 0)

const Step = ({ name, count, onChange }: { name: string; count: number; onChange: (n: number) => void }) => (
  <View style={{ flexDirection: 'row', alignItems: 'center', borderRadius: 8, backgroundColor: K.maroon }}><Tap label={`Remove one ${name}`} onPress={() => onChange(count - 1)} style={{ width: 38, height: 42, alignItems: 'center', justifyContent: 'center' }}><T s={20} c={K.white}>−</T></Tap><T w={600} c={K.white} center live style={{ minWidth: 22 }}>{count}</T><Tap label={`Add one more ${name}`} onPress={() => onChange(count + 1)} style={{ width: 38, height: 42, alignItems: 'center', justifyContent: 'center' }}><T s={20} c={K.white}>+</T></Tap></View>
)
const AddButton = ({ label, text = 'ADD', onPress }: { label: string; text?: string; onPress: () => void }) => <Tap label={label} onPress={onPress} style={{ width: 92, minHeight: 42, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#d9b3a0', borderRadius: 8, backgroundColor: K.white, boxShadow: '0 4px 16px rgba(0,0,0,.08)' }}><T w={700} c={K.maroon}>{text}</T></Tap>

/** Ordering at the table with the secret of its QR code. The server finds the table and its bill; no login is needed. */
export default function TableOrder() {
  const { token } = useLocalSearchParams<{ token: string }>()
  const { top, bottom } = useSafeAreaInsets()
  const focused = useIsFocused()
  const kept = useKept((s) => s.tables[token])
  const cart = kept?.lines ?? NONE
  const { data, error, refetch } = useQuery({ queryKey: ['table', token], queryFn: () => call(`/api/dine/table/${encodeURIComponent(token)}`), refetchInterval: focused ? 8000 : false, subscribed: focused, gcTime: 60000 })
  const offline = (error as ApiError | null)?.unanswered
  const [category, setCategory] = useState('All')
  const [search, setSearch] = useState('')
  const [veg, setVeg] = useState(false)
  const [choosing, setChoosing] = useState<Dish | null>(null)
  const [sheet, setSheet] = useState<'' | 'cart' | 'bill'>('')
  const [note, setNote] = useState('')
  const [phone, setPhone] = useState('')
  const [problem, setProblem] = useState('')
  const [busy, setBusy] = useState(false)
  const [ways, setWays] = useState(1)
  const [tip, setTip] = useState('')
  const [pulling, setPulling] = useState(false)
  const list = useRef<FlatList<Dish>>(null)
  const bill = data?.bill as Data | null | undefined
  useEffect(() => { secure.get('guest-phone').then((p) => setPhone(p ?? '')).catch(() => {}) }, [])

  // The bill we were looking at has been closed: show its receipt if it was paid
  const closing = useRef(false)
  const receipt = kept?.receipt ?? ''
  const checkClosed = useCallback(async () => {
    if (closing.current) return
    closing.current = true
    try {
      const { receipt: r } = await call(`/api/dine/receipt/${encodeURIComponent(receipt)}`)
      keepTable(token, { receipt: '' })
      if (r?.status === 'paid') { useKept.setState({ lastTable: token }); setSheet(''); router.push(`/receipt/${receipt}`) }
    } catch { /* asked again with the next refresh */ } finally { closing.current = false }
  }, [receipt, token])
  useEffect(() => {
    if (!data || !focused) return
    if (bill) { if (bill.receiptToken !== receipt) keepTable(token, { receipt: bill.receiptToken }) } else if (receipt) checkClosed()
  }, [data, bill, receipt, focused, token, checkClosed])

  const menu = useMemo(() => (data?.menu ?? []) as Dish[], [data])
  const wanted = search.trim().toLowerCase()
  const shown = menu.filter((d) => (category === 'All' || isSameCategory(d.category, category)) && (!veg || d.isVeg === true) && (!wanted || `${d.name} ${d.description}`.toLowerCase().includes(wanted)))
  const lines = cart.flatMap((line) => { const dish = menu.find((d) => d._id === line.id); return dish ? [{ ...line, dish, price: priceOf(dish, line.options) }] : [] })
  const count = lines.reduce((s, l) => s + l.quantity, 0)
  const total = lines.reduce((s, l) => s + l.quantity * l.price, 0)
  const countOf = (d: Dish) => cart.filter((l) => l.id === d._id).reduce((s, l) => s + l.quantity, 0)
  const say = (text: string) => { warn(); if (sheet) setProblem(text); else toast(text, 'bad') }
  // Every change makes a new order, so it gets a new key. The same key is only sent again for the same order.
  const save = (next: Line[]) => { setProblem(''); keepTable(token, { lines: next, requestId: newId() }) }
  const room = (d: Dish) => { const limit = Math.min(d.stock ?? 20, 20); if (countOf(d) < limit) return true; say(`Only ${limit} of ${d.name} can be ordered.`); return false }
  const add = (d: Dish, options: Line['options'] = [], wish = '') => {
    if (!room(d)) return
    const key = keyOf(d._id, options, wish)
    save(cart.some((l) => l.key === key) ? cart.map((l) => (l.key === key ? { ...l, quantity: l.quantity + 1 } : l)) : [...cart, { key, id: d._id, quantity: 1, options, note: wish }])
  }
  const change = (line: Line & { dish: Dish }, n: number) => { if (n > line.quantity && !room(line.dish)) return; save(n > 0 ? cart.map((l) => (l.key === line.key ? { ...l, quantity: n } : l)) : cart.filter((l) => l.key !== line.key)) }
  const run = async (work: () => Promise<void>) => {
    if (busy) return
    setBusy(true); setProblem('')
    try { await work() } catch (e) { say((e as Error).message); refetch() } finally { setBusy(false) }
  }
  const order = () => run(async () => {
    const requestId = kept?.requestId || newId()
    if (!kept?.requestId) keepTable(token, { requestId })
    const { order: sent } = await call('/api/dine/order', { token, note, phone, requestId, items: lines.map(({ id, quantity, options, note: wish }) => ({ id, quantity, options, note: wish })) }, 30000)
    keepTable(token, { lines: [], requestId: '' })
    if (phone) await secure.set('guest-phone', phone)
    setNote(''); setSheet(''); success()
    toast(`Order sent! Ready in about ${sent.readyInMinutes} minutes.`)
    list.current?.scrollToOffset({ offset: 0, animated: true })
    refetch()
  })
  const waiter = (reason: 'help' | 'bill') => run(async () => { await call('/api/dine/call-waiter', { token, reason }); setSheet(''); success(); toast(reason === 'bill' ? 'We are bringing your bill.' : 'Our staff are on the way.'); refetch() })
  const pay = () => run(async () => {
    await canPay()
    const started = await call('/api/dine/pay', { token, ways, tip: Number(tip) || 0, phone })
    setSheet('') // the open sheet would cover the payment window
    const paid = await openPayment({ key: started.key, order_id: started.order.id, amount: started.order.amount, currency: started.order.currency, name: 'The Coterie House', description: `Table ${started.tableNumber}`, prefill: { contact: phone }, theme: { color: COLOR } })
    if (!paid) { toast('Payment was cancelled. Nothing was paid.', 'bad'); return }
    try { await confirmPaid('/api/dine/pay/verify', paid); success(); toast('Payment received. Thank you!'); setWays(1); setTip('') } catch (e) { toast((e as ApiError).unanswered ? 'We are still waiting for the confirmation. Your bill changes as soon as it arrives.' : (e as Error).message, 'bad') }
    refetch()
  })

  if (!data) return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14, padding: 24, backgroundColor: K.white }}>
      {error ? <><T head serif s={28} center>{offline ? 'No connection' : 'Table not found'}</T><T c={K.soft} center>{offline ? 'Trying again. Our staff can also take your order.' : (error as Error).message}</T><Btn label={offline ? 'Try again' : 'Scan again'} onPress={() => { if (offline) refetch(); else router.replace('/scan') }} style={{ alignSelf: 'center' }} /><Btn kind='outline' label='Home' onPress={() => go('/')} style={{ alignSelf: 'center' }} /></> : <Loading text='Loading menu…' />}
    </View>
  )
  const { table, waiterCalled } = data
  const share = bill ? (ways === 1 ? bill.remaining : Math.min(Math.ceil(bill.total / ways), bill.remaining)) : 0
  const payable = share + (Number(tip) || 0)
  const chip = (label: string, on: boolean, onPress: () => void) => <Tap key={label} label={label} on={on} onPress={onPress} style={{ minHeight: 40, justifyContent: 'center', paddingHorizontal: 16, borderWidth: 1, borderColor: on ? K.maroon : '#d8d8d8', borderRadius: 999, backgroundColor: on ? K.maroon : K.white }}><T s={14} c={on ? K.white : K.ink}>{label}</T></Tap>
  const round = (label: string, onPress: () => void, off: boolean, red?: boolean) => <Tap label={label} disabled={off} onPress={onPress} style={{ minHeight: 42, justifyContent: 'center', paddingHorizontal: 14, borderWidth: 1, borderColor: red ? K.maroon : '#d0d0d0', borderRadius: 999, backgroundColor: red ? K.maroon : K.white }}><T s={14} w={500} c={red ? K.white : K.ink}>{label}</T></Tap>
  return (
    <KeyboardAvoidingView behavior='padding' style={{ flex: 1, paddingTop: top, backgroundColor: K.white }}>
      <FlatList ref={list} data={shown} keyExtractor={(d) => d._id} keyboardShouldPersistTaps='handled' stickyHeaderIndices={[]} contentContainerStyle={{ width: '100%', maxWidth: 640, alignSelf: 'center', paddingHorizontal: 16, paddingBottom: bottom + 110 }}
        refreshControl={<RefreshControl refreshing={pulling} colors={[K.maroon]} tintColor={K.maroon} onRefresh={() => { setPulling(true); refetch().finally(() => setPulling(false)) }} />}
        ListHeaderComponent={<View style={{ gap: 12, paddingVertical: 14 }}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
            <Tap role='link' label='The Coterie House, home' onPress={() => go('/')} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}><Logo height={54} /><T head s={24} w={600}>Table {table.number}</T></Tap>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{round(waiterCalled ? '✓ Waiter called' : '🔔 Call waiter', () => { waiter('help') }, busy || waiterCalled)}{bill && bill.remaining > 0 && round(`Bill ${cash(bill.remaining)}`, () => { setProblem(''); setSheet('bill') }, false, true)}</View>
          </View>
          {error ? <View style={{ padding: 11, borderRadius: 8, backgroundColor: '#fff4e0' }}><T s={14} c='#7a4b00' live>{offline ? 'No connection. Trying again…' : (error as Error).message}</T></View> : null}
          {bill?.orders.map((o: Data) => { const [line, back] = o.status === 'Ready' ? [K.green, '#edf7ee'] : ['Served', 'Cancelled'].includes(o.status) ? ['#bbb', '#f5f5f5'] : ['#b26a00', '#fff8ec']; return <View key={o._id} style={{ paddingVertical: 10, paddingHorizontal: 12, borderLeftWidth: 4, borderLeftColor: line, borderRadius: 8, backgroundColor: back }}><T s={14} live><T s={14} w={700}>{STATUS[o.status]}</T>{['New', 'Accepted', 'Cooking'].includes(o.status) ? ` · about ${o.readyInMinutes} min from order` : ''}</T><T s={14} c='#4a4a4a'>{o.items.map((i: Data) => `${i.quantity} × ${i.name}${i.options ? ` (${i.options})` : ''}`).join(', ')}</T></View> })}
          <FlatList horizontal showsHorizontalScrollIndicator={false} data={['All', ...(uniqueCategories(menu) as string[])]} keyExtractor={(c) => c} extraData={category} style={{ marginHorizontal: -16 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }} renderItem={({ item: c }) => chip(c === 'All' ? c : categoryLabel(c), category === c, () => setCategory(c))} />
          <View style={{ flexDirection: 'row', gap: 8 }}><Entry label='Search the menu' placeholder='Search the menu' value={search} onChange={setSearch} style={{ flex: 1, minHeight: 46, borderRadius: 8, borderColor: '#c8c8c8' }} /><Tap label='Veg only' on={veg} onPress={() => setVeg(!veg)} style={{ minHeight: 46, justifyContent: 'center', paddingHorizontal: 14, borderWidth: 1, borderColor: '#1c7a2e', borderRadius: 8, backgroundColor: veg ? '#1c7a2e' : K.white }}><T s={15} w={600} c={veg ? K.white : '#1c7a2e'}>Veg only</T></Tap></View>
        </View>}
        ListEmptyComponent={<T c='#5c5c5c' center style={{ padding: 30 }}>{menu.length ? 'No dish found.' : 'Nothing is available right now. Please ask our staff.'}</T>}
        renderItem={({ item: d }) => { const line = lines.find((l) => l.id === d._id); const n = countOf(d); return (
          <View style={{ flexDirection: 'row', gap: 16, paddingTop: 18, paddingBottom: 28, borderBottomWidth: 1, borderBottomColor: K.border }}>
            <View style={{ flex: 1 }}>
              <T s={17} w={600}>{d.name}</T><T w={600}>{cash(d.price)}</T><T s={14} c='#4a4a4a' lines={2} style={{ marginVertical: 4 }}>{d.description}</T>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>{SPICE[d.spice] && <View style={{ paddingVertical: 2, paddingHorizontal: 8, borderRadius: 999, backgroundColor: ['medium', 'hot'].includes(d.spice) ? K.cream : '#f5f5f5' }}><T s={12} c={['medium', 'hot'].includes(d.spice) ? K.maroon : K.ink}>{SPICE[d.spice]}</T></View>}{d.stock !== null && d.stock <= 5 && <View style={{ paddingVertical: 2, paddingHorizontal: 8, borderRadius: 999, backgroundColor: '#fff4e0' }}><T s={12} c='#7a4b00'>Only {d.stock} left</T></View>}</View>
              <T s={12} c='#5c5c5c' style={{ marginTop: 6 }}>{d.allergens?.length ? `Contains: ${d.allergens.join(', ')}` : 'Allergens not listed. Ask our staff.'}</T>
            </View>
            <View style={{ width: 118, alignItems: 'center' }}><Photo src={d.image} width={300} alt={d.name} style={{ width: 118, height: 110, borderRadius: 12 }} /><View style={{ marginTop: -26 }}>{d.options?.length ? <AddButton label={`Add ${d.name}`} text={`ADD${n ? ` (${n})` : ''}`} onPress={() => setChoosing(d)} /> : line ? <Step name={d.name} count={n} onChange={(x) => change(line, line.quantity + x - n)} /> : <AddButton label={`Add ${d.name}`} onPress={() => add(d)} />}</View></View>
          </View>
        ) }} />
      {count > 0 && <Tap label={`View order, ${count} ${count === 1 ? 'dish' : 'dishes'}`} onPress={() => { setProblem(''); setSheet('cart') }} style={{ position: 'absolute', left: 12, right: 12, bottom: bottom + 12, maxWidth: 608, alignSelf: 'center', flexDirection: 'row', justifyContent: 'space-between', gap: 12, padding: 17, borderRadius: 12, backgroundColor: K.maroon, boxShadow: '0 8px 32px rgba(0,0,0,.2)' }}><T c={K.white}>{count} {count === 1 ? 'dish' : 'dishes'} · {cash(total)}</T><T w={700} c={K.white}>View order →</T></Tap>}
      {choosing && <DishSheet dish={choosing} onClose={() => setChoosing(null)} onAdd={(options, wish) => { add(choosing, options, wish); setChoosing(null) }} />}
      {sheet === 'cart' && <Popup sheet title={`Order for Table ${table.number}`} onClose={() => setSheet('')}>
        <View style={{ gap: 14 }}>
          {cart.length > lines.length && <View style={{ padding: 11, borderRadius: 8, backgroundColor: '#fff4e0' }}><T s={14} c='#7a4b00'>A dish you picked just sold out and was removed.</T></View>}
          {!lines.length && <T>Your order is empty.</T>}
          {lines.map((l) => <View key={l.key} style={{ gap: 6 }}><View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}><View style={{ flex: 1 }}><T>{l.dish.name}</T><T s={13} c='#4a4a4a'>{[...l.options.map((o) => o.choice), cash(l.price * l.quantity)].join(' · ')}</T></View><Step name={l.dish.name} count={l.quantity} onChange={(n) => change(l, n)} /></View><Entry label={`Wish for ${l.dish.name}`} placeholder='Wish for this dish' max={200} value={l.note} onChange={(wish) => save(cart.map((x) => (x.key === l.key ? { ...x, note: wish } : x)))} style={{ minHeight: 44, borderRadius: 8 }} /></View>)}
          <View><Label>Note for the kitchen</Label><Entry label='Note for the kitchen' type='area' rows={2} max={300} placeholder='For example: no onions' value={note} onChange={setNote} /></View>
          <View><Label>WhatsApp number (optional)</Label><Entry label='WhatsApp number (optional)' type='tel' placeholder='98765 43210' value={phone} onChange={setPhone} /><T s={13} c='#5c5c5c' style={{ marginTop: 4 }}>Used for your order confirmation, receipt and one question about your meal.</T></View>
          {problem ? <Problem>{problem}</Problem> : null}
          <Btn square label={`Send to kitchen · ${cash(total)}`} busy={busy} disabled={!lines.length} onPress={() => { order() }} style={{ alignSelf: 'stretch' }} />
        </View>
      </Popup>}
      {sheet === 'bill' && bill && <Popup sheet title={`Bill for Table ${table.number}`} onClose={() => setSheet('')}>
        {bill.orders.filter((o: Data) => o.status !== 'Cancelled').flatMap((o: Data) => o.items.map((i: Data, n: number) => <Row key={o._id + n} left={`${i.quantity} × ${i.name}${i.options ? ` (${i.options})` : ''}`} right={cash(i.price * i.quantity)} />))}
        <BillLines bill={bill} /><Total left='Total' right={bill.total} />
        {bill.paid > 0 && <><Row left='Already paid' right={`−${cash(bill.paid)}`} /><Total left='Left to pay' right={bill.remaining} /></>}
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 14 }}><T>Split equally</T><Step name='person' count={ways} onChange={(n) => setWays(Math.min(Math.max(n, 1), 20))} /></View>
        <View style={{ gap: 8, marginTop: 14 }}><T>Tip</T><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>{[0, 20, 50, 100].map((n) => { const on = (Number(tip) || 0) === n; return <Tap key={n} label={n ? `Tip ₹${n}` : 'No tip'} on={on} onPress={() => setTip(n ? String(n) : '')} style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 14, borderWidth: 1, borderColor: '#c8c8c8', borderRadius: 8, backgroundColor: on ? K.ink : K.white }}><T s={15} c={on ? K.white : K.ink}>{n ? `₹${n}` : 'None'}</T></Tap> })}<Entry label='Other tip amount' type='number' placeholder='Other' max={5} value={tip} onChange={(x) => setTip(x.replace(/\D/g, ''))} style={{ width: 90, minHeight: 44, borderRadius: 8 }} /></View></View>
        {problem ? <Problem style={{ marginTop: 12 }}>{problem}</Problem> : null}
        <Btn square label={`Pay ${cash(payable)}${ways > 1 ? ' (your share)' : ''}`} busy={busy} disabled={payable <= 0} onPress={() => { pay() }} style={{ alignSelf: 'stretch', marginTop: 16 }} />
        <T s={13} c='#5c5c5c' center style={{ marginVertical: 8 }}>UPI or card, on this phone.</T>
        <Btn square kind='outline' label={waiterCalled ? '✓ Our staff are coming' : 'Pay in cash: ask for the bill'} disabled={busy || waiterCalled} onPress={() => { waiter('bill') }} style={{ alignSelf: 'stretch' }} />
      </Popup>}
    </KeyboardAvoidingView>
  )
}

/** Sizes, extras and a wish for one dish. */
function DishSheet({ dish, onAdd, onClose }: { dish: Dish; onAdd: (options: Line['options'], note: string) => void; onClose: () => void }) {
  const [picked, setPicked] = useState<Record<string, string[]>>({})
  const [note, setNote] = useState('')
  const groups = dish.options ?? []
  const missing = groups.find((g) => g.required && !picked[g.name]?.length)
  const options = groups.flatMap((g) => (picked[g.name] ?? []).map((choice) => ({ group: g.name, choice })))
  const choose = (g: (typeof groups)[number], name: string) => setPicked((all) => {
    const now = all[g.name] ?? []
    if (g.max === 1) return { ...all, [g.name]: now.includes(name) && !g.required ? [] : [name] }
    return { ...all, [g.name]: now.includes(name) ? now.filter((n) => n !== name) : now.length < g.max ? [...now, name] : now }
  })
  return (
    <Popup sheet title={dish.name} onClose={onClose}>
      <View style={{ gap: 16 }}>
        {groups.map((g) => <View key={g.name}><T w={600} style={{ marginBottom: 8 }}>{g.name} <T s={13} c='#5c5c5c'>{g.required ? 'please choose' : g.max > 1 ? `up to ${g.max}` : 'optional'}</T></T><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{g.choices.map((c) => { const on = (picked[g.name] ?? []).includes(c.name); return <Tap key={c.name} role={g.max === 1 ? 'radio' : 'checkbox'} label={c.name} on={on} onPress={() => choose(g, c.name)} style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 14, borderWidth: 1, borderColor: on ? K.maroon : '#c8c8c8', borderRadius: 8, backgroundColor: on ? K.maroon : K.white }}><T s={15} c={on ? K.white : K.ink}>{c.name}{Number(c.price) > 0 ? ` +${cash(c.price)}` : ''}</T></Tap> })}</View></View>)}
        <View><Label>Anything we should know?</Label><Entry label='Anything we should know?' max={200} placeholder='For example: less spicy' value={note} onChange={setNote} /></View>
        <Btn square label={missing ? `Choose ${missing.name}` : `Add · ${cash(priceOf(dish, options))}`} disabled={Boolean(missing)} onPress={() => onAdd(options, note.trim())} style={{ alignSelf: 'stretch' }} />
      </View>
    </Popup>
  )
}
