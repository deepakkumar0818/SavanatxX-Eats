import { useState } from 'react'
import { Text, View } from 'react-native'
import { router } from 'expo-router'
import { Module } from '@/features/guard'
import { post, type Row } from '@/lib/api'
import { when, words } from '@/lib/format'
import { changed } from '@/lib/queries'
import { useCan } from '@/lib/session'
import { Badge, Button, Call, Facts } from '@/ui/base'
import { Check, FormSheet, Select } from '@/ui/form'
import { List } from '@/ui/list'
import { Sheet } from '@/ui/sheet'

const stars = (n: number) => '★'.repeat(n) + '☆'.repeat(5 - n)
export default function Feedback() {
  const can = useCan()
  const [f, setF] = useState({ status: '', low: '' })
  const [open, setOpen] = useState<Row | null>(null)
  const facts = open && <Facts rows={[['Comment', open.comment], ['Food', open.foodRating && `${open.foodRating} of 5`], ['Service', open.serviceRating && `${open.serviceRating} of 5`], ['Guest', open.customerName], ['Phone', open.phone && <Call phone={open.phone} />], ['Order', open.orderNumber], ['Handled by', open.handler]]} />
  return (
    <Module name='feedback'>
      <List path='/feedback' params={f} search='Comment or name' empty='No feedback yet. Guests can rate their visit on the receipt page.' onOpen={setOpen}
        filters={<View><View className='flex-row'><Select compact label='Status' value={f.status} onChange={(status) => setF({ ...f, status })} options={[['', 'All states'], 'new', 'in_progress', 'resolved']} /></View><Check label='Only 3 stars or less' value={Boolean(f.low)} onChange={(v) => setF({ ...f, low: v ? 'yes' : '' })} /></View>}
        line={(r) => ({ title: stars(r.rating), label: `${r.rating} of 5 stars, ${r.comment}`, sub: `${r.customerName || r.phone || 'Guest'}${r.tableNumber ? `, table ${r.tableNumber}` : ''} · ${when(r.createdAt)}`, more: r.comment, badge: <Badge value={r.status} /> })} />
      {open && (can('customers.manage') ? <FormSheet title={`${open.rating} of 5 stars`} value={{ status: open.status, resolution: open.resolution }} onClose={() => setOpen(null)} onSave={async (v) => { await post('/feedback/handle', { id: open.id, status: v.status, resolution: v.resolution }); await changed() }} fields={[{ name: 'status', label: 'Status', type: 'select', required: true, options: ['new', 'in_progress', 'resolved'] }, { name: 'resolution', label: 'What was done', type: 'area' }]}>{() => <View>{facts}{open.billId && can('orders.view') && <Button small kind='plain' label='Open the order' onPress={() => { setOpen(null); router.push(`/staff/order/${open.billId}`) }} />}</View>}</FormSheet>
        : <Sheet title={`${open.rating} of 5 stars`} onClose={() => setOpen(null)}>{facts}<Text className='mt-2 text-[14px] text-ink'>{words(open.status)}{open.resolution ? `: ${open.resolution}` : ''}</Text></Sheet>)}
    </Module>
  )
}
