import { useState } from 'react'
import { View } from 'react-native'
import { rupees } from '@site/utils/money'
import { ask } from '@/ui/sheet'
import { isAvailable } from '@/shop/dish'
import { Page } from '@/shop/shell'
import { addMany, addToCart, toggleFavourite, useKept, useMenu, useShop, type Dish } from '@/shop/store'
import { Btn, card, Counter, G, go, gradient, Icon, K, Loading, Photo, Popup, Row, Section, T, Tap, useWide, Veg, type IconName } from '@/shop/ui'
import { toast } from '@/ui/toast'

const Wide = ({ label, icon, onPress, outline, disabled }: { label: string; icon: IconName; onPress: () => void; outline?: boolean; disabled?: boolean }) => <Tap label={label} disabled={disabled} onPress={onPress} style={[{ minHeight: 46, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 14, borderRadius: 10 }, outline ? { borderWidth: 1, borderColor: '#d8cbbd', backgroundColor: K.white } : [{ backgroundColor: K.maroon }, gradient(G.button)]]}><Icon name={icon} size={17} color={outline ? K.ink : K.white} /><T s={15} w={600} c={outline ? K.ink : K.white}>{label}</T></Tap>

export default function Favourites() {
  const ids = useKept((s) => s.favourites)
  const cart = useShop((s) => s.cart)
  const { menu, status, refresh } = useMenu()
  const [picked, setPicked] = useState<{ dish: Dish; quantity: number }[] | null>(null)
  const { inner, cols } = useWide()
  const dishes = menu.filter((d) => ids.includes(d._id))
  const there = dishes.filter(isAvailable)
  const all = () => setPicked(there.map((dish) => ({ dish, quantity: 1 })))
  const clear = async () => { if (await ask({ title: 'Clear all favourites?', yes: 'Clear all', danger: true })) useKept.setState({ favourites: [] }) }
  const n = cols(1, 2, 3)
  return (
    <Page onRefresh={refresh}>
      <Section top={16} style={{ gap: 18 }}>
        <View style={[{ alignItems: 'center', gap: 6, padding: 24, borderRadius: 20, backgroundColor: K.maroon }, gradient(G.button)]}>
          <View style={{ width: 56, height: 56, alignItems: 'center', justifyContent: 'center', borderRadius: 16, backgroundColor: 'rgba(255,255,255,.2)' }}><Icon name='heart' size={28} color={K.white} fill /></View>
          <T head serif s={24} c={K.white} style={{ marginTop: 8 }}>My Favourites</T><T s={15} c={K.white}>{dishes.length} dish{dishes.length === 1 ? '' : 'es'} saved</T>
          {there.length > 0 && <Tap label='Order All Favourites' onPress={all} style={{ width: '100%', minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, marginTop: 12, borderRadius: 12, backgroundColor: K.white }}><Icon name='check' size={18} color={K.maroon} /><T w={600} c={K.maroon}>Order All Favourites</T></Tap>}
        </View>
        {ids.length > 0 && status === 'loading' ? <Loading /> : !dishes.length ? <View style={{ alignItems: 'center', gap: 12, paddingVertical: 48 }}><Icon name='heart' size={64} color='#d8cbbd' /><T head serif s={24}>No favourites yet</T><T c={K.muted} center>Start adding dishes you love by tapping the heart icon on any dish!</T><Btn label='Browse Menu' to='/menu' /></View> : <>
          <View style={{ gap: 10 }}><Wide icon='check' label={`Quick Order All (${there.length} items)`} disabled={!there.length} onPress={all} /><Wide outline icon='trash' label='Clear All' onPress={() => { clear() }} /></View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 18 }}>{dishes.map((d) => (
            <View key={d._id} style={[card, { width: (inner - 18 * (n - 1)) / n, overflow: 'hidden' }]}>
              <Photo src={d.image} alt={d.name} style={{ width: '100%', height: 170 }} />
              <Tap label={`Remove ${d.name} from favourites`} onPress={() => toggleFavourite(d._id)} style={{ position: 'absolute', top: 10, right: 10, width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 22, backgroundColor: K.white }}><Icon name='close' size={17} color={K.muted} /></Tap>
              <View style={{ gap: 6, padding: 16 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><Veg veg={d.isVeg} size={16} /><T w={600} style={{ flex: 1 }}>{d.name}</T></View><T s={13} c={K.muted} lines={2}>{d.description}</T>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}><T s={18} w={700}>{rupees(d.price)}</T>{d.rating > 0 && <T s={13} c={K.soft}>⭐ {d.rating}</T>}<T s={13} c={K.muted}>🕐 {d.deliveryTime || '25-30 min'}</T></View>
                {cart[d._id] > 0 && <View style={{ flexDirection: 'row', alignSelf: 'flex-start', alignItems: 'center', gap: 6, paddingVertical: 4, paddingHorizontal: 10, borderRadius: 6, backgroundColor: '#e8f5e9' }}><Icon name='cart' size={14} color={K.green} /><T s={13} w={500} c={K.green}>{cart[d._id]} in cart</T></View>}
              </View>
              <View style={{ gap: 8, padding: 14, borderTopWidth: 1, borderTopColor: K.border }}>{isAvailable(d) ? <><Wide outline icon='cart' label='Add to Cart' onPress={() => { addToCart(d._id); toast(`${d.name} added to cart!`, 'add') }} /><Wide icon='check' label='Quick Order' onPress={() => setPicked([{ dish: d, quantity: 1 }])} /></> : <T w={600} c={K.soft} center style={{ padding: 10 }}>{d.status === 'out_of_stock' ? 'Out of stock' : 'Unavailable'}</T>}</View>
            </View>
          ))}</View>
          <View style={{ alignItems: 'center', gap: 10, padding: 26, borderWidth: 1, borderStyle: 'dashed', borderColor: K.line, borderRadius: 20, backgroundColor: K.cream }}><T s={19} w={600}>🍽️ Hungry for more?</T><T c={K.muted} center>Explore our menu to discover new dishes</T><Tap role='link' label='Explore Menu' onPress={() => go('/menu')} style={{ minHeight: 46, justifyContent: 'center', paddingHorizontal: 24, borderRadius: 10, backgroundColor: K.dark }}><T s={15} w={600} c={K.white}>Explore Menu</T></Tap></View>
        </>}
      </Section>
      {picked && <Quick picked={picked} onClose={() => setPicked(null)} />}
    </Page>
  )
}
function Quick({ picked, onClose }: { picked: { dish: Dish; quantity: number }[]; onClose: () => void }) {
  const [rows, setRows] = useState(picked)
  const [done, setDone] = useState(false)
  const sum = rows.reduce((s, r) => s + r.dish.price * r.quantity, 0)
  const count = rows.reduce((s, r) => s + r.quantity, 0)
  if (done) return <Popup title='Added to Cart! 🎉' onClose={onClose}><T c={K.soft}>{count} item{count === 1 ? '' : 's'} worth {rupees(sum)} added to cart</T><View style={{ gap: 10, marginTop: 20 }}><Wide icon='cart' label='Go to Cart' onPress={() => { onClose(); go('/cart') }} /><Wide outline icon='heart' label='Continue Browsing' onPress={onClose} /></View></Popup>
  return (
    <Popup title={picked.length > 1 ? 'Order All Favourites' : 'Quick Order'} onClose={onClose}>
      {rows.map(({ dish, quantity }) => (
        <View key={dish._id} style={{ gap: 8, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: K.line }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}><Photo src={dish.image} width={200} style={{ width: 60, height: 60, borderRadius: 12 }} /><View style={{ flex: 1 }}><T w={600}>{dish.name}</T><T s={14} c={K.muted}>{rupees(dish.price)} each</T></View>{rows.length > 1 && <Tap label={`Leave out ${dish.name}`} onPress={() => setRows(rows.filter((r) => r.dish !== dish))} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}><Icon name='trash' size={18} color={K.muted} /></Tap>}</View>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}><Counter light name={dish.name} count={quantity} disabledAt={1} onChange={(q) => setRows(rows.map((r) => (r.dish === dish ? { ...r, quantity: q } : r)))} /><T w={700}>{rupees(dish.price * quantity)}</T></View>
        </View>
      ))}
      <View style={{ marginVertical: 14 }}><Row bold s={18} left={`Total (${count} item${count === 1 ? '' : 's'})`} right={rupees(sum)} /></View>
      <Wide icon='cart' label={`Add ${rows.length > 1 ? 'All' : count} to Cart - ${rupees(sum)}`} disabled={!rows.length} onPress={() => { addMany(rows.map((r) => ({ id: r.dish._id, quantity: r.quantity }))); setDone(true) }} />
    </Popup>
  )
}
