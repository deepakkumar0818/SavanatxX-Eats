import { useEffect, useState } from 'react'
import { View } from 'react-native'
import { rupees } from '@site/utils/money'
import type { Row as Data } from '@/lib/api'
import { success } from '@/lib/feel'
import { secure } from '@/lib/storage'
import { ask } from '@/ui/sheet'
import { toast } from '@/ui/toast'
import { Page } from '@/shop/shell'
import { call, useShop } from '@/shop/store'
import { Btn, card, Entry, G, gradient, Icon, K, Label, Loading, Photo, Popup, Problem, Row, Section, T, useWide } from '@/shop/ui'

const LOOK: Record<string, [string, string, string]> = { Pending: ['⏳', '#fff3e0', '#a3480b'], Confirmed: ['✅', '#e8f5e9', K.green], Completed: ['🎉', '#e3f2fd', '#1565c0'], Cancelled: ['❌', '#fdecee', K.error] }
const day = (d: string, options: Intl.DateTimeFormatOptions) => new Date(d).toLocaleDateString('en-IN', { ...options, timeZone: 'Asia/Kolkata' })
const inIndia = (d: number) => new Date(d + 330 * 60000).toISOString().slice(0, 10)
const comes = (b: Data) => inIndia(Date.parse(b.date)) >= inIndia(Date.now())
const canCancel = (b: Data) => ['Pending', 'Confirmed'].includes(b.status) && comes(b)
const Status = ({ status }: { status: string }) => { const [e, back, color] = LOOK[status] ?? ['', '#eee', K.ink]; return <View style={{ alignSelf: 'flex-start', paddingVertical: 4, paddingHorizontal: 12, borderRadius: 999, backgroundColor: back }}><T s={13} w={600} c={color}>{e} {status}</T></View> }

export default function MyBookings() {
  const user = useShop((s) => s.user)
  const { inner } = useWide()
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [rows, setRows] = useState<Data[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [open, setOpen] = useState<Data | null>(null)
  const find = async (mail: string, tel: string) => {
    setBusy(true); setError('')
    try { const { data } = await call('/api/booking/user-bookings', { email: mail.trim(), phone: tel.trim() }); setRows(data); await secure.set('booking-contact', JSON.stringify({ email: mail, phone: tel })) } catch (e) { setError((e as Error).message) }
    setBusy(false)
  }
  // What this phone looked up last time; a signed-in guest gets their email filled in
  useEffect(() => { secure.get('booking-contact').then((text) => { const known = text ? JSON.parse(text) : {}; const mail = known.email || user?.email || ''; setEmail(mail); setPhone(known.phone ?? ''); if (mail && known.phone) find(mail, known.phone) }).catch(() => {}) }, [user?.email])
  const cancel = async (b: Data) => {
    setOpen(null)
    if (!(await ask({ title: 'Cancel this booking?', text: `${day(b.date, { weekday: 'long', day: 'numeric', month: 'long' })}, ${b.time}`, yes: 'Cancel booking', danger: true }))) return
    try { await call('/api/booking/cancel', { bookingId: b._id, email: email.trim(), phone: phone.trim() }); success(); toast('Your booking is cancelled'); await find(email, phone) } catch (e) { toast((e as Error).message, 'bad') }
  }
  const all = rows ?? []
  const next = all.filter((b) => comes(b) && !['Cancelled', 'Completed'].includes(b.status))
  const past = all.filter((b) => !next.includes(b))
  const group = (title: string, list: Data[]) => list.length > 0 && <View style={{ gap: 14 }}><T head serif s={22}>{title}</T>{list.map((b) => (
    <View key={b._id} style={[card, { gap: 12, padding: 16, opacity: list === past ? 0.85 : 1 }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}><T w={700}>#{b._id.slice(-8).toUpperCase()}</T><Status status={b.status} /></View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}><View style={{ width: 58, alignItems: 'center', paddingVertical: 8, borderRadius: 12, backgroundColor: K.maroon }}><T s={22} lh={26} w={700} c={K.white}>{day(b.date, { day: 'numeric' })}</T><T s={12} c={K.white}>{day(b.date, { month: 'short' })}</T></View><View><T s={18} w={600}>{b.time}</T><T s={14} c={K.muted}>{b.guests} Guest{b.guests === '1' ? '' : 's'}</T></View></View>
      {b.tableNumber ? <T s={14} c={K.soft}>🪑 Table {b.tableNumber}{b.tableName ? ` - ${b.tableName}` : ''}</T> : null}{b.occasion ? <T s={14} c={K.soft}>🎉 {b.occasion}</T> : null}
      {b.hasPreOrder && b.preOrderedItems?.length > 0 && <T s={14} c={K.soft}>🍽️ {b.preOrderedItems.length} items pre-ordered • {rupees(b.preOrderTotal)} {b.preOrderPayment ? '✅ Paid' : '⏳ Unpaid'}</T>}
      <View style={{ flexDirection: 'row', gap: 10 }}><Btn grow small square kind='outline' label='View Details' onPress={() => setOpen(b)} />{canCancel(b) ? <Btn grow small square label='Cancel' onPress={() => { cancel(b) }} /> : b.status !== 'Cancelled' && <Btn grow small square label='Book Again' to='/book-table' />}</View>
    </View>
  ))}</View>
  return (
    <Page onRefresh={rows ? () => find(email, phone) : undefined}>
      <Section top={14} style={{ maxWidth: 760, gap: 22 }}>
        <View style={[{ alignItems: 'center', gap: 6, padding: 24, borderRadius: 20, backgroundColor: K.dark }, gradient(G.dark)]}><View style={{ width: 52, height: 52, alignItems: 'center', justifyContent: 'center', borderRadius: 14, backgroundColor: 'rgba(255,255,255,.14)' }}><Icon name='calendar' size={26} color={K.white} /></View><T head serif s={24} c={K.white} style={{ marginTop: 8 }}>My Table Bookings</T><T s={14} c={K.white}>View and manage your reservations</T></View>
        <View style={[card, { gap: 14, padding: 18 }]}>
          <View><Label>Email Address</Label><Entry label='Email address' type='email' placeholder='Email you booked with' value={email} onChange={setEmail} /></View><T s={13} c={K.muted} center>AND</T>
          <View><Label>Phone Number</Label><Entry label='Phone number' type='tel' placeholder='Phone number you booked with' value={phone} onChange={setPhone} /></View>
          <Btn square icon='search' label='Find My Bookings' busy={busy} disabled={!email || !phone} onPress={() => { find(email, phone) }} />
        </View>
        {error ? <Problem>{error}</Problem> : null}
        {busy && !rows ? <Loading text='Loading your bookings...' /> : !rows ? <View style={{ alignItems: 'center', gap: 8, paddingVertical: 30 }}><Icon name='search' size={52} color='#d8cbbd' /><T w={600} center>Enter your email and phone number</T><T s={14} c={K.muted}>to view your booking history</T></View>
          : !all.length ? <View style={{ alignItems: 'center', gap: 12, paddingVertical: 30 }}><Icon name='calendar' size={56} color='#d8cbbd' /><T head serif s={24}>No Bookings Found</T><T c={K.muted} center>We couldn't find any bookings with the provided details.</T><Btn label='Book a Table Now' to='/book-table' /></View> : <>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>{([['Total', all.length], ['Upcoming', next.length], ['Completed', all.filter((b) => b.status === 'Completed').length], ['Cancelled', all.filter((b) => b.status === 'Cancelled').length]] as [string, number][]).map(([label, n]) => <View key={label} style={[card, { width: (Math.min(inner, 728) - 12) / 2, alignItems: 'center', paddingVertical: 14 }]}><T s={24} w={700} c={K.maroon}>{n}</T><T s={13} c={K.muted}>{label}</T></View>)}</View>
            {group('📅 Upcoming Reservations', next)}{group('📋 Past & Cancelled Reservations', past)}
            <View style={{ alignItems: 'center', gap: 14, padding: 26, borderRadius: 20, backgroundColor: K.cream }}><T s={18} w={600}>Planning another visit?</T><Btn label='Book a New Table' to='/book-table' style={{ alignSelf: 'center' }} /></View>
          </>}
      </Section>
      {open && <Popup title='Booking Details' onClose={() => setOpen(null)} width={520}>
        <View style={{ gap: 10 }}><T s={18} w={700} c={K.maroon}>#{open._id.slice(-8).toUpperCase()}</T><Status status={open.status} />
          <View>{([['Date', day(open.date, { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' })], ['Time', open.time], ['Guests', open.guests], ['Table', open.tableNumber && `Table ${open.tableNumber}${open.tableName ? ` - ${open.tableName}` : ''}`], ['Occasion', open.occasion], ['Name', open.name], ['Email', open.email], ['Phone', open.phone]] as [string, string][]).filter(([, x]) => x).map(([a, b]) => <Row key={a} left={a} right={b} />)}</View>
          {open.specialRequests ? <View style={{ padding: 14, borderRadius: 12, backgroundColor: K.cream }}><T s={14} w={600}>Special Requests</T><T s={14}>{open.specialRequests}</T></View> : null}
          {open.hasPreOrder && open.preOrderedItems?.length > 0 && <View style={{ gap: 8 }}><T w={600}>🍽️ Pre-Ordered Food</T>{open.preOrderedItems.map((i: Data, n: number) => <View key={n} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>{i.image ? <Photo src={i.image} width={150} style={{ width: 46, height: 46, borderRadius: 10 }} /> : null}<View style={{ flex: 1 }}><T s={15} w={500}>{i.name}</T><T s={13} c={K.muted}>Qty: {i.quantity}</T></View><T w={600}>{rupees(i.price * i.quantity)}</T></View>)}<Row bold left='Food Total' right={rupees(open.preOrderTotal)} /><T s={14} w={600} c={open.preOrderPayment ? K.green : '#a3480b'}>{open.preOrderPayment ? `✅ Payment Completed${open.paymentId ? ` (${open.paymentId})` : ''}` : '⏳ Payment Pending. Pay at the restaurant.'}</T></View>}
          {canCancel(open) && <Btn square kind='outline' label='Cancel Booking' onPress={() => { cancel(open) }} style={{ alignSelf: 'stretch', marginTop: 6 }} />}
        </View>
      </Popup>}
    </Page>
  )
}
