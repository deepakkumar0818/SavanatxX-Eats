import { useState } from 'react'
import { ScrollView, Text, View } from 'react-native'
import { Module } from '@/features/guard'
import { post, type Row } from '@/lib/api'
import { changed, useLoad } from '@/lib/queries'
import { Badge, Card, Loaded, Small, Title } from '@/ui/base'
import { FormSheet, type Field } from '@/ui/form'
import { usePull } from '@/ui/list'

type Part = { key: string; title: string; text: string; fields: Field[] }
/** The same settings as on the staff website. Several levels of loyalty are changed there. */
const PARTS: Part[] = [
  { key: 'profile', title: 'Restaurant', text: 'Printed on bills and invoices. Empty fields use the branch.', fields: [{ name: 'name', label: 'Name' }, { name: 'phone', label: 'Phone', type: 'tel' }, { name: 'email', label: 'Email', type: 'email' }, { name: 'address', label: 'Address', type: 'area' }] },
  { key: 'tax', title: 'GST and licences', text: 'GST is only added to bills once a GSTIN is saved. Ask your accountant for the right rate.', fields: [{ name: 'legalName', label: 'Registered name' }, { name: 'gstin', label: 'GSTIN' }, { name: 'fssai', label: 'FSSAI licence number' }, { name: 'defaultRate', label: 'GST % for dishes', type: 'number', min: 0, max: 100, hint: 'A dish can have its own rate.' }, { name: 'pricesIncludeTax', label: 'Menu prices already include GST', type: 'check' }] },
  { key: 'billing', title: 'Billing', text: 'Service charge, discounts and receipts.', fields: [{ name: 'invoicePrefix', label: 'Letters before invoice numbers' }, { name: 'servicePercent', label: 'Service charge % (dine-in)', type: 'number', min: 0, max: 30, hint: 'Guests may refuse it, so staff can remove it on a bill.' }, { name: 'discountApprovalPercent', label: 'Discounts above this % need a manager', type: 'number', min: 0, max: 100 }, { name: 'paperWidth', label: 'Receipt paper', type: 'select', options: [['80', '80 mm'], ['58', '58 mm']] }, { name: 'receiptFooter', label: 'Text at the end of a bill' }, { name: 'roundToRupee', label: 'Round the total to full rupees', type: 'check' }] },
  { key: 'kitchen', title: 'Kitchen', text: 'When ingredients leave the stock.', fields: [{ name: 'stockEvent', label: 'Take ingredients out of stock when a dish is', type: 'select', required: true, options: [['cooking', 'being cooked'], ['ready', 'ready']] }] },
  { key: 'stock', title: 'Stock', text: 'Warnings and limits.', fields: [{ name: 'expiryAlertDays', label: 'Warn this many days before expiry', type: 'number', min: 1, max: 90, whole: true }, { name: 'allowNegative', label: 'Allow stock below zero', type: 'check', hint: 'If off, a dish cannot be started when an ingredient is missing.' }] },
  { key: 'booking', title: 'Reservations', text: 'How long a table is taken.', fields: [{ name: 'durationMins', label: 'A visit takes (minutes)', type: 'number', min: 15, max: 480, whole: true }, { name: 'bufferMins', label: 'Time to clean (minutes)', type: 'number', min: 0, max: 120, whole: true }] },
  { key: 'delivery', title: 'Delivery', text: 'What guests pay for it.', fields: [{ name: 'charge', label: 'Delivery charge', type: 'number', min: 0 }, { name: 'freeAbove', label: 'Free from an order of', type: 'number', min: 0, hint: '0: never free' }] },
  { key: 'loyalty', title: 'Loyalty points', text: 'What points are worth. The levels are changed on the staff website.', fields: [{ name: 'pointsPer100', label: 'Points for every ₹100', type: 'number', min: 0 }, { name: 'pointValue', label: 'One point is worth ₹', type: 'number', min: 0.01 }, { name: 'maxShare', label: 'Points pay at most this part', type: 'number', min: 0, max: 1, hint: '0.5 is half of the dishes' }, { name: 'minPoints', label: 'Points can be used from', type: 'number', min: 0, whole: true }, { name: 'referralPoints', label: 'Points for inviting somebody', type: 'number', min: 0, whole: true }] },
  { key: 'messages', title: 'WhatsApp messages to guests', text: 'Which messages go out by themselves.', fields: [{ name: 'orderAccepted', label: 'Order accepted', type: 'check' }, { name: 'orderReady', label: 'Order ready', type: 'check' }, { name: 'bookingConfirmed', label: 'Booking confirmed', type: 'check' }, { name: 'bookingReminder', label: 'Booking reminder', type: 'check' }, { name: 'lowStock', label: 'Low stock (to the staff number)', type: 'check' }] },
]
export default function Settings() {
  const loaded = useLoad('/settings')
  const pull = usePull(loaded.refresh)
  const [open, setOpen] = useState<Part | null>(null)
  return (
    <Module name='settings'>
      <ScrollView refreshControl={pull} contentContainerStyle={{ padding: 16, paddingBottom: 100 }}><Loaded from={loaded}>{(d: Row) => <>
        <View className='gap-3'>{PARTS.map((p) => <Card key={p.key} label={p.title} onPress={() => setOpen(p)}><Text className='text-[16px] font-bold text-ink'>{p.title}</Text><Small>{p.text}</Small></Card>)}</View>
        <Title>Connected services</Title><Card>{d.integrations.map((r: Row, i: number) => <View key={r.name} className={`flex-row items-center py-2.5 ${i ? 'border-t border-line' : ''}`}><View className='flex-1 pr-3'><Text className='text-[15px] font-bold text-ink'>{r.name}</Text>{!r.on && <Small>Needs {r.needs}</Small>}</View><Badge value={r.on ? 'Connected' : 'Not connected'} tone={r.on ? 'good' : 'wait'} /></View>)}</Card>
        <Small className='mt-2'>Keys are kept in the settings of the hosting service, never in this app.</Small>
        {open && <FormSheet title={open.title} fields={open.fields} value={d.settings[open.key]} onClose={() => setOpen(null)} onSave={async (v) => { await post('/settings', { key: open.key, value: v }); await changed() }} />}
      </>}</Loaded></ScrollView>
    </Module>
  )
}
