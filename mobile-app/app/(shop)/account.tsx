import { useState } from 'react'
import { View } from 'react-native'
import type { Row as Data } from '@/lib/api'
import { localToday } from '@site/utils/timeSlots'
import { success } from '@/lib/feel'
import { toast } from '@/ui/toast'
import { OrderNews } from '@/shop/orderPages'
import { Levels } from '@/shop/parts'
import { Page } from '@/shop/shell'
import { call, openLogin, saveUser, signOut, useMine, useOffers, useShop } from '@/shop/store'
import { Btn, EmptyNote, Entry, go, Icon, K, Label, Loading, Section, T, Tap, useWide, type IconName } from '@/shop/ui'

const LINKS: [string, IconName, string, string][] = [['/myorders', 'bag', 'My Orders', 'Track, reorder or print an invoice'], ['/my-bookings', 'calendar', 'My Bookings', 'Your table reservations'], ['/favourites', 'heart', 'Favourites', 'Dishes you saved for later'], ['/offers', 'percent', 'Offers & Rewards', 'Coupons and how points work']]

export default function Account() {
  const { ready, token, user } = useShop()
  const loyalty = useMine<{ loyalty: Data }>('/api/user/loyalty')
  const offers = useOffers()
  const { inner } = useWide()
  if (!ready) return <Page><Loading /></Page>
  if (!token || !user) return <Page><Section top={48}><T head serif s={30} style={{ marginBottom: 24 }}>My Account</T><EmptyNote><T c={K.soft} center>{token ? 'We could not load your account. Please check your connection.' : 'Sign in to see your orders, bookings and points.'}</T>{token ? <Btn label='Logout' kind='outline' onPress={() => { signOut() }} /> : <Btn label='Sign In' onPress={() => openLogin()} />}</EmptyNote></Section></Page>
  const points = loyalty.data?.loyalty
  return (
    <Page onRefresh={loyalty.refresh}>
      <Section top={48} style={{ maxWidth: 860, gap: 44 }}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 16 }}><T head serif s={30}>Hello, {String(user.name).split(' ')[0]}</T><Btn kind='outline' icon='logout' label='Logout' onPress={() => { go('/'); signOut() }} /></View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 16, marginTop: -16 }}>{LINKS.map(([to, icon, title, text]) => <Tap key={to} role='link' label={title} onPress={() => go(to)} style={{ width: (Math.min(inner, 828) - 16) / 2, gap: 4, padding: 18, borderRadius: 20, backgroundColor: K.cream }}><Icon name={icon} size={26} color={K.maroon} /><T w={600} style={{ marginTop: 6 }}>{title}</T><T s={15} c={K.soft}>{text}</T></Tap>)}</View>
        <View><T head serif s={26} style={{ marginBottom: 18 }}>My details</T><Details key={user._id} user={user} /></View>
        <View style={{ padding: 18, borderRadius: 20, backgroundColor: K.cream }}><OrderNews /></View>
        <View><T head serif s={26} style={{ marginBottom: 18 }}>My points</T>
          {points ? <><T s={18}><T s={44} lh={52} w={700} c={K.maroon}>{points.points.toLocaleString('en-IN')}</T> points to use</T><T style={{ marginBottom: 24 }}>{points.next ? `Earn ${(points.next.from - points.earned).toLocaleString('en-IN')} more to reach ${points.next.name}.` : 'You are at the highest level. Thank you!'} Points are added when an order is delivered.</T>{offers && <Levels loyalty={offers.loyalty} current={points.level.name} />}</> : <T c={K.soft}>{loyalty.error || 'Your points will show here.'}</T>}
        </View>
      </Section>
    </Page>
  )
}
function Details({ user }: { user: Data }) {
  const [name, setName] = useState<string>(user.name)
  const [birthday, setBirthday] = useState<string>(user.birthday ?? '')
  const [busy, setBusy] = useState(false)
  const save = async () => {
    if (!name.trim()) { toast('Please enter your name.', 'bad'); return }
    setBusy(true)
    try { const { data } = await call('/api/user/profile', { name: name.trim(), birthday }); await saveUser(data); success(); toast('Saved') } catch (e) { toast((e as Error).message, 'bad') } finally { setBusy(false) }
  }
  return (
    <View style={{ gap: 18 }}>
      <View><Label>Name</Label><Entry label='Name' auto='name' max={100} value={name} onChange={setName} /></View>
      <View><Label>Email</Label><Entry label='Email' value={user.email} onChange={() => {}} disabled /></View>
      <View><Label>Birthday</Label><Entry label='Birthday' type='date' max={localToday()} value={birthday} onChange={setBirthday} disabled={Boolean(user.birthday)} /><T s={14} c={K.soft} style={{ marginTop: 6 }}>{user.birthday ? 'To correct your birthday, please contact us.' : 'For your birthday reward. It can be set once.'}</T></View>
      <Btn label='Save' busy={busy} onPress={() => { save() }} />
    </View>
  )
}
