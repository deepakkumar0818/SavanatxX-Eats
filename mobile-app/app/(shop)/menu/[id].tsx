import { View } from 'react-native'
import { useLocalSearchParams } from 'expo-router'
import { categoryLabel, categoryLink, isSameCategory } from '@site/utils/category'
import { rupees } from '@site/utils/money'
import { Bestseller, DishCard, Facts, isAvailable, SaveButton } from '@/shop/dish'
import { Page } from '@/shop/shell'
import { addToCart, removeFromCart, useMenu, useShop } from '@/shop/store'
import { Btn, Counter, EmptyNote, go, Grid, Icon, K, Loading, Photo, Section, SectionTop, T, useWide, Veg } from '@/shop/ui'

export default function DishPage() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { menu, status, refresh } = useMenu()
  const { cols } = useWide()
  const count = useShop((s) => s.cart[id] ?? 0)
  const dish = menu.find((d) => d._id === id)
  if (!dish) return <Page>{status === 'loading' ? <Loading /> : <Section><EmptyNote><T center c={K.soft}>{status === 'error' ? 'We could not load this dish. Please check your connection.' : 'This dish is not on our menu any more.'}</T><Btn label={status === 'error' ? 'Try again' : 'See the menu'} onPress={() => { if (status === 'error') refresh(); else go('/menu') }} /></EmptyNote></Section>}</Page>
  const kind = categoryLabel(dish.category)
  const related = menu.filter((d) => d._id !== id && isSameCategory(d.category, dish.category) && isAvailable(d)).slice(0, 4)
  return (
    <Page onRefresh={refresh}>
      <Section top={24} style={{ maxWidth: 800 }}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 20 }}><T s={15} c={K.soft} onPress={() => go('/menu')} style={{ textDecorationLine: 'underline' }}>Menu</T><T s={15} c={K.soft}>/</T><T s={15} c={K.soft} onPress={() => go(categoryLink(kind))} style={{ textDecorationLine: 'underline' }}>{kind}</T><T s={15} c={K.soft}>/ {dish.name}</T></View>
        <Photo src={dish.image} alt={dish.name} width={1000} style={{ width: '100%', aspectRatio: 4 / 3, borderRadius: 28 }} />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 14, marginTop: 28 }}><View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}><Veg veg={dish.isVeg} /><T>{dish.isVeg ? 'Vegetarian' : 'Non-vegetarian'}</T></View>{dish.rating > 0 && <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><Icon name='star' size={17} color='#a86a10' fill /><T w={600} c='#a86a10'>{dish.rating}</T></View>}{dish.isBestseller && <Bestseller />}</View>
        <T head serif s={33} style={{ marginVertical: 12 }}>{dish.name}</T>
        <T s={18} lh={29} c={K.soft}>{dish.description}</T>
        <T s={32} w={700} style={{ marginVertical: 22 }}>{rupees(dish.price)}</T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 14, marginBottom: 22 }}>
          {!isAvailable(dish) ? <Btn disabled label={dish.status === 'out_of_stock' ? 'Out of stock' : 'Unavailable'} /> : count ? <><Counter light name={dish.name} count={count} onChange={(n) => (n > count ? addToCart(id) : removeFromCart(id))} /><Btn label='Go to Cart' to='/cart' /></> : <Btn label='Add to Cart' onPress={() => addToCart(id)} />}
          <SaveButton dish={dish} />
        </View>
        <Facts dish={dish} delivery />
      </Section>
      {related.length > 0 && <Section top={0}><SectionTop title={`More ${kind}`} /><Grid cols={cols(1, 2, 3)}>{related.map((d) => <DishCard key={d._id} dish={d} />)}</Grid></Section>}
    </Page>
  )
}
