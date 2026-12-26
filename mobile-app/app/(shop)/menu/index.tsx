import { useEffect, useMemo, useRef, useState } from 'react'
import { FlatList, KeyboardAvoidingView, RefreshControl, View } from 'react-native'
import { useLocalSearchParams } from 'expo-router'
import { CATEGORIES, categoryLabel, isSameCategory, uniqueCategories } from '@site/utils/category'
import { Area } from '@/shop/area'
import { DishCard } from '@/shop/dish'
import { Footer, Offline, WhatsApp } from '@/shop/shell'
import { useMenu, useOffers, type Dish } from '@/shop/store'
import { Btn, card, Choose, EmptyNote, Entry, G, gradient, Icon, K, Loading, Photo, Pill, Pills, T, Tap, useWide, Veg, type IconName } from '@/shop/ui'

const minutes = (d: Dish) => parseInt(d.deliveryTime?.split('-')[0] || '30', 10)
const SORT: Record<string, (a: Dish, b: Dish) => number> = {
  relevance: (a, b) => Number(b.isBestseller) - Number(a.isBestseller) || (b.rating || 0) - (a.rating || 0),
  rating: (a, b) => (b.rating || 0) - (a.rating || 0), delivery: (a, b) => minutes(a) - minutes(b), priceLow: (a, b) => a.price - b.price, priceHigh: (a, b) => b.price - a.price, reviews: (a, b) => (b.reviews || 0) - (a.reviews || 0),
}
const PRICE: Record<string, (p: number) => boolean> = { all: () => true, under300: (p) => p < 300, '300to500': (p) => p >= 300 && p <= 500, above500: (p) => p > 500 }
const NONE = { veg: false, offers: false, rated: false, fast: false }

export default function Menu() {
  const asked = useLocalSearchParams<{ q?: string; category?: string; focus?: string }>()
  const { menu, status, refresh } = useMenu()
  const coupon = useOffers()?.coupons[0]
  const [category, setCategory] = useState('all')
  const [search, setSearch] = useState('')
  const [only, setOnly] = useState(NONE)
  const [price, setPrice] = useState('all')
  const [sort, setSort] = useState('relevance')
  const [rows, setRows] = useState(false)
  const [pulling, setPulling] = useState(false)
  const { cols, inner } = useWide()
  const columns = rows ? cols(1, 1, 2) : cols(1, 2, 3)
  const list = useRef<FlatList<Dish>>(null)
  // A search or category from another page
  useEffect(() => { setSearch(asked.q ?? ''); setCategory(asked.category || 'all') }, [asked.q, asked.category])
  const hasRatings = menu.some((d) => d.rating > 0)
  const shown = useMemo(() => {
    const text = search.trim().toLowerCase()
    return menu.filter((d) => (category === 'all' || isSameCategory(d.category, category)) && [d.name, d.description ?? '', categoryLabel(d.category)].some((x) => x.toLowerCase().includes(text))
      && (!only.veg || d.isVeg) && (!only.offers || d.offer) && (!only.rated || d.rating >= 4) && (!only.fast || /15-20|20-25/.test(d.deliveryTime ?? '')) && PRICE[price](d.price)).sort(SORT[sort])
  }, [menu, category, search, only, price, sort])
  const filters = Object.values(only).filter(Boolean).length + Number(price !== 'all')
  const clear = () => { setOnly(NONE); setPrice('all'); setSearch(''); setCategory('all'); setSort('relevance') }
  const quick = (key: keyof typeof NONE, label: string, icon?: IconName) => (
    <Tap label={label} on={only[key]} onPress={() => setOnly((o) => ({ ...o, [key]: !o[key] }))} style={{ minHeight: 42, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, borderWidth: 1, borderColor: only[key] ? K.maroon : K.border, borderRadius: 8, backgroundColor: only[key] ? K.cream : K.white }}>
      {icon ? <Icon name={icon} size={15} color={only[key] ? K.maroon : K.soft} /> : <Veg veg size={15} />}<T s={14} w={500} c={only[key] ? K.maroon : K.ink}>{label}</T>
    </Tap>
  )
  const top = (
    <View style={{ gap: 20, paddingTop: 10, paddingBottom: 20 }}>
      <Area />
      <View style={[{ paddingVertical: 24, paddingHorizontal: 20, borderRadius: 20, backgroundColor: K.maroon }, gradient(G.hero)]}>
        <T head serif s={26} c={K.white} center>Discover Delicious Food</T><T s={15} c='#f7dfd0' center style={{ marginTop: 6, marginBottom: 20 }}>Fresh ingredients, cooked to order and delivered fast.</T>
        <View style={{ flexDirection: 'row', alignItems: 'center', paddingLeft: 16, borderRadius: 12, backgroundColor: K.white }}>
          <Icon name='search' color={K.muted} /><Entry key={asked.focus ? 'now' : 'later'} focus={asked.focus === 'search'} label='Search the menu' placeholder='Search for dishes, cuisines...' value={search} onChange={setSearch} style={{ flex: 1, borderWidth: 0, backgroundColor: 'transparent', paddingHorizontal: 10 }} />
          {search ? <Tap label='Clear search' onPress={() => setSearch('')} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}><Icon name='close' size={17} color={K.muted} /></Tap> : null}
        </View>
        <View style={{ flexDirection: 'row', gap: 12, marginTop: 20 }}>{[[menu.length, 'DISHES'], [25, 'MIN DELIVERY']].map(([n, label]) => <View key={label} style={{ flex: 1, alignItems: 'center', paddingVertical: 12, borderWidth: 1, borderColor: 'rgba(255,255,255,.25)', borderRadius: 14, backgroundColor: 'rgba(255,255,255,.14)' }}><T s={20} w={700} c={K.white}>{n}</T><T s={11} w={500} c='#f7dfd0'>{label}</T></View>)}</View>
      </View>
      <View><T head serif s={22} style={{ marginBottom: 16 }}>What's on your mind?</T>
        <Pills>{CATEGORIES.map(({ name, image }) => { const on = isSameCategory(category, name); return <Tap key={name} label={`Category ${name}`} on={on} onPress={() => setCategory(on ? 'all' : name)} style={{ width: 80, alignItems: 'center', gap: 8 }}><View style={{ padding: 3, borderWidth: 2, borderColor: on ? K.maroon : 'transparent', borderRadius: 40 }}><Photo src={image} width={150} style={{ width: 64, height: 64, borderRadius: 32 }} /></View><T s={13} w={on ? 600 : 500} c={on ? K.maroon : K.ink} center>{name}</T></Tap> })}</Pills>
      </View>
      <Pills>
        {quick('veg', 'Pure Veg')}{hasRatings && quick('rated', 'Rating 4.0+', 'star')}{menu.some((d) => d.offer) && quick('offers', 'Offers', 'percent')}{quick('fast', 'Fast Delivery', 'bolt')}
        <Choose small label='Price' value={price} onChange={setPrice} options={[['all', 'All Prices'], ['under300', 'Under ₹300'], ['300to500', '₹300 - ₹500'], ['above500', 'Above ₹500']]} />
      </Pills>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <T s={14} c={K.muted}>Sort by:</T><Choose small label='Sort by' value={sort} onChange={setSort} options={([['relevance', 'Relevance'], hasRatings && ['rating', 'Rating: High to Low'], ['delivery', 'Delivery Time'], ['priceLow', 'Price: Low to High'], ['priceHigh', 'Price: High to Low'], hasRatings && ['reviews', 'Most Reviewed']] as ([string, string] | false)[]).filter((x): x is [string, string] => Boolean(x))} />
        <View style={{ flexDirection: 'row', marginLeft: 'auto', borderWidth: 1, borderColor: K.border, borderRadius: 8, overflow: 'hidden' }}>{([['Grid view', false, 'grid'], ['List view', true, 'list']] as const).map(([label, value, icon]) => <Tap key={label} label={label} on={rows === value} onPress={() => setRows(value)} style={{ width: 44, height: 42, alignItems: 'center', justifyContent: 'center', backgroundColor: rows === value ? K.maroon : K.white }}><Icon name={icon} size={17} color={rows === value ? K.white : K.muted} /></Tap>)}</View>
      </View>
      {filters > 0 && <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 4, paddingHorizontal: 14, borderRadius: 10, backgroundColor: K.cream }}><T s={14}>{filters} filter{filters > 1 ? 's' : ''} applied</T><T s={14} w={600} c={K.maroon} onPress={clear} style={{ padding: 10 }}>Clear All</T></View>}
      <Pills><Pill label={`All (${menu.length})`} on={category === 'all'} onPress={() => setCategory('all')} />{(uniqueCategories(menu) as string[]).map((c) => <Pill key={c} label={`${categoryLabel(c)} (${menu.filter((d) => isSameCategory(d.category, c)).length})`} on={isSameCategory(category, c)} onPress={() => setCategory(c)} />)}</Pills>
      <View><View style={{ flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', gap: 12 }}><T head serif s={24}>{category === 'all' ? 'All Dishes' : categoryLabel(category)}</T>{status === 'ready' && <T s={14} c={K.muted} live>{shown.length} items found</T>}</View>{search ? <T s={14} c={K.muted}>Results for "{search}"</T> : null}</View>
      {status === 'loading' && <Loading />}
      {status === 'error' && <EmptyNote><T w={600} s={18}>We couldn't load the menu</T><T c={K.soft} center>Please check your connection and try again.</T><Btn label='Try Again' onPress={() => { refresh() }} /></EmptyNote>}
      {status === 'ready' && !shown.length && <EmptyNote><Icon name='search' size={40} color={K.muted} /><T w={600} s={18}>No dishes found</T><T c={K.soft} center>We couldn't find any dishes matching your criteria. Try adjusting your filters.</T><Btn label='Clear All Filters' onPress={clear} /></EmptyNote>}
    </View>
  )
  const end = (
    <View style={{ gap: 28, paddingTop: 30 }}>
      {coupon && <View style={[{ alignItems: 'center', gap: 10, padding: 26, borderRadius: 20, backgroundColor: K.maroon }, gradient(G.promo)]}>
        <View style={{ paddingVertical: 4, paddingHorizontal: 10, borderRadius: 4, backgroundColor: 'rgba(255,255,255,.2)' }}><T s={12} w={700} c={K.white}>{coupon.text}</T></View><T s={22} w={700} c={K.white} center>{coupon.title}</T><T s={15} c={K.white} center>Use code {coupon.code} in your cart</T>
        <Tap label='Order Now' onPress={() => list.current?.scrollToOffset({ offset: 0, animated: true })} style={{ minHeight: 44, justifyContent: 'center', marginTop: 6, paddingHorizontal: 32, borderRadius: 8, backgroundColor: K.white }}><T s={15} w={600} c='#8a5a24'>Order Now</T></Tap><T s={30} style={{ opacity: 0.5, letterSpacing: 26 }}>🍔🍕🍜</T>
      </View>}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12, paddingBottom: 44 }}>{[['🍽️', menu.length, 'Dishes Available'], ['🚀', '25 min', 'Avg Delivery'], ['📅', '7 days', 'Open All Week']].map(([emoji, n, label]) => <View key={label} style={[card, { width: (inner - 12) / 2, alignItems: 'center', gap: 4, paddingVertical: 18 }]}><T s={26}>{emoji}</T><T s={19} w={700}>{n}</T><T s={13} c={K.muted}>{label}</T></View>)}</View>
      <View style={{ marginHorizontal: -16 }}><Footer /></View>
    </View>
  )
  return (
    <KeyboardAvoidingView behavior='padding' style={{ flex: 1, backgroundColor: K.white }}>
      <Offline />
      <FlatList ref={list} key={columns} numColumns={columns} data={status === 'ready' ? shown : []} keyExtractor={(d) => d._id} ListHeaderComponent={top} ListFooterComponent={end} keyboardShouldPersistTaps='handled'
        initialNumToRender={6} maxToRenderPerBatch={6} windowSize={7} contentContainerStyle={{ width: '100%', maxWidth: 1272, alignSelf: 'center', paddingHorizontal: 16 }} columnWrapperStyle={columns > 1 ? { gap: 18 } : undefined}
        refreshControl={<RefreshControl refreshing={pulling} colors={[K.maroon]} tintColor={K.maroon} onRefresh={() => { setPulling(true); refresh().finally(() => setPulling(false)) }} />}
        renderItem={({ item }) => <View style={{ width: (inner - 18 * (columns - 1)) / columns, marginBottom: 18 }}><DishCard dish={item} row={rows} /></View>} />
      <WhatsApp />
    </KeyboardAvoidingView>
  )
}
