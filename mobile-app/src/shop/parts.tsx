import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Modal, View } from 'react-native'
import * as Clipboard from 'expo-clipboard'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { EVENT_TYPES } from '@site/content/events'
import { formatPostDate, type POSTS } from '@site/content/posts'
import { localToday, TIME_SLOTS } from '@site/utils/timeSlots'
import { toast } from '../ui/toast'
import { useOffers, type Offers } from './store'
import { Btn, Choose, Entry, go, Grid, Icon, K, Label, Photo, Section, T, Tap, TextLink, useWide, type IconName } from './ui'

/** A coupon that can be copied. Coupons come from the staff screens, so what is shown always works in the cart. */
export function Coupon({ code, title, text, line }: { code: string; title: string; text: string; line?: boolean }) {
  const [copied, setCopied] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])
  const copy = async () => {
    try { await Clipboard.setStringAsync(code); setCopied(true); clearTimeout(timer.current); timer.current = setTimeout(() => setCopied(false), 2500) } catch { toast(`Your code is ${code}. Enter it in your cart.`) }
  }
  return (
    <View style={{ gap: 2, paddingVertical: 18, paddingHorizontal: 20, borderRadius: 18, borderWidth: line ? 1 : 0, borderColor: K.line, backgroundColor: K.white }}>
      <T s={18} w={600}>{title}</T><T s={14} c={K.soft}>{text}</T>
      <Tap label={`Copy code ${code}`} onPress={() => { copy() }} style={{ alignItems: 'center', gap: 2, minHeight: 52, marginTop: 10, paddingVertical: 8, borderWidth: 1.5, borderStyle: 'dashed', borderColor: K.maroon, borderRadius: 12, backgroundColor: K.cream }}>
        <T s={15} w={700} c={K.maroon} style={{ letterSpacing: 0.6 }}>{code}</T><View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}><Icon name={copied ? 'check' : 'copy'} size={16} color={K.maroon} /><T s={13} c={K.maroon} live>{copied ? 'Copied' : 'Copy'}</T></View>
      </Tap>
    </View>
  )
}

export const EventCards = () => {
  const { cols } = useWide()
  return <Grid cols={cols(1, 2, 3)} gap={28}>{EVENT_TYPES.map(({ name, text, image }) => <Tap key={name} role='link' label={name} onPress={() => go(`/events?type=${encodeURIComponent(name)}`)}><Photo src={image} style={{ width: '100%', aspectRatio: 1.6, borderRadius: 20 }} /><T serif s={23} style={{ marginTop: 14, marginBottom: 4 }}>{name}</T><T c={K.soft}>{text}</T></Tap>)}</Grid>
}
export const PostCards = ({ posts }: { posts: typeof POSTS }) => {
  const { cols } = useWide()
  return <Grid cols={cols(1, 2)} gap={28}>{posts.map(({ slug, title, date, image, imageAlt }) => <Tap key={slug} role='link' label={title} onPress={() => go(`/blog/${slug}`)}><Photo src={image} alt={imageAlt} style={{ width: '100%', aspectRatio: 4 / 3, borderRadius: 20 }} /><T s={14} c={K.soft} style={{ marginTop: 16 }}>{formatPostDate(date)}</T><T serif s={23} style={{ marginTop: 6, marginBottom: 8 }}>{title}</T><TextLink label='Read More' to={`/blog/${slug}`} /></Tap>)}</Grid>
}

type Picture = { src: string; alt: string; group: string }
/** Photos that open in a large view. */
export function PhotoGrid({ photos, featured }: { photos: Picture[]; featured?: boolean }) {
  const [shown, setShown] = useState<number | null>(null)
  const { inner } = useWide()
  const { top, bottom } = useSafeAreaInsets()
  const half = Math.floor((inner - 16) / 2)
  const step = (by: number) => setShown((i) => ((i ?? 0) + by + photos.length) % photos.length)
  const round = (label: string, icon: IconName, onPress: () => void, style: object) => <Tap label={label} onPress={onPress} style={{ position: 'absolute', width: 48, height: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 24, backgroundColor: K.white, ...style }}><Icon name={icon} color={K.dark} /></Tap>
  return (
    <>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 16 }}>
        {photos.map(({ src, alt, group }, i) => { const wide = featured && (i === 0 || i === 5); return (
          <Tap key={src} label={`Open photo: ${alt}`} onPress={() => setShown(i)} style={{ width: wide ? inner : half, borderRadius: 20, overflow: 'hidden' }}>
            <Photo src={src} style={{ width: '100%', aspectRatio: featured && i === 5 ? 2 : 4 / 3 }} />
            <View style={{ position: 'absolute', left: 12, bottom: 12, paddingVertical: 5, paddingHorizontal: 14, borderRadius: 999, backgroundColor: 'rgba(43,16,14,.78)' }}><T s={14} c={K.white}>{group}</T></View>
          </Tap>
        ) })}
      </View>
      {shown !== null && (
        <Modal visible transparent animationType='fade' statusBarTranslucent navigationBarTranslucent onRequestClose={() => setShown(null)}>
          <View accessibilityViewIsModal style={{ flex: 1, justifyContent: 'center', padding: 12, backgroundColor: 'rgba(20,7,5,.94)' }}>
            <Photo src={photos[shown].src} alt={photos[shown].alt} style={{ width: '100%', maxWidth: 1100, alignSelf: 'center', aspectRatio: 1.34, borderRadius: 18 }} />
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 16, padding: 14 }}><T c={K.white} style={{ flex: 1 }}>{photos[shown].alt}</T><T c={K.white}>{shown + 1} / {photos.length}</T></View>
            {round('Close', 'close', () => setShown(null), { top: top + 12, right: 16 })}{round('Previous photo', 'back', () => step(-1), { bottom: bottom + 30, left: 24 })}{round('Next photo', 'arrow', () => step(1), { bottom: bottom + 30, right: 24 })}
          </View>
        </Modal>
      )}
    </>
  )
}

export const GUESTS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n): [string, string] => [String(n), `${n} ${n === 1 ? 'guest' : 'guests'}`])
/** Starts a reservation. The booking page opens with these choices and shows the free tables. */
export function ReserveBar() {
  const [date, setDate] = useState('')
  const [time, setTime] = useState('')
  const [guests, setGuests] = useState('2')
  return (
    <Section back={K.maroon}>
      <T head serif s={34} c={K.white} center style={{ maxWidth: 300, alignSelf: 'center', marginBottom: 28 }}>Reserve Your Table Today!</T>
      <View style={{ width: '100%', maxWidth: 620, alignSelf: 'center', gap: 16 }}>
        <View><Label light>Date</Label><Entry label='Date' type='date' value={date} min={localToday()} onChange={setDate} /></View>
        <View style={{ flexDirection: 'row', gap: 14 }}><View style={{ flex: 1 }}><Label light>Time</Label><Choose label='Time' value={time} onChange={setTime} options={TIME_SLOTS} placeholder='Choose a time' /></View><View style={{ flex: 1 }}><Label light>Guests</Label><Choose label='Guests' value={guests} onChange={setGuests} options={GUESTS} /></View></View>
        <Btn kind='gold' label='Book a Table' style={{ alignSelf: 'stretch' }} onPress={() => (date && time ? go(`/book-table?date=${date}&time=${encodeURIComponent(time)}&guests=${guests}`) : toast('Please choose a date and a time.', 'bad'))} />
      </View>
    </Section>
  )
}

export function Levels({ loyalty, current }: { loyalty: Offers['loyalty']; current?: string }) {
  return (
    <View style={{ gap: 14 }}>
      {loyalty.levels.map(({ name, from, percent }, i) => {
        const [back, text, crown] = [[K.white, K.ink, K.ink], [K.gold, K.ink, K.ink], [K.dark, K.white, K.gold]][Math.min(i, 2)]
        return (
          <View key={name} style={{ gap: 6, paddingVertical: 24, paddingHorizontal: 20, borderRadius: 22, backgroundColor: back, borderWidth: current === name ? 3 : 0, borderColor: K.maroon }}>
            <Icon name='crown' size={26} color={crown} fill={i > 0} /><T serif s={25} c={text}>{name}</T>
            <T s={14} c={text} style={{ opacity: 0.82 }}>{from === 0 ? 'From your first order' : `From ${from.toLocaleString('en-IN')} points earned`}</T><T w={600} c={text}>{percent ? `${percent}% off every order` : 'Points on every order'}</T>
            {current === name && <View style={{ position: 'absolute', top: 12, right: 12, paddingVertical: 3, paddingHorizontal: 10, borderRadius: 999, backgroundColor: K.maroon }}><T s={12} c={K.white}>Your level</T></View>}
          </View>
        )
      })}
    </View>
  )
}
export function LoyaltyDetails() {
  const offers = useOffers()
  const birthday = offers?.coupons.find(({ code }) => code.startsWith('BIRTHDAY'))
  const benefits: [IconName, string, string][] = [
    ['coins', 'Earn on every order', offers ? `${offers.loyalty.pointsPer100} points for every ₹100, added when your order is delivered.` : 'Points are added when your order is delivered.'],
    ['wallet', 'Redeem in your cart', offers ? `100 points take ₹${100 * offers.loyalty.pointValue} off your next order.` : 'Use your points to pay for part of an order.'],
    ['percent', 'Member-only discounts', 'Higher levels save on every order, without a code.'],
    ['gift', 'Birthday reward', birthday ? `${birthday.title} with the code ${birthday.code}.` : 'A treat from us when your day comes round.'],
  ]
  return <View style={{ gap: 36 }}><View style={{ gap: 24 }}>{benefits.map(([icon, title, text]) => <View key={title} style={{ flexDirection: 'row', gap: 18 }}><Icon name={icon} size={28} color={K.maroon} /><View style={{ flex: 1 }}><T s={19} w={600}>{title}</T><T c={K.soft}>{text}</T></View></View>)}</View>{offers && <Levels loyalty={offers.loyalty} />}</View>
}
/** Shown instead of a page that needs a login. */
export const Centered = ({ children }: { children: ReactNode }) => <View style={{ alignItems: 'center' }}>{children}</View>
