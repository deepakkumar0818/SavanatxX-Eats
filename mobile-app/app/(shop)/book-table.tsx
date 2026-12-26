import { useEffect, useRef, useState } from 'react'
import { View, type ScrollViewInstance } from 'react-native'
import { zodResolver } from '@hookform/resolvers/zod'
import { useQuery } from '@tanstack/react-query'
import { useLocalSearchParams } from 'expo-router'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { openingHours, restaurant } from '@site/config/restaurant'
import { categoryLabel, isSameCategory, uniqueCategories } from '@site/utils/category'
import { rupees } from '@site/utils/money'
import { localToday, TIME_SLOTS } from '@site/utils/timeSlots'
import { ApiError, type Row as Data } from '@/lib/api'
import { success, warn } from '@/lib/feel'
import { secure } from '@/lib/storage'
import { COLOR, confirmPaid } from '@/shop/checkout'
import { isAvailable } from '@/shop/dish'
import { openPayment } from '@/shop/pay'
import { Page } from '@/shop/shell'
import { call, useMenu, useShop } from '@/shop/store'
import { Btn, card, Counter, Field, G, gradient, Icon, K, Photo, Pill, Pills, Problem, Row, Section, T, Tap, useWide } from '@/shop/ui'

const PLACE: Record<string, string> = { indoor: '🏠', outdoor: '🌳', balcony: '🌅', private: '🚪', rooftop: '🌃' }
const icon = (t: Data) => PLACE[t.location] ?? '🪑'
const OCCASIONS: [string, string][] = [['', 'No occasion'], ...['Birthday', 'Anniversary', 'Date Night', 'Business Meal', 'Family Gathering', 'Celebration', 'Other'].map((o): [string, string] => [o, o])]
const GUESTS: [string, string][] = [...[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n): [string, string] => [String(n), `${n} ${n === 1 ? 'Guest' : 'Guests'}`]), ['10+', '10+ Guests']]
const SCHEMA = z.object({ name: z.string().trim().min(1, 'Please enter your name').max(100), phone: z.string().trim().refine((v) => v.replace(/\D/g, '').length >= 10, 'Please check the phone number'), email: z.string().trim().pipe(z.email('Please check the email address')), date: z.string().min(1, 'Please choose a date'), time: z.string().min(1, 'Please choose a time'), guests: z.string(), occasion: z.string(), specialRequests: z.string() })
type Form = z.infer<typeof SCHEMA>
const EMPTY: Form = { name: '', phone: '', email: '', date: '', time: '', guests: '2', occasion: '', specialRequests: '' }
const long = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-IN', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' })
type Done = { id: string; food: boolean; paid: string; waiting: boolean; problem: string }

export default function BookTable() {
  const asked = useLocalSearchParams<{ date?: string; time?: string; guests?: string }>()
  const user = useShop((s) => s.user)
  const { menu } = useMenu()
  const { inner, cols } = useWide()
  const scroll = useRef<ScrollViewInstance>(null)
  const [step, setStep] = useState(1)
  const [table, setTable] = useState('')
  const [wants, setWants] = useState(false)
  const [food, setFood] = useState<Record<string, number>>({})
  const [kind, setKind] = useState('All')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState<Done | null>(null)
  const { control, handleSubmit, watch, reset, setValue, getValues } = useForm<Form>({ defaultValues: { ...EMPTY, date: asked.date ?? '', time: asked.time ?? '', guests: asked.guests ?? '2' }, resolver: zodResolver(SCHEMA) })
  const v = watch()
  useEffect(() => { for (const key of ['date', 'time', 'guests'] as const) if (asked[key]) setValue(key, asked[key]) }, [asked.date, asked.time, asked.guests, setValue])
  useEffect(() => { if (user && !getValues('name')) { setValue('name', user.name); setValue('email', user.email) } }, [user, setValue, getValues])
  const free = useQuery({ queryKey: ['mine', 'tables', v.date, v.time, v.guests], enabled: Boolean(v.date && v.time), staleTime: 15000, queryFn: () => call<{ data: Data[] }>(`/api/table/available?date=${v.date}&time=${encodeURIComponent(v.time)}&guests=${encodeURIComponent(v.guests)}`) })
  const tables = free.data?.data ?? []
  // The first free table is suggested, as on the website
  const chosen = tables.find((t) => t._id === table) ?? tables[0]
  const picked = wants ? menu.filter((d) => food[d._id] > 0) : []
  const sum = picked.reduce((s, d) => s + d.price * food[d._id], 0)
  const count = picked.reduce((s, d) => s + food[d._id], 0)
  const turn = (to: number) => { setStep(to); setError(''); scroll.current?.scrollTo({ y: 0, animated: false }) }
  const many = cols(1, 2, 3)

  const pay = async (id: string): Promise<Done> => {
    const known = { id, food: true, paid: '', waiting: false, problem: '' }
    try {
      const { order, key } = await call('/api/booking/payment/create', { bookingId: id })
      const paid = await openPayment({ key, order_id: order.id, amount: order.amount, currency: order.currency, name: 'The Coterie House', description: `Pre-Order Payment for Booking #${id.slice(-8).toUpperCase()}`, prefill: { name: v.name, email: v.email, contact: v.phone }, theme: { color: COLOR } })
      if (!paid) return { ...known, problem: 'Payment was cancelled. Your booking is saved but payment is pending.' }
      try { await confirmPaid('/api/booking/payment/verify', paid); return { ...known, paid: paid.razorpay_payment_id } } catch (e) { return { ...known, waiting: (e as ApiError).unanswered, problem: (e as ApiError).unanswered ? 'We are still waiting for the confirmation of your payment. You can check it in My Bookings.' : `We could not confirm your payment. Please contact us with payment ID ${paid.razorpay_payment_id}.` } }
    } catch (e) { return { ...known, problem: `${(e as Error).message} Your booking is saved, and you can pay at the restaurant.` } }
  }
  const book = handleSubmit(async (values) => {
    if (busy) return
    setBusy(true); setError('')
    try {
      const { bookingId, hasPreOrder } = await call('/api/booking/create', { ...values, tableId: chosen?._id ?? null, tableNumber: chosen?.tableNumber ?? '', tableName: chosen?.tableName ?? '', preOrderedItems: picked.map((d) => ({ _id: d._id, name: d.name, price: d.price, quantity: food[d._id], image: d.image })), preOrderTotal: sum }, 30000)
      await secure.set('booking-contact', JSON.stringify({ email: values.email, phone: values.phone }))
      setDone(hasPreOrder && sum > 0 ? await pay(bookingId) : { id: bookingId, food: false, paid: '', waiting: false, problem: '' })
      success(); scroll.current?.scrollTo({ y: 0, animated: false })
    } catch (e) {
      warn()
      // Nobody knows if it was saved, and a second try could book a second table
      setError((e as ApiError).unanswered ? 'We got no answer from the restaurant. Please look in My Bookings before you try again: your table may be booked already.' : (e as Error).message)
      free.refetch()
    }
    setBusy(false)
  }, () => { turn(1); setError('Please check the marked fields.') })

  const lines = picked.map((d) => <Row key={d._id} left={`${d.name}  ×${food[d._id]}`} right={rupees(d.price * food[d._id])} />)
  const facts: [string, string][] = ([['Name', v.name], ['Email', v.email], ['Phone', v.phone], ['Date', v.date && long(v.date)], ['Time', v.time], ['Guests', v.guests], ['Table', chosen ? `${icon(chosen)} Table ${chosen.tableNumber}${chosen.tableName ? ` - ${chosen.tableName}` : ''}, ${chosen.capacity} seats` : ''], ['Occasion', v.occasion], ['Special Requests', v.specialRequests]] as [string, string][]).filter(([, x]) => x)

  if (done) return (
    <Page scroll={scroll}>
      <Section top={28} style={{ maxWidth: 640 }}>
        <View style={[card, { gap: 14, padding: 24 }]}>
          <View style={{ width: 76, height: 76, alignSelf: 'center', alignItems: 'center', justifyContent: 'center', borderRadius: 38, backgroundColor: K.green }}><Icon name='check' size={38} color={K.white} /></View>
          <T head serif s={27} center>We have your reservation!</T><T center c={K.soft}>Thank you, {v.name}! Our team will confirm it shortly.</T>
          <View style={{ alignItems: 'center', padding: 14, borderRadius: 12, backgroundColor: K.cream }}><T s={13} c={K.muted}>Booking ID</T><T s={20} w={700} c={K.maroon}>#{done.id.slice(-8).toUpperCase()}</T></View>
          {facts.filter(([a]) => !['Name', 'Email', 'Phone', 'Special Requests'].includes(a)).map(([a, b]) => <Row key={a} left={a} right={b} />)}
          {done.food && <View style={{ padding: 16, borderRadius: 14, backgroundColor: '#fafafa' }}><T w={600} style={{ marginBottom: 6 }}>🍽️ Pre-Ordered Food</T>{lines}<Row bold left='Food Total' right={rupees(sum)} /><View style={[{ marginTop: 10, padding: 12, borderRadius: 10, backgroundColor: '#fff3e0' }, gradient(done.paid ? G.good : G.wait)]}><T w={600} c={done.paid ? K.green : '#a3480b'}>{done.paid ? '✅ Payment Successful' : '⏳ Payment Pending'}</T><T s={13} c={K.soft}>{done.paid ? `ID: ${done.paid}` : done.waiting ? 'We will confirm it as soon as it arrives.' : 'Please pay at the restaurant'}</T></View></View>}
          {done.problem ? <Problem>{done.problem}</Problem> : null}
          <View style={{ alignSelf: 'center', paddingVertical: 6, paddingHorizontal: 16, borderRadius: 999, backgroundColor: '#fff3e0' }}><T s={14} w={600} c='#a3480b'>⏳ Pending Confirmation</T></View>
          <Btn square label='My Bookings' to='/my-bookings' style={{ alignSelf: 'stretch' }} />
          <Btn square kind='outline' label='Make Another Reservation' style={{ alignSelf: 'stretch' }} onPress={() => { reset(EMPTY); setDone(null); setFood({}); setWants(false); setTable(''); turn(1) }} />
        </View>
      </Section>
    </Page>
  )
  return (
    <Page scroll={scroll}>
      <Section top={12} style={{ maxWidth: 860, gap: 22 }}>
        <View style={[{ gap: 8, paddingVertical: 38, paddingHorizontal: 18, borderRadius: 16, backgroundColor: K.dark }, gradient(G.dark)]}><T head serif s={26} c={K.white} center>Reserve Your Table</T><T s={14} c={K.white} center>Book a table and pre-order your favorite dishes</T></View>
        <View accessible accessibilityLabel={`Step ${step} of 3`} style={{ flexDirection: 'row', justifyContent: 'center', gap: 12 }}>{[1, 2, 3].map((n) => <View key={n} style={{ width: 34, height: 34, alignItems: 'center', justifyContent: 'center', borderRadius: 17, backgroundColor: step >= n ? K.maroon : '#ececec' }}><T s={14} w={600} c={step >= n ? K.white : '#a5a5a5'}>{n}</T></View>)}</View>
        {step === 1 && <View style={[card, { overflow: 'hidden' }]}>
          <View style={{ gap: 14, padding: 20, backgroundColor: K.cream }}>
            <T head serif s={26}>Dine With Us</T><T s={14} c={K.muted}>Experience exceptional cuisine in an elegant atmosphere. Our team is ready to make your visit memorable.</T>
            {([['🕐', 'Opening Hours', openingHours()], ['📍', 'Location', restaurant.address], ['📞', 'Contact', [restaurant.phone, restaurant.email]]] as [string, string, string[]][]).map(([e, title, text]) => <View key={title} style={[card, { flexDirection: 'row', gap: 16, padding: 14, borderRadius: 12 }]}><T s={24}>{e}</T><View style={{ flex: 1 }}><T s={15} w={600}>{title}</T>{text.map((l) => <T key={l} s={13} c={K.muted}>{l}</T>)}</View></View>)}
            <View style={{ gap: 6 }}>{['Free Parking', 'Wheelchair Accessible', 'Private Dining Available', 'Pre-Order Your Food'].map((f) => <T key={f} s={14} c={K.soft}><T s={14} c={K.green}>✓</T>  {f}</T>)}</View>
          </View>
          <View style={{ gap: 16, padding: 20 }}>
            <T head s={20} w={600}>Step 1: Reservation Details</T>
            {error ? <Problem>{error}</Problem> : null}
            <Field control={control} name='name' label='Full Name *' auto='name' max={100} />
            <Field control={control} name='phone' label='Phone Number *' type='tel' />
            <Field control={control} name='email' label='Email Address *' type='email' />
            <Field control={control} name='date' label='Date *' type='date' min={localToday()} />
            <Field control={control} name='time' label='Time *' options={TIME_SLOTS} placeholder='Select Time' />
            <Field control={control} name='guests' label='Number of Guests *' options={GUESTS} />
            <Field control={control} name='occasion' label='Occasion (Optional)' options={OCCASIONS} placeholder='Select Occasion' />
            {v.date && v.time ? <View style={{ gap: 12 }}>
              <T w={600}>🪑 Select Your Table</T>
              {free.isPending ? <T c={K.muted}>Loading tables...</T> : free.error ? <Problem>{(free.error as Error).message}</Problem> : !tables.length ? <View style={{ alignItems: 'center', gap: 4, padding: 18, borderRadius: 14, backgroundColor: K.cream }}><T s={26}>😔</T><T center>No tables available for {v.guests} guests at {v.time}.</T><T s={14} c={K.muted}>Try a different time or date.</T></View>
                : tables.map((t) => { const on = chosen?._id === t._id; return <Tap key={t._id} role='radio' label={`Table ${t.tableNumber}, ${t.capacity} seats`} on={on} onPress={() => setTable(t._id)} style={{ gap: 4, padding: 14, borderWidth: 2, borderColor: on ? K.maroon : K.border, borderRadius: 14, backgroundColor: on ? K.cream : K.white }}><View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}><T s={22}>{icon(t)}</T><View style={{ flex: 1 }}><T w={600}>Table {t.tableNumber}</T>{t.tableName ? <T s={13} c={K.muted}>{t.tableName}</T> : null}</View>{on && <Icon name='check' color={K.maroon} />}</View><T s={13} c={K.soft}>{[`${t.capacity} seats`, t.location, ...(t.features ?? [])].filter(Boolean).join(' · ')}</T></Tap> })}
            </View> : null}
            <Field control={control} name='specialRequests' label='Special Requests (Optional)' type='area' rows={3} max={500} placeholder='Any dietary restrictions, seating preferences, or special arrangements...' />
            <Btn square label='Continue to Pre-Order Food' onPress={() => { handleSubmit(() => turn(2), () => { warn(); setError('Please check the marked fields.') })() }} style={{ alignSelf: 'stretch' }} />
          </View>
        </View>}
        {step === 2 && <View style={{ gap: 18 }}>
          <View style={[card, { gap: 12, padding: 20 }]}><T head serif s={22} center>🍽️ Would you like to pre-order food?</T><T c={K.muted} center>Have your food ready when you arrive - no waiting!</T>{([[true, '✓  Yes, Pre-Order Food'], [false, '→  Skip, Order at Restaurant']] as const).map(([value, label]) => <Tap key={label} role='radio' label={label.slice(3)} on={wants === value} onPress={() => setWants(value)} style={{ minHeight: 50, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: wants === value ? K.maroon : K.border, borderRadius: 12, backgroundColor: wants === value ? K.cream : K.white }}><T w={600} c={wants === value ? K.maroon : K.ink}>{label}</T></Tap>)}</View>
          {wants && <><Pills>{['All', ...(uniqueCategories(menu) as string[])].map((c) => <Pill key={c} label={c === 'All' ? c : categoryLabel(c)} on={kind === c} onPress={() => setKind(c)} />)}</Pills>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>{menu.filter((d) => isAvailable(d) && (kind === 'All' || isSameCategory(d.category, kind))).map((d) => <View key={d._id} style={[card, { width: (Math.min(inner, 828) - 12 * (many - 1)) / many, flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, borderRadius: 14 }]}><Photo src={d.image} width={200} style={{ width: 64, height: 64, borderRadius: 10 }} /><View style={{ flex: 1 }}><T s={15} w={600} lines={2}>{d.name}</T><T s={14} c={K.maroon}>{rupees(d.price)}</T></View>{food[d._id] ? <Counter name={d.name} count={food[d._id]} onChange={(n) => setFood({ ...food, [d._id]: n })} /> : <Btn small kind='outline' label='+ Add' onPress={() => setFood({ ...food, [d._id]: 1 })} />}</View>)}</View>
            {count > 0 && <View style={[card, { padding: 18 }]}><T w={600} style={{ marginBottom: 6 }}>🛒 Pre-Order Summary ({count} items)</T>{lines}<Row bold left='Total' right={rupees(sum)} /></View>}</>}
          <View style={{ flexDirection: 'row', gap: 12 }}><Btn grow square kind='outline' label='Back' onPress={() => turn(1)} /><Btn grow square label='Review & Confirm' onPress={() => turn(3)} /></View>
        </View>}
        {step === 3 && <View style={{ gap: 18 }}>
          <T head serif s={24}>📋 Review Your Booking</T>
          <View style={[card, { padding: 20 }]}><T w={600} s={18} style={{ marginBottom: 8 }}>📅 Reservation Details</T>{facts.map(([a, b]) => <Row key={a} left={a} right={<T s={15} w={500} style={{ maxWidth: 220 }}>{b}</T>} />)}<T w={600} c={K.maroon} onPress={() => turn(1)} style={{ alignSelf: 'flex-end', padding: 8 }}>Edit</T></View>
          <View style={[card, { padding: 20 }]}><T w={600} s={18} style={{ marginBottom: 8 }}>🍽️ Food Pre-Order</T>{count ? <>{lines}<Row bold left='Food Total' right={rupees(sum)} /></> : <T c={K.muted}>No food pre-ordered. You can order at the restaurant.</T>}<T w={600} c={K.maroon} onPress={() => turn(2)} style={{ alignSelf: 'flex-end', padding: 8 }}>Edit</T></View>
          {error ? <Problem>{error}</Problem> : null}
          <View style={{ flexDirection: 'row', gap: 12 }}><Btn grow square kind='outline' label='Back' onPress={() => turn(2)} /><Btn grow square label={count ? 'Confirm & Pay' : 'Confirm Booking'} busy={busy} onPress={() => { book() }} /></View>
        </View>}
      </Section>
    </Page>
  )
}
