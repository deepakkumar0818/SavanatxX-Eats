import { useState } from 'react'
import { Text, View } from 'react-native'
import { router } from 'expo-router'
import { Module } from '@/features/guard'
import { post, type Row } from '@/lib/api'
import { day, money, num, when, words } from '@/lib/format'
import { changed, useAct, useLoad } from '@/lib/queries'
import { useCan } from '@/lib/session'
import { Badge, Button, Call, Empty, Facts, IconButton, Loaded, Stat, Title } from '@/ui/base'
import { FormSheet, Select, type Field } from '@/ui/form'
import { LineCard, List } from '@/ui/list'
import { Sheet } from '@/ui/sheet'
import { newId } from '@/lib/api'

export default function Customers() {
  const can = useCan()
  const manage = can('customers.manage')
  const [f, setF] = useState({ segment: '', sort: '' })
  const [open, setOpen] = useState('')
  const [form, setForm] = useState<{ kind: 'edit' | 'new' | 'points'; row: Row } | null>(null)
  const loaded = useLoad(open ? `/customers/details?id=${open}` : '')
  const { busy, act } = useAct()
  const fields: Field[] = [{ name: 'name', label: 'Name', required: true }, { name: 'phone', label: 'Phone', type: 'tel' }, { name: 'email', label: 'Email', type: 'email' }, { name: 'customerType', label: 'Kind', type: 'select', options: ['Regular', 'VIP', 'Corporate', 'Blocked'], start: 'Regular' }, { name: 'birthday', label: 'Birthday', type: 'date' }, { name: 'anniversary', label: 'Anniversary', type: 'date' }, { name: 'address', label: 'Address', type: 'area' }, { name: 'preferences', label: 'Likes and allergies' }, { name: 'notes', label: 'Notes', type: 'area' }, ...(form?.kind === 'new' ? [{ name: 'referredByCode', label: 'Invited by (referral code)' }] : []), { name: 'marketingConsent', label: 'Agreed to receive offers on WhatsApp', type: 'check', hint: 'Only switch this on if the customer said yes.' }]
  return (
    <Module name='customers' actions={manage && <IconButton icon='person-add' label='Add a customer' onPress={() => setForm({ kind: 'new', row: {} })} />}>
      <List path='/customers' params={f} search='Name, phone or email' empty='Customers appear here with their first order or booking.' onOpen={(r) => setOpen(r.id)}
        filters={<View className='flex-row flex-wrap gap-2'><Select compact label='Group' value={f.segment} onChange={(segment) => setF({ ...f, segment })} options={[['', 'All groups'], 'VIP', 'Regular', 'Occasional', 'New', 'Inactive']} /><Select compact label='Sort' value={f.sort} onChange={(sort) => setF({ ...f, sort })} options={[['', 'Last visit first'], ['spent', 'Spent most first'], ['orders', 'Most visits first']]} /></View>}
        line={(r) => ({ title: r.name, sub: r.phone || r.email, more: r.lastVisit ? `Last visit ${day(r.lastVisit)}` : '', right: money(r.spent), rightSub: `${r.orders} orders`, badge: <Badge value={r.segment} tone={r.segment === 'VIP' ? 'good' : r.segment === 'Inactive' ? 'wait' : 'off'} /> })} />
      {open && !form ? <Sheet title={loaded.data?.customer.name ?? 'Customer'} onClose={() => setOpen('')}><Loaded from={loaded}>{(d: Row) => {
        const c = d.customer
        return <>
          <View className='flex-row gap-3'><Stat label='Total spent' value={money(c.spent)} note={`${c.orders} paid orders`} /><Stat label='Loyalty points' value={num(d.loyalty.points)} note={d.loyalty.level ? String(d.loyalty.level.name ?? d.loyalty.level) : undefined} /></View>
          <Facts rows={[['Phone', c.phone && <Call phone={c.phone} />], ['Email', c.email], ['Kind', c.customerType], ['Average order', c.orders > 0 && money(Math.round(c.spent / c.orders))], ['First visit', c.firstVisit && day(c.firstVisit)], ['Birthday', c.birthday && day(c.birthday)], ['Anniversary', c.anniversary && day(c.anniversary)], ['Favourite dishes', d.favourites.map((x: Row) => x.name).join(', ')], ['Likes and allergies', c.preferences], ['Notes', c.notes], ['Address', c.address], ['Offers on WhatsApp', c.marketingConsent ? `Agreed ${day(c.consentAt)}` : 'Not agreed'], ['Referral code', c.referralCode]]} />
          <Title>Order history</Title><View className='gap-2'>{d.orders.map((o: Row) => <LineCard key={o.id} line={{ title: o.orderNumber, sub: `${when(o.createdAt)} · ${words(o.orderType)}`, right: money(o.total), badge: <Badge value={o.stage} /> }} onPress={can('orders.view') ? () => { setOpen(''); router.push(`/staff/order/${o.id}`) } : undefined} />)}{!d.orders.length && <Empty>No orders yet.</Empty>}</View>
          {d.points.length > 0 && <><Title>Points</Title><Facts rows={d.points.map((p: Row): [string, string] => [`${day(p.createdAt)}, ${words(p.type)}${p.note ? `, ${p.note}` : ''}`, `${p.points > 0 ? '+' : ''}${num(p.points)}`])} /></>}
          {d.bookings.length > 0 && <><Title>Bookings</Title>{d.bookings.map((b: Row) => <Text key={b.id} className='py-1 text-[14px] text-ink'>{day(b.date)} {b.time}, {b.guests} guests ({b.status})</Text>)}</>}
          {d.feedback.length > 0 && <><Title>Feedback</Title>{d.feedback.map((x: Row) => <Text key={x.id} className='py-1 text-[14px] text-ink'><Text className='text-[#B36B00]'>{'★'.repeat(x.rating)}</Text> {x.comment || 'No comment'} · {day(x.createdAt)}</Text>)}</>}
          <View className='mt-4 flex-row flex-wrap gap-2'>{!c.referralCode && <Button small kind='plain' label='Make a referral code' busy={busy} onPress={() => { act(async () => { await post('/customers/referral', { id: c.id }); await changed() }) }} />}{manage && <><Button small kind='plain' label='Change points' onPress={() => setForm({ kind: 'points', row: { id: c.id, requestId: newId() } })} /><Button small label='Edit' onPress={() => setForm({ kind: 'edit', row: c })} /></>}</View>
        </>
      }}</Loaded></Sheet> : null}
      {form && form.kind !== 'points' && <FormSheet title={form.kind === 'new' ? 'Add a customer' : 'Edit customer'} fields={fields} value={{ ...form.row, birthday: form.row.birthday?.slice(0, 10), anniversary: form.row.anniversary?.slice(0, 10) }} onClose={() => setForm(null)} onSave={async (v) => { await post('/customers', { ...v, email: v.email ?? '' }); await changed() }} />}
      {form?.kind === 'points' && <FormSheet title='Change points' value={form.row} onClose={() => setForm(null)} onSave={async (v) => { await post('/customers/points', v); await changed() }} fields={[{ name: 'points', label: 'Points', type: 'number', whole: true, required: true, hint: 'With a minus to take points away' }, { name: 'reason', label: 'Reason', required: true }]} />}
    </Module>
  )
}
