import { useEffect, useRef, useState } from 'react'
import { ActivityIndicator, View } from 'react-native'
import { router } from 'expo-router'
import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { rupees } from '@site/utils/money'
import { success, warn } from '@/lib/feel'
import { QuoteLines } from '@/shop/bill'
import { orderOnline, orderWithCash } from '@/shop/checkout'
import { Page } from '@/shop/shell'
import { finishCheckout, keepAddress, lastAddress, useCount, useKept, useMenu, useQuote, useShop } from '@/shop/store'
import { card, Field, G, go, gradient, Icon, K, Loading, Problem, Row, Section, T, Tap, type IconName } from '@/shop/ui'

const text = (what: string) => z.string().trim().min(1, `Please enter ${what}`).max(200)
const ADDRESS = z.object({ firstName: text('your first name'), lastName: text('your last name'), email: z.string().trim().pipe(z.email('Please check the email address')), street: text('your street address'), city: text('your city'), state: text('your state'), zipCode: z.string().trim().regex(/^\d{6}$/, 'A PIN code has 6 digits'), country: text('your country'), phone: z.string().trim().regex(/^\d{10}$/, 'Please enter 10 digits') })
const EMPTY = { firstName: '', lastName: '', email: '', street: '', city: '', state: '', zipCode: '', country: '', phone: '' }
const METHOD: Record<string, [string, IconName, string]> = { COD: ['Cash on Delivery', 'cash', 'Pay when order arrives'], UPI: ['UPI Payment', 'phone', 'Pay via GPay, PhonePe, Paytm'], CARD: ['Credit/Debit Card', 'card', 'Secure payment via Razorpay'] }

export default function Checkout() {
  const { token, ready, cart, checkout, user } = useShop()
  const method = useKept((s) => s.method) || 'COD'
  const { menu } = useMenu()
  const count = useCount()
  const { items, quote, error: quoteError, busy } = useQuote()
  const [error, setError] = useState('')
  const [sending, setSending] = useState(false)
  const placed = useRef(false)
  const { control, handleSubmit, reset } = useForm({ defaultValues: EMPTY, resolver: zodResolver(ADDRESS) })
  // The address of the last order on this phone, so it need not be typed again
  useEffect(() => { lastAddress().then((known) => { if (known) reset({ ...EMPTY, ...known }); else if (user) { const [first, ...rest] = String(user.name).split(' '); reset({ ...EMPTY, firstName: first, lastName: rest.join(' '), email: user.email }) } }).catch(() => {}) }, [reset, user])
  const nothing = ready && !placed.current && (!token || count === 0)
  useEffect(() => { if (nothing) router.replace('/cart') }, [nothing])
  const done = (path: string) => { placed.current = true; success(); finishCheckout(); router.replace(path as '/') }
  const send = handleSubmit(async (address) => {
    if (sending) return
    setSending(true); setError('')
    // The server works out the price from the menu, the coupon and the points
    const order = { address, items, paymentMethod: method, ...checkout }
    try {
      await keepAddress(address)
      if (method === 'COD') done(`/order/${await orderWithCash(order)}/confirmed`)
      else {
        const result = await orderOnline(order, { name: `${address.firstName} ${address.lastName}`, email: address.email, contact: address.phone })
        if (result) done(`/order/${result.orderId}${result.paid ? '/confirmed' : ''}`)
        else setError('Payment was cancelled. Your cart is still here.')
      }
    } catch (e) { warn(); setError((e as Error).message) }
    setSending(false)
  }, () => { warn(); setError('Please check the marked fields.') })
  if (!ready || nothing || placed.current) return <Page><Loading /></Page>
  const [name, icon, note] = METHOD[method]
  const off = sending || busy || !quote || Boolean(quote.couponError) || !items.length
  return (
    <Page>
      <Section top={24} style={{ maxWidth: 720, gap: 18 }}>
        <View style={[card, { padding: 20, gap: 16 }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingBottom: 14, borderBottomWidth: 1, borderBottomColor: K.border }}><View style={[{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 14, backgroundColor: K.cream }, gradient(G.soft)]}><Icon name='pin' size={24} color={K.maroon} /></View><T head serif s={22}>Delivery Information</T></View>
          <View style={{ flexDirection: 'row', gap: 12 }}><Field half control={control} name='firstName' label='First Name' auto='given-name' /><Field half control={control} name='lastName' label='Last Name' auto='family-name' /></View>
          <Field control={control} name='email' label='Email Address' type='email' />
          <Field control={control} name='street' label='Street Address' placeholder='House number, street, area' auto='street-address' />
          <View style={{ flexDirection: 'row', gap: 12 }}><Field half control={control} name='city' label='City' /><Field half control={control} name='state' label='State' /></View>
          <View style={{ flexDirection: 'row', gap: 12 }}><Field half control={control} name='zipCode' label='PIN Code' type='number' max={6} auto='postal-code' /><Field half control={control} name='country' label='Country' auto='country' /></View>
          <Field control={control} name='phone' label='Phone Number' type='tel' max={10} placeholder='10 digits' />
        </View>
        <View style={[card, { padding: 20 }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}><T head s={17} w={600}>Payment Method</T><T s={14} w={600} c={K.maroon} onPress={() => go('/cart')} style={{ padding: 10 }}>Change</T></View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 8, padding: 14, borderRadius: 14, backgroundColor: K.cream }}><Icon name={icon} size={26} color={K.maroon} /><View style={{ flex: 1 }}><T w={600}>{name}</T><T s={13} c={K.muted}>{note}</T></View></View>
        </View>
        <View style={[card, { padding: 20 }]}>
          <T head s={17} w={600} style={{ marginBottom: 10 }}>Order Summary</T>
          {menu.filter((d) => cart[d._id] > 0).map((d) => <Row key={d._id} left={`${cart[d._id]}x  ${d.name}`} right={rupees(d.price * cart[d._id])} />)}
          <View style={{ marginTop: 10, paddingTop: 10, borderTopWidth: 1, borderTopColor: K.border }}>{quote ? <QuoteLines quote={quote} first='Subtotal' total='Total' /> : !quoteError && <T c={K.muted}>Working out the total…</T>}</View>
          {quoteError || quote?.couponError ? <Problem style={{ marginTop: 10 }}>{quoteError || quote?.couponError}</Problem> : null}
          {error ? <Problem style={{ marginTop: 14 }}>{error}</Problem> : null}
          <Tap label={method === 'COD' ? 'Place Order' : 'Proceed to Pay'} disabled={off} onPress={() => { send() }} style={[{ minHeight: 58, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 14, marginTop: 16, borderRadius: 14, backgroundColor: K.maroon }, gradient(G.checkout)]}>{sending ? <><ActivityIndicator color={K.white} /><T s={17} w={600} c={K.white}>Processing...</T></> : <><T s={17} w={600} c={K.white}>{method === 'COD' ? 'Place Order' : 'Proceed to Pay'}</T><T s={17} w={700} c={K.white}>{quote ? rupees(quote.total) : '…'}</T></>}</Tap>
        </View>
        <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 24 }}>{([['shield', '100% Secure'], ['truck', 'Fast Delivery']] as const).map(([i, label]) => <View key={label} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><Icon name={i} size={17} color='#60b246' /><T s={13} c={K.muted}>{label}</T></View>)}</View>
      </Section>
    </Page>
  )
}
