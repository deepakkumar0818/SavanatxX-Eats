import { memo, useState, type ReactNode } from 'react'
import { View } from 'react-native'
import { rupees } from '@site/utils/money'
import { toast } from '../ui/toast'
import { addToCart, removeFromCart, toggleFavourite, useKept, useShop, type Dish } from './store'
import { Btn, card, Counter, G, go, gradient, Icon, K, Photo, Popup, T, Tap, TextLink, Veg } from './ui'

export const SPICE: Record<string, string> = { none: 'Not spicy', mild: '🌶 Mild', medium: '🌶🌶 Medium', hot: '🌶🌶🌶 Hot' }
export const isAvailable = (d: Dish) => !d.status || d.status === 'available'
export const allergens = (d: Dish) => (d.allergens?.length ? `Contains ${d.allergens.join(', ')}` : 'Not listed. Please ask us before ordering.')
const heart = (d: Dish, liked: boolean) => { toggleFavourite(d._id); toast(liked ? `${d.name} removed from favourites` : `${d.name} added to favourites!`, 'remove') }

/** "Add to Cart", the counter, or why it cannot be ordered. */
export function CartButton({ dish }: { dish: Dish }) {
  const count = useShop((s) => s.cart[dish._id] ?? 0)
  if (!isAvailable(dish)) return <View style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 999, backgroundColor: '#ece4de' }}><T s={14} w={600} c={K.soft}>{dish.status === 'out_of_stock' ? 'Out of stock' : 'Unavailable'}</T></View>
  if (!count) return <Tap label={`Add ${dish.name} to cart`} onPress={() => { addToCart(dish._id); toast(`${dish.name} added to cart!`, 'add') }} style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 16, borderRadius: 999, backgroundColor: K.maroon }}><T s={14} w={600} c={K.white}>Add to Cart</T></Tap>
  return <Counter name={dish.name} count={count} onChange={(n) => { if (n > count) { addToCart(dish._id); toast(`${dish.name} added to cart!`, 'add') } else { removeFromCart(dish._id); toast(n ? `${dish.name} quantity updated` : `${dish.name} removed from cart`, 'remove') } }} />
}
const Badge = ({ children, back, color }: { children: ReactNode; back: string; color: string }) => <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 3, paddingHorizontal: 8, borderRadius: 4, backgroundColor: back }}>{children}{color === K.dark && <T s={10} w={700} c={color}>BESTSELLER</T>}</View>
export const Bestseller = () => <Badge back={K.gold} color={K.dark}><Icon name='star' size={11} color={K.dark} fill /></Badge>
const stars = (r: number) => (r >= 4.5 ? 'linear-gradient(135deg, #267d3e 0%, #48c479 100%)' : r >= 4 ? 'linear-gradient(135deg, #5ba829 0%, #7dcf4a 100%)' : r >= 3.5 ? 'linear-gradient(135deg, #db7c38 0%, #f5a623 100%)' : G.button)

/** The dish card of the website. `row` is the list view of the menu. */
export const DishCard = memo(function DishCard({ dish, row }: { dish: Dish; row?: boolean }) {
  const liked = useKept((s) => s.favourites.includes(dish._id))
  const [open, setOpen] = useState(false)
  const there = isAvailable(dish)
  return (
    <View style={[card, { borderRadius: 22, overflow: 'hidden', opacity: there ? 1 : 0.85 }, row && { flexDirection: 'row' }]}>
      <View style={row ? { width: 124 } : { height: 200 }}>
        <Tap label={`Details of ${dish.name}`} onPress={() => setOpen(true)} style={{ flex: 1 }}><Photo src={dish.image} style={{ flex: 1 }} /></Tap>
        {!there && <View pointerEvents='none' style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,.5)' }}><View style={{ paddingVertical: 12, paddingHorizontal: 16, borderRadius: 12, backgroundColor: dish.status === 'out_of_stock' ? 'rgba(239,68,68,.95)' : 'rgba(245,158,11,.95)' }}><T s={12} w={700} c={K.white} center>{dish.status === 'out_of_stock' ? 'OUT OF STOCK' : 'CURRENTLY UNAVAILABLE'}</T></View></View>}
        {dish.offer && there ? <View pointerEvents='none' style={[{ position: 'absolute', top: 12, left: 0, paddingVertical: 5, paddingHorizontal: 14, borderTopRightRadius: 20, borderBottomRightRadius: 20, backgroundColor: K.maroon }, gradient(G.promo)]}><T s={12} w={700} c={K.white}>{dish.offer}</T></View> : null}
        <View pointerEvents='none' style={{ position: 'absolute', left: 12, bottom: 12, flexDirection: 'row', gap: 6 }}>{dish.isBestseller && <Bestseller />}{dish.markedNew && <Badge back={K.maroon} color={K.white}><T s={10} w={700} c={K.white}>NEW</T></Badge>}</View>
        <Tap label={liked ? 'Remove from favourites' : 'Add to favourites'} on={liked} onPress={() => heart(dish, liked)} style={{ position: 'absolute', top: 8, right: 8, width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}><View style={{ width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: liked ? K.white : 'rgba(0,0,0,.4)' }}><Icon name='heart' size={20} color={liked ? K.maroon : K.white} fill={liked} /></View></Tap>
      </View>
      <View style={{ flex: row ? 1 : undefined, padding: 16, paddingTop: 14 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 }}>
          <Veg veg={dish.isVeg} />
          <T s={15} w={600} lh={20} lines={2} onPress={() => setOpen(true)} style={{ flex: 1 }}>{dish.name}</T>
          {dish.rating > 0 && <View style={[{ flexDirection: 'row', alignItems: 'center', gap: 3, paddingVertical: 3, paddingHorizontal: 8, borderRadius: 6, backgroundColor: '#267d3e' }, gradient(stars(dish.rating))]}><T s={13} w={700} c={K.white}>{dish.rating}</T><Icon name='star' size={10} color={K.white} fill /></View>}
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8 }}><Icon name='clock' size={14} color='#696969' /><T s={13} c='#696969'>{dish.deliveryTime || '25-30 min'}</T>{dish.reviews > 0 && <T s={13} c={K.soft}>• {dish.reviews.toLocaleString('en-IN')} reviews</T>}</View>
        <T s={13} lh={20} lines={2} c={K.muted} style={{ marginBottom: 12 }}>{dish.description}</T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginTop: 'auto' }}><T s={17} w={700}>{rupees(dish.price)}</T><CartButton dish={dish} /></View>
      </View>
      {open && (
        <Popup plain title={dish.name} onClose={() => setOpen(false)} width={520}>
          <Photo src={dish.image} width={900} alt={dish.name} style={{ width: '100%', aspectRatio: 1.5 }} />
          <View style={{ padding: 22, gap: 10 }}>
            <T head serif s={26}>{dish.name}</T>
            <T s={20} w={700}>{rupees(dish.price)}</T>
            <T c={K.soft}>{dish.description}</T>
            <Facts dish={dish} />
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 16, marginTop: 8 }}><CartButton dish={dish} /><TextLink arrow={false} label='Full details' onPress={() => { setOpen(false); go(`/menu/${dish._id}`) }} /></View>
          </View>
        </Popup>
      )}
    </View>
  )
})
export const Facts = ({ dish, delivery }: { dish: Dish; delivery?: boolean }) => (
  <View style={{ gap: 12, marginTop: 10, paddingTop: 20, borderTopWidth: 1, borderTopColor: K.line }}>
    {([[delivery && 'Delivery', dish.deliveryTime], ['Spice', SPICE[dish.spice]], ['Cooking time', dish.prepMins > 0 && `About ${dish.prepMins} min`], ['Allergens', allergens(dish)]] as [string, string][]).filter(([a, b]) => a && b).map(([a, b]) => <View key={a} style={{ flexDirection: 'row' }}><T c={K.soft} style={{ width: 118 }}>{a}</T><T style={{ flex: 1 }}>{b}</T></View>)}
  </View>
)
export const SaveButton = ({ dish }: { dish: Dish }) => { const liked = useKept((s) => s.favourites.includes(dish._id)); return <Btn kind='outline' icon='heart' fill={liked} label={liked ? 'Saved' : 'Save'} onPress={() => heart(dish, liked)} /> }
