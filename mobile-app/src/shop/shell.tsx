import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { BackHandler, KeyboardAvoidingView, Linking, Pressable, RefreshControl, ScrollView, View, type ScrollViewInstance } from 'react-native'
import { usePathname } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Svg, { Path } from 'react-native-svg'
import { openingHours, restaurant, telLink } from '@site/config/restaurant'
import { CATEGORIES, categoryLink } from '@site/utils/category'
import { useNetwork } from '../lib/network'
import { openLogin, signOut, useCount, useShop } from './store'
import { go, Icon, K, Logo, Section, T, Tap, useWide, type IconName } from './ui'

const NAV: [string, string][] = [['/', 'Home'], ['/menu', 'Menu'], ['/book-table', 'Book a Table'], ['/events', 'Events'], ['/our-story', 'Our Story'], ['/gallery', 'Gallery'], ['/blog', 'Blog'], ['/contact', 'Contact Us']]
const ACCOUNT: [string, string, IconName][] = [['/account', 'My Account', 'user'], ['/myorders', 'Orders', 'bag'], ['/my-bookings', 'My Bookings', 'calendar'], ['/favourites', 'Favourites', 'heart']]
const social = { ...restaurant.social, whatsapp: restaurant.whatsapp && `https://wa.me/${restaurant.whatsapp}` } as Record<string, string>
const SOCIAL: [string, string][] = [['instagram', 'Instagram'], ['facebook', 'Facebook'], ['youtube', 'YouTube'], ['linkedin', 'LinkedIn'], ['whatsapp', 'WhatsApp']]
export const visit = (url: string) => { Linking.openURL(url).catch(() => {}) }
export const Social = ({ size, color, round }: { size: number; color: string; round?: boolean }) => <>{SOCIAL.filter(([key]) => social[key]).map(([key, label]) => <Tap key={key} role='link' label={label} onPress={() => visit(social[key])} style={round ? { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: 'rgba(232,183,106,.4)', borderRadius: 22 } : { padding: 8 }}><Icon name={key as IconName} size={size} color={color} /></Tap>)}</>

/** The dark bar and the white header of the website, with its two menus. Stays while the pages change below it. */
export function Header() {
  const { top } = useSafeAreaInsets()
  const path = usePathname()
  const count = useCount()
  const { token, ready } = useShop()
  const [open, setOpen] = useState<'' | 'menu' | 'profile'>('')
  const [height, setHeight] = useState(0)
  const [kinds, setKinds] = useState(false)
  const { width } = useWide()
  useEffect(() => { setOpen('') }, [path])
  useEffect(() => {
    if (!open) return undefined
    const back = BackHandler.addEventListener('hardwareBackPress', () => { setOpen(''); return true })
    return () => back.remove()
  }, [open])
  const visitPage = (to: string) => { setOpen(''); setKinds(false); go(to) }
  const current = (to: string) => (to === '/' ? path === '/' : path === to || path.startsWith(`${to}/`))
  const button = { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' } as const
  return (
    <View style={{ zIndex: 20 }}>
      <View onLayout={(e) => setHeight(e.nativeEvent.layout.height)} style={{ backgroundColor: K.white, boxShadow: '0 1px 0 rgba(43,16,14,.08)' }}>
        <View style={{ paddingTop: top, backgroundColor: K.dark }}>
          <View style={{ minHeight: 34, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16 }}>
            <Tap role='link' label={`Call ${restaurant.phone}`} onPress={() => visit(telLink)} style={{ minHeight: 34, flexDirection: 'row', alignItems: 'center', gap: 8 }}><Icon name='phone' size={15} color={K.gold} /><T s={13} c='#f3dfc4'>{restaurant.phone}</T></Tap>
            <View style={{ flexDirection: 'row', gap: 8 }}><Social size={16} color={K.gold} /></View>
          </View>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: width < 360 ? 8 : 16, paddingVertical: 7 }}>
          <Tap role='link' label='The Coterie House, home' onPress={() => visitPage('/')}><Logo height={58} /></Tap>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Tap role='link' label='Search dishes' onPress={() => visitPage('/menu?focus=search')} style={button}><Icon name='search' size={22} /></Tap>
            <Tap role='link' label={`Cart, ${count} item${count === 1 ? '' : 's'}`} onPress={() => visitPage('/cart')} style={button}><Icon name='bag' size={22} />{count > 0 && <View style={{ position: 'absolute', top: 0, right: 0, minWidth: 20, height: 20, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4, borderWidth: 2, borderColor: K.white, borderRadius: 10, backgroundColor: K.maroon }}><T s={11} lh={14} w={700} c={K.white}>{count > 99 ? '99+' : count}</T></View>}</Tap>
            {token ? <Tap label='Account menu' on={open === 'profile'} onPress={() => setOpen(open === 'profile' ? '' : 'profile')} style={button}><Icon name='user' size={22} /></Tap>
              : <Tap label='Sign In' disabled={!ready} onPress={() => { setOpen(''); openLogin() }} style={{ minHeight: 40, justifyContent: 'center', marginLeft: 2, paddingHorizontal: 16, borderRadius: 999, backgroundColor: K.maroon }}><T s={14} w={600} c={K.white}>Sign In</T></Tap>}
            <Tap label={open === 'menu' ? 'Close menu' : 'Open menu'} on={open === 'menu'} onPress={() => setOpen(open === 'menu' ? '' : 'menu')} style={button}><Icon name={open === 'menu' ? 'close' : 'menu'} size={24} /></Tap>
          </View>
        </View>
      </View>
      {open !== '' && <Dropdown top={height} onClose={() => setOpen('')} narrow={open === 'profile'}>
        {open === 'menu' ? <>
          {NAV.map(([to, label]) => (
            <View key={to}>
              <View style={{ flexDirection: 'row' }}>
                <Tap role='link' label={label} on={current(to)} onPress={() => visitPage(to)} style={{ flex: 1, paddingVertical: 12, paddingHorizontal: 12, borderRadius: 10, backgroundColor: current(to) ? K.cream : undefined }}><T s={17} w={current(to) ? 600 : 400} c={current(to) ? K.maroon : K.ink}>{label}</T></Tap>
                {to === '/menu' && <Tap label='Show categories' on={kinds} onPress={() => setKinds(!kinds)} style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center', transform: [{ rotate: kinds ? '180deg' : '0deg' }] }}><Icon name='down' size={16} /></Tap>}
              </View>
              {to === '/menu' && kinds && <View style={{ flexDirection: 'row', flexWrap: 'wrap', paddingLeft: 12, paddingBottom: 8 }}>
                {CATEGORIES.map(({ name }) => <Tap key={name} role='link' label={name} onPress={() => visitPage(categoryLink(name))} style={{ width: '50%', paddingVertical: 10, paddingHorizontal: 12 }}><T>{name}</T></Tap>)}
                <Tap role='link' label='Offers & Rewards' onPress={() => visitPage('/offers')} style={{ width: '100%', marginTop: 6, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 10, backgroundColor: K.cream }}><T w={600} c={K.maroon}>Offers & Rewards</T></Tap>
              </View>}
            </View>
          ))}
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 8, paddingTop: 12, borderTopWidth: 1, borderTopColor: K.line }}>
            <Tap role='link' label='Scan table QR' onPress={() => visitPage('/scan')} style={{ flex: 1, minHeight: 50, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 999, backgroundColor: K.gold }}><Icon name='qr' color={K.dark} /><T s={15} w={600} c={K.dark}>Scan table QR</T></Tap>
            <Tap role='link' label='Staff login' onPress={() => visitPage('/staff')} style={{ minHeight: 50, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 18 }}><Icon name='lock' size={17} color={K.soft} /><T s={15} w={500} c={K.soft}>Staff login</T></Tap>
          </View>
        </> : <>
          {ACCOUNT.map(([to, label, icon]) => <Tap key={to} role='link' label={label} onPress={() => visitPage(to)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12 }}><Icon name={icon} size={18} /><T s={15}>{label}</T></Tap>)}
          <Tap label='Logout' onPress={() => { visitPage('/'); signOut() }} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12 }}><Icon name='logout' size={18} /><T s={15}>Logout</T></Tap>
        </>}
      </Dropdown>}
    </View>
  )
}
function Dropdown({ top, narrow, onClose, children }: { top: number; narrow: boolean; onClose: () => void; children: ReactNode }) {
  return (
    <>
      <Pressable accessible={false} onPress={onClose} style={{ position: 'absolute', top, left: 0, right: 0, height: 3000 }} />
      <View style={[{ position: 'absolute', top, right: narrow ? 12 : 0, backgroundColor: K.white, boxShadow: '0 18px 32px rgba(43,16,14,.18)' }, narrow ? { width: 210, padding: 8, borderRadius: 16 } : { left: 0 }]}>
        <ScrollView style={narrow ? undefined : { maxHeight: 560 }} contentContainerStyle={narrow ? undefined : { paddingTop: 8, paddingHorizontal: 12, paddingBottom: 16 }}>{children}</ScrollView>
      </View>
    </>
  )
}

const COMPANY: [string, string][] = [['/', 'Home'], ['/menu', 'Menu'], ['/our-story', 'Our Story'], ['/gallery', 'Gallery'], ['/events', 'Events'], ['/blog', 'Blog'], ['/contact', 'Contact Us']]
const SUPPORT: [string, string][] = [['/faq', 'FAQ'], ['/myorders', 'Order Tracking'], ['/offers', 'Offers & Rewards'], ['/privacy', 'Privacy Policy'], ['/terms', 'Terms & Conditions'], ['/refund-policy', 'Refund Policy']]
const TAN = '#e9d6c6'
export function Footer() {
  const { bottom } = useSafeAreaInsets()
  const column = (title: string, links: [string, string][]) => <View style={{ flex: 1 }}><T head serif s={20} c={K.gold} style={{ marginBottom: 10 }}>{title}</T>{links.map(([to, label]) => <Tap key={to} role='link' label={label} onPress={() => go(to)} style={{ paddingVertical: 7 }}><T c={TAN}>{label}</T></Tap>)}</View>
  return (
    <Section back={K.dark} top={48} bottom={bottom} style={{ gap: 32 }}>
      <View>
        <View style={{ alignSelf: 'flex-start', paddingVertical: 10, paddingHorizontal: 14, borderRadius: 16, backgroundColor: K.white }}><Logo height={80} /></View>
        <T c={TAN} lh={26} style={{ marginTop: 20 }}>Good food, warm rooms and people who are glad you came. Dine with us, order in, or bring the whole party.</T>
        {SOCIAL.some(([key]) => social[key]) && <><T head serif s={20} c={K.gold} style={{ marginTop: 28, marginBottom: 12 }}>Follow Us</T><View style={{ flexDirection: 'row', gap: 10 }}><Social size={20} color={TAN} round /></View></>}
      </View>
      <View style={{ flexDirection: 'row', gap: 20 }}>{column('Company', COMPANY)}{column('Customer Support', SUPPORT)}</View>
      <View>
        <T head serif s={20} c={K.gold} style={{ marginBottom: 10 }}>Contact</T>
        <Tap role='link' label={restaurant.phone} onPress={() => visit(telLink)} style={{ paddingVertical: 7 }}><T c={TAN}>{restaurant.phone}</T></Tap>
        <Tap role='link' label={restaurant.email} onPress={() => visit(`mailto:${restaurant.email}`)} style={{ paddingVertical: 7 }}><T c={TAN}>{restaurant.email}</T></Tap>
        {restaurant.address.map((line) => <T key={line} c={TAN}>{line}</T>)}
        <T head serif s={20} c={K.gold} style={{ marginTop: 24, marginBottom: 10 }}>Opening Hours</T>
        {openingHours().map((line) => <T key={line} c={TAN} lh={28}>{line}</T>)}
      </View>
      <View style={{ marginTop: 10, paddingVertical: 22, borderTopWidth: 1, borderTopColor: 'rgba(232,183,106,.2)' }}><T s={14} c={TAN} center>© {new Date().getFullYear()} {restaurant.name}. All rights reserved.</T></View>
    </Section>
  )
}

export function WhatsApp({ hidden }: { hidden?: boolean }) {
  const { bottom } = useSafeAreaInsets()
  if (!restaurant.whatsapp || hidden) return null
  return (
    <Tap role='link' label='Chat with us on WhatsApp' onPress={() => visit(`https://wa.me/${restaurant.whatsapp}?text=${encodeURIComponent(`Hello ${restaurant.name}, I have a question.`)}`)} style={{ position: 'absolute', right: 14, bottom: bottom + 18, width: 56, height: 56, alignItems: 'center', justifyContent: 'center', borderRadius: 28, backgroundColor: '#128c4a', boxShadow: '0 6px 20px rgba(0,0,0,.25)' }}>
      <Svg width={28} height={28} viewBox='0 0 24 24' fill='none' stroke={K.white} strokeWidth={1.8} strokeLinejoin='round' strokeLinecap='round'><Path d='M3.5 20.5l1.3-4.4A8.5 8.5 0 1 1 8 19.3z' /><Path d='M9 8.2c-.6 3.4 3.4 7.4 6.8 6.8l.4-1.9-2.1-1-1 .9c-1-.5-1.6-1.1-2.1-2.1l.9-1-1-2.1z' fill={K.white} stroke='none' /></Svg>
    </Tap>
  )
}
export const Offline = () => (useNetwork((s) => s.online) ? null : <View accessibilityRole='alert' style={{ paddingVertical: 8, paddingHorizontal: 16, backgroundColor: '#fff4e0' }}><T s={14} c='#7a4b00' center>No internet connection. Orders and payments need one.</T></View>)

/** A page with the footer at its end. */
export function Page({ children, scroll, onRefresh, waits, footer = true }: { children: ReactNode; scroll?: RefObject<ScrollViewInstance | null>; onRefresh?: () => Promise<unknown>; waits?: boolean; footer?: boolean }) {
  const [pulling, setPulling] = useState(false)
  const [away, setAway] = useState(false)
  const far = useRef(false)
  return (
    <KeyboardAvoidingView behavior='padding' style={{ flex: 1, backgroundColor: K.white }}>
      <Offline />
      <ScrollView ref={scroll} keyboardShouldPersistTaps='handled' scrollEventThrottle={100}
        onScroll={waits ? (e) => { const now = e.nativeEvent.contentOffset.y > 300; if (now !== far.current) { far.current = now; setAway(now) } } : undefined}
        refreshControl={onRefresh ? <RefreshControl refreshing={pulling} colors={[K.maroon]} tintColor={K.maroon} onRefresh={() => { setPulling(true); onRefresh().finally(() => setPulling(false)) }} /> : undefined}>
        <View style={{ minHeight: 420 }}>{children}</View>
        {footer && <Footer />}
      </ScrollView>
      <WhatsApp hidden={waits && !away} />
    </KeyboardAvoidingView>
  )
}
