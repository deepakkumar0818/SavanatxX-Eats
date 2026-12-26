import { memo, useMemo, useState } from 'react'
import { FlatList, Pressable, Text, useWindowDimensions, View } from 'react-native'
import { Image } from 'expo-image'
import { router } from 'expo-router'
import Animated, { FadeInDown, FadeOutDown } from 'react-native-reanimated'
import { Checkout } from '@/features/checkout'
import { DishSheet } from '@/features/dishSheet'
import { Module } from '@/features/guard'
import { WaitingOrders } from '@/features/outbox'
import type { Row } from '@/lib/api'
import { countOf, dishCount, totalOf, useCart } from '@/lib/cart'
import { success, tap } from '@/lib/feel'
import { money } from '@/lib/format'
import { photo } from '@/lib/photo'
import { MENU, useLoad } from '@/lib/queries'
import { Empty, IconButton, Loaded, Small, Tabs } from '@/ui/base'
import { Input } from '@/ui/form'
import { usePull } from '@/ui/list'
import { C, shadow } from '@/ui/theme'
import Ionicons from '@expo/vector-icons/Ionicons'

const Dish = memo(function Dish({ dish, count, onPress }: { dish: Row; count: number; onPress: (d: Row) => void }) {
  const out = dish.status !== 'available' || dish.stock === 0
  return (
    <Pressable accessibilityRole='button' accessibilityLabel={`${dish.name}, ${money(dish.price)}${out ? ', sold out' : ''}`} disabled={out} onPress={() => onPress(dish)} style={shadow} className={`flex-1 overflow-hidden rounded-3xl bg-white active:opacity-80 ${out ? 'opacity-50' : ''}`}>
      {dish.image ? <Image source={photo(dish.image, 400)} recyclingKey={dish.id} contentFit='cover' transition={150} style={{ width: '100%', aspectRatio: 1.45, backgroundColor: '#EFE6D8' }} /> : <View style={{ aspectRatio: 1.45 }} className='items-center justify-center bg-[#EFE6D8]'><Ionicons name='restaurant-outline' size={28} color='#BBA98F' /></View>}
      {count > 0 && <View className='absolute right-2 top-2 h-8 min-w-[32px] items-center justify-center rounded-full bg-burgundy px-2'><Text className='text-[15px] font-extrabold text-white'>{count}</Text></View>}
      <View className='flex-1 p-3'>
        <View className='flex-row items-start gap-1.5'>
          {dish.isVeg !== null && dish.isVeg !== undefined && <View accessibilityLabel={dish.isVeg ? 'Veg' : 'Non-veg'} className='mt-1 h-3.5 w-3.5 items-center justify-center border' style={{ borderColor: dish.isVeg ? '#2E7D32' : '#A83232' }}><View className='h-1.5 w-1.5 rounded-full' style={{ backgroundColor: dish.isVeg ? '#2E7D32' : '#A83232' }} /></View>}
          <Text numberOfLines={2} className='flex-1 text-[15px] font-bold leading-[19px] text-ink'>{dish.name}</Text>
        </View>
        <View className='mt-auto flex-row items-center justify-between pt-1.5'><Text className='text-[16px] font-extrabold text-burgundy'>{money(dish.price)}</Text><Small>{out ? 'Sold out' : dish.stock !== null && dish.stock <= 10 ? `${dish.stock} left` : dish.options.length ? 'Options' : ''}</Small></View>
      </View>
    </Pressable>
  )
})

function Pos({ data, refresh }: { data: Row; refresh: () => Promise<unknown> }) {
  const [category, setCategory] = useState('')
  const [text, setText] = useState('')
  const [choosing, setChoosing] = useState<Row | null>(null)
  const { lines, add, addTo, details, begin } = useCart()
  const { width } = useWindowDimensions()
  const side = width >= 900 // tablet: the order stands next to the menu
  const columns = Math.max(2, Math.floor((side ? width - 400 : width) / 210))
  const dishes = data.dishes as Row[]
  const categories = useMemo(() => [...new Set(dishes.map((d) => d.category as string))], [dishes])
  const shown = useMemo(() => dishes.filter((d) => (!category || d.category === category) && (!text || d.name.toLowerCase().includes(text.toLowerCase()))), [dishes, category, text])
  const pull = usePull(refresh)
  const press = (d: Row) => { if (d.options.length) { tap(); setChoosing(d) } else { add(d); success() } }
  const table = data.tables.find((t: Row) => t.id === details.tableId)
  return (
    <View className='flex-1 flex-row'>
      <View className='flex-1'>
        <View className='px-4 pt-3'>
          {addTo && <View className='mb-2 flex-row items-center rounded-2xl bg-blush pl-4'><Text className='flex-1 text-[14px] font-semibold text-burgundy'>Adding to {addTo.orderNumber}{addTo.tableNumber ? `, table ${addTo.tableNumber}` : ''}</Text><IconButton icon='close' label='Start a new order instead' color={C.burgundy} onPress={() => begin({})} /></View>}
          {!addTo && table && details.orderType === 'dine_in' && <Text className='mb-2 text-[14px] font-semibold text-burgundy'>Table {table.tableNumber}{table.billId ? ': these dishes go on its open bill' : ''}</Text>}
          <Input label='Find a dish' placeholder='Find a dish' value={text} onChange={setText} />
          <Tabs tabs={[['', 'All'], ...categories.map((c): [string, string] => [c, c])]} value={category} onChange={setCategory} />
        </View>
        <FlatList key={columns} data={shown} numColumns={columns} keyExtractor={(d) => d.id} refreshControl={pull} keyboardShouldPersistTaps='handled' initialNumToRender={8} windowSize={7}
          columnWrapperStyle={{ gap: 12 }} contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 120 }} ListHeaderComponent={<WaitingOrders />} ListEmptyComponent={<Empty icon='search-outline'>{dishes.length ? 'No dish found.' : 'There are no dishes on the menu yet.'}</Empty>}
          renderItem={({ item }) => <View style={{ flex: 1 / columns }}><Dish dish={item} count={lines.filter((l) => l.id === item.id).reduce((n, l) => n + l.quantity, 0)} onPress={press} /></View>} />
        {!side && lines.length > 0 && (
          <Animated.View entering={FadeInDown} exiting={FadeOutDown} style={{ position: 'absolute', left: 16, right: 16, bottom: 14 }}>
            <Pressable accessibilityRole='button' accessibilityLabel={`See the order: ${dishCount(lines)}, ${money(totalOf(lines))}`} onPress={() => { tap(); router.push('/staff/checkout') }} style={shadow} className='min-h-[60px] flex-row items-center rounded-3xl bg-burgundy px-5 active:opacity-90'>
              <View className='h-8 min-w-[32px] items-center justify-center rounded-full bg-white px-2'><Text className='text-[15px] font-extrabold text-burgundy'>{countOf(lines)}</Text></View>
              <Text className='ml-3 flex-1 text-[17px] font-bold text-white'>See the order</Text><Text className='text-[18px] font-extrabold text-white'>{money(totalOf(lines))}</Text><Ionicons name='chevron-up' size={20} color='#fff' style={{ marginLeft: 8 }} />
            </Pressable>
          </Animated.View>
        )}
      </View>
      {side && <View className='w-[400px] border-l border-line bg-[#FBF8F2]'><Checkout data={data} /></View>}
      {choosing && <DishSheet dish={choosing} onClose={() => setChoosing(null)} onAdd={(options, note) => { add(choosing, options, note); success(); setChoosing(null) }} />}
    </View>
  )
}
export default function PosScreen() {
  const menu = useLoad(MENU, 30000)
  return <Module name='pos'>{menu.data ? <Loaded from={menu}>{(data) => <Pos data={data as Row} refresh={menu.refresh} />}</Loaded> : <View className='p-4'><Loaded from={menu}>{() => null}</Loaded></View>}</Module>
}
