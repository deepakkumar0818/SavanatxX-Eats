import { useState } from 'react'
import { View } from 'react-native'
import { rupees } from '@site/utils/money'
import { toast } from '@/ui/toast'
import { Note, QuoteLines } from '@/shop/bill'
import { Page } from '@/shop/shell'
import { addToCart, deleteFromCart, openLogin, removeFromCart, setCheckout, useCount, useKept, useMenu, useOffers, useQuote, useShop } from '@/shop/store'
import { Btn, card, Check, Entry, G, go, gradient, Icon, K, Loading, Photo, Popup, Problem, Section, T, Tap, Veg, type IconName } from '@/shop/ui'

const WAYS: [string, IconName, string, string][] = [['COD', 'cash', 'Cash on Delivery', 'Pay when your order arrives'], ['UPI', 'phone', 'UPI Payment', 'GPay, PhonePe, Paytm & more'], ['CARD', 'card', 'Credit / Debit Card', 'Visa, Mastercard, RuPay']]
const Box = ({ children }: { children: React.ReactNode }) => <View style={[card, { padding: 18 }]}>{children}</View>

export default function Cart() {
  const { cart, token, ready, checkout } = useShop()
  const { menu, status, refresh } = useMenu()
  const offers = useOffers()
  const count = useCount()
  const { quote, error, busy, again } = useQuote()
  const [code, setCode] = useState('')
  const [paying, setPaying] = useState(false)
  const [method, setMethod] = useState('')
  const lines = menu.filter((d) => cart[d._id] > 0)
  const applied = Boolean(quote?.couponCode)
  const saved = quote ? quote.discount + quote.pointsDiscount : 0
  const total = quote ? rupees(quote.total) : '…'
  const apply = (value: string) => { const couponCode = value.trim().toUpperCase(); setCode(couponCode); if (couponCode) setCheckout({ couponCode }) }
  const proceed = () => { if (token) setPaying(true); else openLogin('Please sign in to check out. Your cart will be kept.') }
  const pay = () => {
    if (!applied) setCheckout({ couponCode: '' }) // a code that cannot be used is left behind
    useKept.setState({ method }); setPaying(false); go('/order')
  }
  return (
    <Page onRefresh={refresh}>
      <Section top={22} style={{ maxWidth: 720 }}>
        <View style={{ alignItems: 'center', gap: 8, paddingBottom: 18, borderBottomWidth: 1, borderBottomColor: K.border }}>
          <View style={[{ width: 60, height: 60, alignItems: 'center', justifyContent: 'center', borderRadius: 16, backgroundColor: K.cream }, gradient(G.soft)]}><Icon name='cart' size={30} color={K.maroon} /></View>
          <T head serif s={26}>Your Cart</T><T s={14} c={K.muted} live>{count} items • {lines.length} unique dishes</T>
          <Tap role='link' label='Add More Items' onPress={() => go('/menu')} style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 6, paddingHorizontal: 20, borderRadius: 12, backgroundColor: '#f5f5f5' }}><Icon name='back' size={18} /><T s={15} w={500}>Add More Items</T></Tap>
        </View>
        {!ready || (count > 0 && status === 'loading') ? <Loading /> : count > 0 && status === 'error' ? <View style={{ alignItems: 'center', gap: 16, paddingVertical: 48 }}><T c={K.soft} center>We could not load the menu. Please check your connection.</T><Btn label='Try again' onPress={() => { refresh() }} /></View> : !lines.length ? (
          <View style={{ alignItems: 'center', gap: 12, paddingVertical: 48 }}><Icon name='cart' size={72} color='#d8cbbd' /><T head serif s={24}>Your cart is empty</T><T c={K.muted} center>Looks like you haven't added anything to your cart yet</T><Btn label='Browse Menu' to='/menu' /></View>
        ) : (
          <View style={{ gap: 18, paddingTop: 20 }}>
            <View style={[card, { overflow: 'hidden' }]}>
              <View style={[{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 14, paddingHorizontal: 18, backgroundColor: K.dark }, gradient(G.dark)]}><T head serif s={19} c={K.white}>Order Summary</T><View style={{ paddingVertical: 5, paddingHorizontal: 14, borderRadius: 999, backgroundColor: 'rgba(255,255,255,.15)' }}><T s={13} w={500} c={K.white}>{count} items</T></View></View>
              <View style={{ gap: 12, padding: 14 }}>{lines.map((d) => (
                <View key={d._id} style={{ padding: 12, borderRadius: 14, backgroundColor: '#fafafa' }}>
                  <Photo src={d.image} alt={d.name} style={{ width: '100%', height: 150, borderRadius: 12 }} /><View style={{ position: 'absolute', top: 18, left: 18 }}><Veg veg={d.isVeg} size={16} /></View>
                  <Tap label={`Remove ${d.name}`} onPress={() => deleteFromCart(d._id)} style={{ position: 'absolute', top: 12, right: 12, width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderTopRightRadius: 12, borderBottomLeftRadius: 12, backgroundColor: K.white }}><Icon name='trash' size={18} color={K.muted} /></Tap>
                  <T s={16} w={600} style={{ marginTop: 12 }}>{d.name}</T><T s={13} c={K.muted} lines={1}>{d.description}</T><T s={14} c={K.soft}>{rupees(d.price)} per item</T>
                  {d.status && d.status !== 'available' ? <T s={14} w={600} c={K.error}>Not available right now. Please remove it.</T> : null}
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', borderRadius: 10, backgroundColor: K.white, boxShadow: '0 2px 8px rgba(0,0,0,.08)' }}>{([['Remove one', '−', removeFromCart], ['Add one', '+', addToCart]] as const).map(([label, sign, work], i) => <View key={sign} style={{ flexDirection: 'row', alignItems: 'center' }}>{i === 1 && <T w={700} center live style={{ minWidth: 26 }}>{cart[d._id]}</T>}<Tap label={`${label} ${d.name}`} onPress={() => work(d._id)} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}><T s={19} w={600} c={K.maroon}>{sign}</T></Tap></View>)}</View>
                    <T s={18} w={700}>{rupees(d.price * cart[d._id])}</T>
                  </View>
                </View>
              ))}</View>
              <View style={{ gap: 10, padding: 18, borderTopWidth: 1, borderTopColor: K.border }}><View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><Icon name='edit' size={17} color={K.soft} /><T s={15} c={K.soft}>Add cooking instructions (optional)</T></View><Entry type='area' rows={2} max={300} label='Cooking instructions' placeholder='E.g., Less spicy, no onions, extra cheese...' value={checkout.note} onChange={(note) => setCheckout({ note })} /></View>
            </View>
            <Box>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 14 }}><Icon name='tag' color={K.maroon} /><T w={600}>Apply Promo Code</T></View>
              {applied ? <View style={[{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: 14, borderRadius: 10, backgroundColor: '#e8f5e9' }, gradient(G.good)]}><View style={{ flex: 1, flexDirection: 'row', gap: 8 }}><Icon name='check' color={K.green} /><T s={15} w={600} c={K.green}>'{quote!.couponCode}' applied</T></View><T s={14} w={600} c={K.maroon} onPress={() => { setCode(''); setCheckout({ couponCode: '' }) }} style={{ padding: 14 }}>Remove</T></View>
                : <View style={{ flexDirection: 'row', gap: 10 }}><Entry label='Promo code' placeholder='Enter promo code' value={code} onChange={setCode} onSubmit={() => apply(code)} style={{ flex: 1 }} /><Btn square label='Apply' onPress={() => apply(code)} /></View>}
              {checkout.couponCode && !busy && quote?.couponError ? <Problem style={{ marginTop: 10 }}>{quote.couponError}</Problem> : null}
              {!applied && offers && <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 12, marginTop: 8 }}><T s={13} c={K.muted}>Try:</T>{offers.coupons.map((c) => <Tap key={c.code} label={`Use code ${c.code}: ${c.title}`} onPress={() => apply(c.code)} style={{ paddingVertical: 8 }}><T s={13} w={600} c={K.maroon} style={{ textDecorationLine: 'underline' }}>{c.code}</T></Tap>)}</View>}
              {quote && quote.points > 0 && <Check value={checkout.usePoints} onChange={(usePoints) => setCheckout({ usePoints })} label='Use my points'><T s={14}><T s={14} w={700}>Use my points</T>{quote.usablePoints > 0 ? ` You have ${quote.points}. ${quote.usablePoints} can be used on this order.` : ` You have ${quote.points}, but none can be used with this coupon.`}</T></Check>}
            </Box>
            <Box>
              <T head s={17} w={600} style={{ marginBottom: 12, paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: K.border }}>Bill Details</T>
              {quote ? <QuoteLines quote={quote} /> : !error && <T c={K.muted}>Working out the total…</T>}
              {error ? <View style={{ gap: 10 }}><Problem>{error}</Problem><Btn small kind='outline' label='Try again' onPress={() => { again() }} /></View> : null}
              {saved > 0 && <View style={[{ marginTop: 12, padding: 12, borderRadius: 10, backgroundColor: '#e8f5e9' }, gradient(G.good)]}><T s={15} w={600} c={K.green} center>You're saving {rupees(saved)} on this order!</T></View>}
            </Box>
            {quote && <T s={14} c={K.soft} center>{token ? 'You will earn' : 'Sign in to earn'} {quote.pointsToEarn} points with this order.</T>}
            <Tap label={`Proceed to Checkout, ${total}`} disabled={busy || !quote} onPress={proceed} style={[{ minHeight: 60, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, borderRadius: 14, backgroundColor: K.maroon, boxShadow: '0 6px 18px rgba(134,25,25,.3)' }, gradient(G.checkout)]}><T s={17} w={600} c={K.white}>Proceed to Checkout</T><View style={{ paddingVertical: 5, paddingHorizontal: 14, borderRadius: 8, backgroundColor: 'rgba(255,255,255,.2)' }}><T w={700} c={K.white}>{total}</T></View></Tap>
            <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 24 }}>{([['lock', 'Secure Payment'], ['shield', 'Safe & Hygienic']] as const).map(([icon, label]) => <View key={label} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><Icon name={icon} size={17} color='#60b246' /><T s={13} c={K.muted}>{label}</T></View>)}</View>
          </View>
        )}
      </Section>
      {paying && (
        <Popup title='Select Payment Method' onClose={() => setPaying(false)}>
          <View style={{ gap: 12 }}>
            {WAYS.map(([key, icon, title, text]) => <Tap key={key} role='radio' label={title} on={method === key} onPress={() => setMethod(key)} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14, borderWidth: 2, borderColor: method === key ? K.maroon : K.border, borderRadius: 14, backgroundColor: method === key ? K.cream : K.white }}><View style={{ width: 46, height: 46, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: '#f3e2cb' }}><Icon name={icon} size={23} color={K.maroon} /></View><View style={{ flex: 1 }}><T w={600}>{title}</T><T s={13} c={K.muted}>{text}</T></View>{method === key && <Icon name='check' size={22} color={K.maroon} />}</Tap>)}
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 6 }}><View><T s={13} c={K.muted}>Amount to pay</T><T s={20} w={700}>{total}</T></View><Btn square label={method === 'COD' ? 'Place Order' : 'Continue to Pay'} disabled={!method || !quote} onPress={() => { if (busy) toast('One moment, the total is changing.'); else pay() }} /></View>
            <Note>Your payment information is secure and encrypted</Note>
          </View>
        </Popup>
      )}
    </Page>
  )
}
