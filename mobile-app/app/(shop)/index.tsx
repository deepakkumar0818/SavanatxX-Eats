import { useState } from 'react'
import { useWindowDimensions, View } from 'react-native'
import { openStatus, restaurant } from '@site/config/restaurant'
import { GALLERY } from '@site/content/gallery'
import { POSTS } from '@site/content/posts'
import { CATEGORIES, categoryLink } from '@site/utils/category'
import { DishCard, isAvailable } from '@/shop/dish'
import { Coupon, EventCards, LoyaltyDetails, PhotoGrid, PostCards, ReserveBar } from '@/shop/parts'
import { Page } from '@/shop/shell'
import { useMenu, useOffers, type Dish } from '@/shop/store'
import { Btn, card, Entry, EmptyNote, go, gradient, Grid, Icon, K, Loading, Photo, Pill, Pills, Section, SectionTop, T, Tap, TextLink, useWide, type IconName } from '@/shop/ui'

const POPULAR = ['Pizza', 'Main Course', 'Burgers', 'Pasta', 'Desserts']
const WAYS: { icon: IconName; title: string; points: string[]; link: string; action: string }[] = [
  { icon: 'qr', title: 'Dine In', points: ['Scan the QR code on your table', 'Order without waiting', 'Pay online when you are done'], link: '/scan', action: 'Scan your table' },
  { icon: 'bag', title: 'Order at Home', points: ['Browse the full menu', 'Fill your cart', 'We deliver it hot to your door'], link: '/menu', action: 'View menu' },
  { icon: 'party', title: 'Celebrate With Us', points: ['Birthdays', 'Family dinners', 'Corporate events'], link: '/events', action: 'Plan a party' },
]
const FILTERS: Record<string, (d: Dish) => boolean> = { All: () => true, Veg: (d) => d.isVeg, 'Non-Veg': (d) => !d.isVeg, Bestsellers: (d) => d.isBestseller, 'New Arrivals': (d) => d.markedNew }
const STORY = [['Fresh ingredients', 'Chosen with care and cooked to order.'], ['Experienced chefs', 'A kitchen that tastes everything before you do.'], ['Real hospitality', 'Someone to welcome you, and to ask how it was.']]
const REASONS: [IconName, string, string][] = [['leaf', 'Fresh Ingredients', 'Vegetables, herbs and meat chosen for the day’s cooking.'], ['truck', 'Fast Delivery', 'Most orders reach your door in 25 to 30 minutes.'], ['chef', 'Expert Chefs', 'An experienced kitchen that cooks every dish to order.'], ['shield', 'Quality Promise', 'Something not right? Tell us and we will put it right.']]

/** Best dishes first, taking turns between categories so the row is not eight salads. */
function pick(dishes: Dish[], count: number) {
  const score = (d: Dish) => (d.isBestseller ? 10 : 0) + (d.rating || 0)
  const taken: Record<string, number> = {}
  return [...dishes].sort((a, b) => score(b) - score(a)).map((dish) => ({ dish, turn: (taken[dish.category] = (taken[dish.category] ?? 0) + 1) })).sort((a, b) => a.turn - b.turn).slice(0, count).map(({ dish }) => dish)
}

export default function Home() {
  const { refresh } = useMenu()
  return (
    <Page waits onRefresh={refresh}>
      <Hero />
      <Ways />
      <Categories />
      <Popular />
      <Offers />
      <Story />
      <Section><SectionTop title='Gallery' text='A look around the house.'><TextLink label='See all photos' to='/gallery' /></SectionTop><PhotoGrid photos={GALLERY.slice(0, 6)} featured /></Section>
      <Section top={0}><SectionTop title='From Our Kitchen' text='Notes on food, coffee and good evenings.'><TextLink label='Read the blog' to='/blog' /></SectionTop><PostCards posts={POSTS.slice(0, 4)} /></Section>
      <Section top={0}><SectionTop title='Events & Celebrations' text='Tell us the date and the number of guests. We will help with the rest.'><Btn label='Book Your Event' to='/events' style={{ marginTop: 8 }} /></SectionTop><EventCards /></Section>
      <ReserveBar />
      <Section><SectionTop center title='Why Order From Us' /><View style={{ gap: 32 }}>{REASONS.map(([icon, title, text]) => <View key={title} style={{ alignItems: 'center' }}><Icon name={icon} size={34} color={K.maroon} /><T s={20} w={600} style={{ marginTop: 14, marginBottom: 6 }}>{title}</T><T c={K.soft} center style={{ maxWidth: 260 }}>{text}</T></View>)}</View></Section>
      <Section back={K.cream}><SectionTop title='Come Back, Get More' text='Sign in when you order and rewards add up by themselves.'><TextLink label='See Offers & Rewards' to='/offers' /></SectionTop><LoyaltyDetails /></Section>
    </Page>
  )
}

function Hero() {
  const [search, setSearch] = useState('')
  const { width } = useWindowDimensions()
  const status = openStatus()
  const find = () => go(search.trim() ? `/menu?q=${encodeURIComponent(search.trim())}` : '/menu')
  const height = Math.min(width * 0.8, 460)
  return (
    <>
      <View style={{ backgroundColor: K.dark, paddingBottom: 96 }}>
        <Photo src={require('../../assets/hero.webp')} alt='Pasta and a cold drink on a dark wooden table beside the glowing sign of The Coterie House' style={{ width: '100%', height }} />
        <View pointerEvents='none' style={[{ position: 'absolute', top: 0, left: 0, right: 0, height: height + 2 }, gradient(`linear-gradient(180deg, rgba(43,16,14,0) 62%, ${K.dark} 100%)`)]} />
        <View style={{ width: '100%', maxWidth: 640, alignSelf: 'center', marginTop: -14, paddingHorizontal: 16 }}>
          <T s={14} w={600} c={K.gold} style={{ letterSpacing: 2.5 }}>DINE • ORDER • CELEBRATE</T>
          <T head serif s={38} lh={42} c={K.white} style={{ marginTop: 14, marginBottom: 16 }}>Order Delicious Food Online</T>
          <T s={17} lh={27} c='#f4e6da'>Freshly cooked favourites from our kitchen, brought to your door or served at your table.</T>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 28, padding: 6, paddingLeft: 16, borderRadius: 999, backgroundColor: K.white }}>
            <Icon name='search' color={K.soft} />
            <Entry label='Search for a dish or cuisine' placeholder='Search for a dish or cuisine' value={search} onChange={setSearch} onSubmit={find} style={{ flex: 1, minWidth: 0, minHeight: 46, paddingHorizontal: 8, borderWidth: 0, backgroundColor: 'transparent' }} />
            <Tap label='Search' onPress={find} style={{ minHeight: 46, justifyContent: 'center', paddingHorizontal: 18, borderRadius: 999, backgroundColor: K.maroon }}><T s={15} w={600} c={K.white}>Search</T></Tap>
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 16 }}>{POPULAR.map((name) => <Tap key={name} role='link' label={name} onPress={() => go(categoryLink(name))} style={{ paddingVertical: 9, paddingHorizontal: 16, borderWidth: 1, borderColor: 'rgba(255,255,255,.32)', borderRadius: 999 }}><T s={14} c={K.white}>{name}</T></Tap>)}</View>
          <View style={{ flexDirection: 'row', gap: 14, marginTop: 30 }}><Btn grow kind='gold' label='View Full Menu' to='/menu' /><Btn grow kind='light' label='Book a Table' to='/book-table' /></View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 24 }}><View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: status.open ? '#6fcf7c' : '#e07a5f' }} /><T s={15} c={K.white}>{status.text}</T></View>
        </View>
      </View>
      <View style={[card, { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', width: width - 32, maxWidth: 1240, alignSelf: 'center', marginTop: -62, marginBottom: 48, paddingVertical: 26, borderRadius: 24, boxShadow: '0 20px 50px rgba(43, 16, 14, .16)' }]}>
        {restaurant.stats.map(({ icon, value, label }, i) => <View key={label} style={{ width: width > 560 ? '33.3%' : i === 2 ? '100%' : '50%', alignItems: 'center', gap: 4, marginTop: width <= 560 && i === 2 ? 24 : 0, borderLeftWidth: i === 1 || (width > 560 && i === 2) ? 1 : 0, borderLeftColor: K.line }}><Icon name={icon as IconName} size={26} color={K.maroon} /><T s={19} w={700}>{value}</T><T s={14} c={K.soft}>{label}</T></View>)}
      </View>
    </>
  )
}
function Ways() {
  const { cols } = useWide()
  return (
    <Section back={K.dark}>
      <SectionTop center light title='Enjoy The Coterie House Your Way' text='At our table, at yours, or with everyone you love.' />
      <Grid cols={cols(1, 1, 3)} gap={24}>{WAYS.map(({ icon, title, points, link, action }) => (
        <View key={title} style={{ paddingVertical: 32, paddingHorizontal: 28, borderWidth: 1, borderColor: 'rgba(232,183,106,.28)', borderRadius: 24, backgroundColor: '#3a1714' }}>
          <Icon name={icon} size={36} color={K.gold} /><T serif s={27} c={K.white} style={{ marginTop: 20, marginBottom: 12 }}>{title}</T>
          <View style={{ gap: 8, marginBottom: 28 }}>{points.map((p) => <View key={p} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}><View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: K.gold }} /><T c={K.sand}>{p}</T></View>)}</View>
          <Btn kind='gold' label={action} to={link} />
        </View>
      ))}</Grid>
    </Section>
  )
}
function Categories() {
  const { cols } = useWide()
  return <Section><SectionTop title='Explore Our Menu' text='Breakfast to dessert. Pick a category to see its dishes.'><TextLink label='View All Categories' to='/menu' /></SectionTop><Grid cols={cols(3, 4, 6)} gap={16}>{CATEGORIES.map(({ name, image }) => <Tap key={name} role='link' label={name} onPress={() => go(categoryLink(name))} style={{ alignItems: 'center', gap: 10, marginBottom: 8 }}><Photo src={image} style={{ width: '100%', maxWidth: 160, aspectRatio: 1, borderRadius: 999 }} /><T s={15} w={500} center>{name}</T></Tap>)}</Grid></Section>
}
function Popular() {
  const { menu, status, refresh } = useMenu()
  const [filter, setFilter] = useState('All')
  const { cols } = useWide()
  const dishes = pick(menu.filter((d) => isAvailable(d) && FILTERS[filter](d)), 8)
  return (
    <Section back={K.cream}>
      <SectionTop title='From Our Menu' text='Not sure where to begin? Start with these.'><TextLink label='View All' to='/menu' /></SectionTop>
      <View style={{ marginBottom: 28 }}><Pills>{Object.keys(FILTERS).filter((name) => name === filter || menu.some(FILTERS[name])).map((name) => <Pill key={name} label={name} on={filter === name} onPress={() => setFilter(name)} />)}</Pills></View>
      {status === 'loading' && <Loading />}
      {status === 'error' && <EmptyNote><T c={K.soft} center>We couldn't load the menu. Please check your connection.</T><Btn label='Try again' onPress={() => { refresh() }} /></EmptyNote>}
      {status === 'ready' && !dishes.length && <EmptyNote><T c={K.soft} center>No dishes here right now. Try another filter.</T></EmptyNote>}
      <Grid cols={cols(1, 2, 3)}>{dishes.map((dish) => <DishCard key={dish._id} dish={dish} />)}</Grid>
    </Section>
  )
}
function Offers() {
  const [main, ...others] = useOffers()?.coupons ?? []
  return (
    <Section>
      <View style={{ paddingVertical: 32, paddingHorizontal: 28, borderRadius: 32, backgroundColor: K.maroon }}>
        <T head serif s={34} lh={38} c={K.white}>{main ? main.title : 'Offers & Rewards'}</T>
        <T s={18} lh={27} c='#f7dfd0' style={{ marginTop: 14, marginBottom: 24 }}>{main ? 'Copy the code, fill your cart and enter it before you pay.' : 'Coupons and points for every order.'}</T>
        {main && <View style={{ marginBottom: 24 }}><Coupon {...main} title='Your code' /></View>}
        <Btn kind='gold' label='Order Now' to='/menu' />
        {others.length > 0 && <View style={{ gap: 14, marginTop: 40 }}>{others.map((c) => <Coupon key={c.code} {...c} />)}</View>}
      </View>
    </Section>
  )
}
const Story = () => (
  <Section top={0} style={{ maxWidth: 760 }}>
    <View style={{ paddingRight: '18%', paddingBottom: '18%' }}><Photo src='/images/site/gallery/dining-room.webp' alt='Dining room with booths and hanging plants' style={{ width: '100%', aspectRatio: 0.926, borderRadius: 28 }} /><Photo src='/images/site/gallery/chef-flame.webp' alt='Chef cooking over an open flame' style={{ position: 'absolute', right: 0, bottom: 0, width: '54%', aspectRatio: 1, borderWidth: 8, borderColor: K.white, borderRadius: 28 }} /></View>
    <T head serif s={32} c={K.maroon} style={{ marginTop: 32, marginBottom: 18 }}>The Coterie House</T>
    <T s={17} lh={29} c={K.soft} style={{ marginBottom: 14 }}>A coterie is a small circle of people who enjoy the same things. Ours gathers around a table: neighbours, families, colleagues and first-time guests.</T>
    <T s={17} lh={29} c={K.soft}>Our philosophy is simple. Cook with care, serve with warmth and let nobody leave hungry.</T>
    <View style={{ gap: 14, marginTop: 26, marginBottom: 32 }}>{STORY.map(([a, b]) => <View key={a} style={{ paddingLeft: 18, borderLeftWidth: 3, borderLeftColor: K.gold }}><T w={600}>{a}</T><T c={K.soft}>{b}</T></View>)}</View>
    <Btn label='Know More About Us' to='/our-story' />
  </Section>
)
