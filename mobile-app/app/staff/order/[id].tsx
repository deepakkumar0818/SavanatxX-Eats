import { useState } from 'react'
import { Linking, Pressable, ScrollView, Text, View } from 'react-native'
import Ionicons from '@expo/vector-icons/Ionicons'
import { router, useLocalSearchParams } from 'expo-router'
import { get, post, type Row } from '@/lib/api'
import { useCart } from '@/lib/cart'
import { money, round2, time, when, words } from '@/lib/format'
import { billHtml, choices, print, shareFromServer, shareReceipt, ticketHtml } from '@/lib/print'
import { changed, MENU, useAct, useLoad } from '@/lib/queries'
import { useCan } from '@/lib/session'
import { PaySheet } from '@/features/pay'
import { SplitSheet } from '@/features/split'
import { Badge, Button, Call, Card, Facts, Loaded, Screen, Small, Title, useWide } from '@/ui/base'
import { FormSheet, type Field } from '@/ui/form'
import { usePull } from '@/ui/list'
import { ask } from '@/ui/sheet'
import { C } from '@/ui/theme'

const STEPS: Record<string, [string, string]> = { New: ['Cooking', 'Start'], Accepted: ['Cooking', 'Start'], Cooking: ['Ready', 'Ready'], Ready: ['Served', 'Served'] }
type Form = { title: string; fields: Field[]; value?: Row; save?: string; onSave: (v: Row) => Promise<unknown> }

export default function OrderScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const loaded = useLoad(`/orders/details?billId=${id}`, 10000)
  const bill = loaded.data?.bill
  const pull = usePull(loaded.refresh)
  return (
    <Screen back title={bill ? `${bill.orderNumber}${bill.tableNumber ? ` · Table ${bill.tableNumber}` : ''}` : 'Order'}>
      <ScrollView refreshControl={pull} contentContainerStyle={{ padding: 16, paddingBottom: 60 }}><Loaded from={loaded}>{(data) => <Order {...(data as any)} />}</Loaded></ScrollView>
    </Screen>
  )
}

const Sum = ({ label, value, big, note }: { label: string; value: number; big?: boolean; note?: string }) => (
  <View className={`flex-row justify-between py-1.5 ${big ? 'mt-1 border-t border-line pt-3' : ''}`}>
    <View className='flex-1'><Text className={big ? 'text-[18px] font-extrabold text-ink' : 'text-[15px] text-ink'}>{label}</Text>{note ? <Small>{note}</Small> : null}</View>
    <Text className={big ? 'text-[20px] font-extrabold text-burgundy' : 'text-[15px] font-semibold text-ink'}>{money(value)}</Text>
  </View>
)

function Order({ bill, items, tickets, payments, refunds, events }: Row) {
  const can = useCan()
  const wide = useWide()
  const { busy, act } = useAct()
  const [picked, setPicked] = useState<string[]>([])
  const [form, setForm] = useState<Form | null>(null)
  const [open, setOpen] = useState<'pay' | 'split' | ''>('')
  const pos = useLoad(MENU)
  const settings = pos.data?.settings
  const guest = useLoad(bill.customerId && can('customers.view') ? `/customers/details?id=${bill.customerId}` : '')
  const send = async (path: string, body: Row) => { await post(path, body); await changed() }
  const change = (path: string, body: Row, done = '') => act(() => send(path, body), done)
  const isOpen = bill.status === 'open'
  const editable = isOpen && !bill.invoiceNumber
  const active: Row[] = items.filter((i: Row) => i.status !== 'Cancelled')
  const chosen = picked.filter((id) => active.some((i) => i.id === id))
  const tables = (pos.data?.tables ?? []) as Row[]
  const shop = { ...settings?.profile, receiptFooter: settings?.billing.receiptFooter }
  const paper = Number(settings?.billing.paperWidth) || 80
  const receipt = () => billHtml({ bill, items, payments }, shop, paper)
  const wrote = (what: string) => { post('/orders/reprint', { billId: bill.id, what }).then(changed, () => {}) }

  const cancel = async () => {
    const reason = await ask({ title: chosen.length ? `Cancel ${chosen.length} dish${chosen.length > 1 ? 'es' : ''}?` : 'Cancel the whole order?', reason: 'Why?', yes: 'Cancel it', danger: true, text: 'Dishes that are already being cooked stay taken out of stock.' })
    if (reason && await change(chosen.length ? '/orders/items/cancel' : '/orders/cancel', { billId: bill.id, reason, ...(chosen.length && { itemIds: chosen }) }, 'Cancelled')) setPicked([])
  }
  const invoice = async () => {
    if (!bill.invoiceNumber && !(await ask({ title: 'Make the invoice?', text: 'After this, dishes and discounts of this bill can no longer change.', yes: 'Make the invoice' }))) return
    act(async () => {
      if (!bill.invoiceNumber) await send('/orders/invoice', { billId: bill.id })
      await shareFromServer(`/orders/invoice.pdf?billId=${bill.id}`, `invoice-${bill.orderNumber}.pdf`, 'application/pdf')
    })
  }
  const forms: Record<string, () => Form> = {
    discount: () => ({
      title: 'Discount', value: { percent: bill.discountPercent || '', flat: bill.discountFlat || '', reason: bill.discountReason },
      fields: [{ name: 'percent', label: 'Percent', type: 'number', min: 0, max: 100 }, { name: 'flat', label: 'Or a fixed amount', type: 'number', min: 0 }, { name: 'reason', label: 'Reason', hint: 'Leave percent and amount empty to remove the discount.' },
        ...(can('discounts.approve') ? [] : [{ name: 'username', label: 'Manager user name', hint: `Needed above ${settings?.billing.discountApprovalPercent ?? 10}%` }, { name: 'password', label: 'Manager password', type: 'password' } as Field])],
      onSave: ({ username, password, percent, flat, reason }) => send('/orders/discount', { billId: bill.id, percent: percent || 0, flat: flat || 0, reason, approver: username ? { username, password } : null }),
    }),
    coupon: () => ({ title: 'Coupon', value: { code: bill.couponCode }, fields: [{ name: 'code', label: 'Coupon code', hint: 'Leave empty to remove it.' }], onSave: (v) => send('/orders/coupon', { billId: bill.id, code: v.code }) }),
    points: () => ({ title: 'Use loyalty points', fields: [{ name: 'points', label: `Points (of ${guest.data?.loyalty.points ?? '…'})`, type: 'number', min: 1, whole: true, required: true, hint: settings && `1 point is worth ${money(settings.loyalty.pointValue)}` }], onSave: (v) => send('/orders/points', { billId: bill.id, points: v.points }) }),
    customer: () => ({ title: 'Customer', value: { phone: bill.phone, name: bill.customerName, guests: bill.guests ?? '' }, fields: [{ name: 'phone', label: 'Phone', type: 'tel', required: true }, { name: 'name', label: 'Name' }, { name: 'guests', label: 'Guests', type: 'number', min: 1, whole: true }], onSave: ({ phone, name, guests }) => send('/orders/customer', { billId: bill.id, phone, name, guests }) }),
    charges: () => ({ title: 'Charges', value: { servicePercent: bill.servicePercent, deliveryCharge: bill.deliveryCharge }, fields: [{ name: 'servicePercent', label: 'Service charge %', type: 'number', min: 0, max: 30, hint: 'It is voluntary: set 0 if the guest does not want it.' }, { name: 'deliveryCharge', label: 'Delivery charge', type: 'number', min: 0 }], onSave: (v) => send('/orders/charges', { billId: bill.id, servicePercent: v.servicePercent || 0, deliveryCharge: v.deliveryCharge || 0 }) }),
    move: () => ({ title: 'Move to another table', save: 'Move', fields: [{ name: 'tableId', label: 'Table', type: 'select', required: true, options: tables.filter((t) => !t.billId && !t.mergedInto && t.status !== 'maintenance').map((t) => [t.id, `${t.tableNumber} · ${words(t.status)}`]) }], onSave: (v) => send('/orders/transfer', { billId: bill.id, tableId: v.tableId }) }),
    merge: () => ({ title: 'Merge into another bill', save: 'Merge', fields: [{ name: 'intoId', label: 'Bill', type: 'select', required: true, options: tables.filter((t) => t.billId && t.billId !== bill.id).map((t) => [t.billId, `Table ${t.tableNumber} · ${money(t.total)}`]) }], onSave: async (v) => { await send('/orders/merge', { billId: bill.id, intoId: v.intoId }); router.replace(`/staff/order/${v.intoId}`) } }),
  }
  const small = (label: string, onPress: () => void, show: boolean, kind: 'plain' | 'danger' = 'plain', icon?: any) => (show ? <Button key={label} small kind={kind} icon={icon} label={label} disabled={busy} onPress={onPress} /> : null)
  const paidBack = (id: string) => refunds.filter((r: Row) => r.paymentId === id && r.status !== 'failed').reduce((s: number, r: Row) => s + r.amount, 0)
  const refund = (p: Row, left: number) => setForm({
    title: `Refund for ${money(p.amount)} ${words(p.method)}`, save: 'Give refund', value: { amount: left },
    fields: [{ name: 'amount', label: 'Amount', type: 'number', min: 0.01, max: left, required: true, hint: p.method === 'online' ? 'Razorpay sends it back to the guest.' : 'Give the money to the guest yourself.' }, { name: 'reason', label: 'Reason', required: true }],
    onSave: (v) => send('/orders/refund', { paymentId: p.id, amount: v.amount, reason: v.reason }),
  })
  const a = bill.deliveryAddress
  const addressText = a ? [a.street, a.city, a.zipcode].filter(Boolean).join(', ') : ''

  const left = (
    <View style={wide ? { flex: 1.3 } : undefined}>
      <Card>
        <Text className='mb-1 text-[17px] font-extrabold text-brown'>Dishes</Text>
        {items.map((i: Row) => {
          const gone = i.status === 'Cancelled'
          const step = STEPS[i.status]
          const canPick = isOpen && can('orders.cancel') && !gone
          const on = picked.includes(i.id)
          return (
            <View key={i.id} className='flex-row items-start gap-2 border-t border-line py-3'>
              {canPick && <Pressable accessibilityRole='checkbox' accessibilityState={{ checked: on }} accessibilityLabel={`Choose ${i.name}`} hitSlop={8} onPress={() => setPicked(on ? picked.filter((x) => x !== i.id) : [...picked, i.id])} className='h-11 w-8 items-center'><Ionicons name={on ? 'checkbox' : 'square-outline'} size={22} color={on ? C.burgundy : C.muted} /></Pressable>}
              <View className='flex-1'>
                <Text className={`text-[15px] font-semibold ${gone ? 'text-muted line-through' : 'text-ink'}`}>{i.quantity} × {i.name}</Text>
                {choices(i) || i.cancelReason ? <Small>{[choices(i), i.cancelReason].filter(Boolean).join(', ')}</Small> : null}
                <View className='mt-1.5'><Badge value={i.status} /></View>
              </View>
              <View className='items-end gap-2'><Text className={`text-[15px] font-bold ${gone ? 'text-muted line-through' : 'text-ink'}`}>{money(round2(i.quantity * i.unitPrice))}</Text>
                {!gone && step && (can('kitchen.update') || (i.status === 'Ready' && can('tables.service'))) && <Button small kind='plain' label={step[1]} disabled={busy} onPress={() => change('/orders/items/status', { itemIds: [i.id], status: step[0] })} />}</View>
            </View>
          )
        })}
        <View className='mt-3 flex-row flex-wrap gap-2'>
          {small('Add dishes', () => { useCart.getState().begin({ addTo: { id: bill.id, orderNumber: bill.orderNumber, tableNumber: bill.tableNumber, orderType: bill.orderType } }); router.navigate('/staff/pos') }, editable && can('orders.create'), 'plain', 'add')}
          {small('Move table', () => setForm(forms.move()), editable && bill.orderType === 'dine_in' && can('orders.edit'), 'plain', 'swap-horizontal')}
          {small('Merge', () => setForm(forms.merge()), editable && !bill.webOrderId && can('orders.edit'), 'plain', 'git-merge-outline')}
          {small('Split bill', () => setOpen('split'), editable && !bill.webOrderId && active.length > 0 && can('orders.edit'), 'plain', 'cut-outline')}
          {small(chosen.length ? `Cancel ${chosen.length} chosen` : 'Cancel order', cancel, active.length > 0 && can('orders.cancel'), 'danger')}
        </View>
      </Card>
      {bill.orderType === 'delivery' && can('delivery.manage', 'delivery.own') && !['Cancelled', 'Refunded'].includes(bill.stage) && !bill.deliveredAt && <View className='mt-3'><Button kind='plain' icon='bicycle-outline' label='Open the deliveries' onPress={() => router.navigate('/staff/delivery')} /></View>}
      <Title>Details</Title>
      <Card>
        <Facts rows={[['Ordered', when(bill.createdAt)], ['Type', `${words(bill.orderType)}, ${words(bill.channel)}`], ['Customer', bill.customerName], ['Phone', bill.phone && <Call phone={bill.phone} />], ['Guests', bill.guests], ['Waiter', bill.waiter], ['Their number', bill.externalRef], ['Invoice', bill.invoiceNumber],
          ['Address', addressText && <Pressable accessibilityRole='link' onPress={() => Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(addressText)}`)}><Text className='text-right text-[15px] font-semibold text-burgundy underline'>{addressText}</Text></Pressable>],
          ['Rider', bill.rider], ['Picked up', bill.pickedUpAt && time(bill.pickedUpAt)], ['Delivered', bill.deliveredAt && time(bill.deliveredAt)], ['Note', bill.note], ['Cancelled because', bill.cancelReason]]} />
        {isOpen && can('orders.create') && <View className='mt-2 flex-row'><Button small kind='plain' icon='person-outline' label={bill.phone ? 'Change customer' : 'Add customer'} onPress={() => setForm(forms.customer())} /></View>}
      </Card>
      <Title>Kitchen tickets</Title>
      <View className='flex-row flex-wrap gap-2'>{tickets.map((t: Row) => small(`Print KOT ${t.kotNumber}`, () => { act(async () => { await print(ticketHtml(bill, t, items.filter((i: Row) => i.ticketId === t.id && i.status !== 'Cancelled'), paper)); wrote('KOT') }) }, true, 'plain', 'print-outline'))}</View>
    </View>
  )
  const right = (
    <View style={wide ? { flex: 1 } : { marginTop: 16 }}>
      <Card>
        <Text className='mb-1 text-[17px] font-extrabold text-brown'>Bill</Text>
        <Sum label='Subtotal' value={bill.subtotal} />
        {bill.discount > 0 && <Sum label='Discount' value={-bill.discount} note={[bill.discountPercent > 0 && `${bill.discountPercent}%`, bill.couponCode, bill.pointsRedeemed > 0 && `${bill.pointsRedeemed} points`, bill.discountReason].filter(Boolean).join(', ')} />}
        {bill.serviceCharge > 0 && <Sum label={`Service charge (${bill.servicePercent}%)`} value={bill.serviceCharge} />}
        {bill.deliveryCharge > 0 && <Sum label='Delivery charge' value={bill.deliveryCharge} />}
        {bill.taxLines.map((t: Row) => <Sum key={t.rate} label={`GST ${t.rate}%${bill.pricesIncludeTax ? ' (included)' : ''}`} value={t.tax} />)}
        {bill.roundOff !== 0 && <Sum label='Round off' value={bill.roundOff} />}
        <Sum big label='Total' value={bill.total} />
        {isOpen && bill.due !== bill.total && <Sum label='Still to pay' value={bill.due} />}
        <View className='my-3 flex-row flex-wrap gap-2'>
          {small('Discount', () => setForm(forms.discount()), editable && can('discounts.give', 'discounts.approve'))}
          {small('Coupon', () => setForm(forms.coupon()), editable && can('orders.create'))}
          {small('Use points', () => setForm(forms.points()), editable && Boolean(bill.customerId) && !bill.pointsRedeemed && can('payments.take'))}
          {small('Charges', () => setForm(forms.charges()), editable && can('payments.take'))}
        </View>
        {isOpen && bill.due > 0 && can('payments.take') && <Button icon='card-outline' label={`Take payment ${money(bill.due)}`} onPress={() => setOpen('pay')} />}
        <View className='mt-3 flex-row flex-wrap gap-2'>
          {small('Print bill', () => { act(async () => { await print(receipt()); wrote('Bill') }) }, true, 'plain', 'print-outline')}
          {small('Share receipt', () => { act(() => shareReceipt(receipt(), `bill-${bill.orderNumber}`, paper, active.length + payments.length)) }, true, 'plain', 'share-outline')}
          {small(bill.invoiceNumber ? 'Invoice (PDF)' : 'Make invoice', invoice, bill.total > 0 && bill.status !== 'void' && (Boolean(bill.invoiceNumber) || can('payments.take')), 'plain', 'document-text-outline')}
        </View>
      </Card>
      {payments.length + refunds.length > 0 && <Title>Payments</Title>}
      <View className='gap-2'>
        {payments.map((p: Row) => {
          const rest = round2(p.amount - paidBack(p.id))
          return <Card key={p.id}><View className='flex-row items-center'><View className='flex-1'><Text className='text-[16px] font-bold text-ink'>{money(p.amount)} {words(p.method)}{p.tip > 0 ? ` + ${money(p.tip)} tip` : ''}</Text><Small>{[when(p.paidAt), p.reference || p.paymentId].filter(Boolean).join(' · ')}</Small></View>{rest > 0 && small('Refund', () => refund(p, rest), can('payments.refund'))}</View></Card>
        })}
        {refunds.map((r: Row) => <Card key={r.id}><View className='flex-row items-center'><View className='flex-1'><Text className='text-[16px] font-bold text-ink'>{money(-r.amount)} refund</Text><Small>{r.reason}</Small></View>
          {r.status === 'pending' && can('payments.refund') ? <Button small kind='plain' label='Check' onPress={async () => { if (await ask({ title: 'Did Razorpay send this refund?', text: 'Look it up in the Razorpay dashboard under Refunds first.', yes: 'Yes, it is there' })) change('/orders/refund/settle', { refundId: r.id, done: true }) }} /> : <Badge value={r.status} />}</View></Card>)}
      </View>
      <Title>What happened</Title>
      <Card>{events.map((e: Row, i: number) => <View key={i} className={`flex-row gap-3 py-2 ${i ? 'border-t border-line' : ''}`}><Text className='w-[70px] text-[13px] font-bold text-brown'>{time(e.createdAt)}</Text><Text className='flex-1 text-[14px] text-ink'>{e.type}{e.details ? `: ${e.details}` : ''}{e.staffName ? ` (${e.staffName})` : ''}</Text></View>)}</Card>
    </View>
  )
  return (
    <>
      <View className='mb-3 flex-row flex-wrap gap-2'><Badge value={bill.stage} />{bill.status === 'paid' ? <Badge value='paid' /> : isOpen && <Badge value={`${money(bill.due)} to pay`} tone='wait' />}</View>
      <View style={wide ? { flexDirection: 'row', gap: 16, alignItems: 'flex-start' } : undefined}>{left}{right}</View>
      {form && <FormSheet {...form} onClose={() => setForm(null)} />}
      {open === 'pay' && <PaySheet due={bill.due} onClose={() => setOpen('')} onPay={async (rows) => {
        // What is due is asked again right before, so two phones cannot take the same money
        const fresh = await get(`/orders/details?billId=${bill.id}`)
        if (fresh.bill.due !== bill.due) { await changed(); throw new Error(`The amount has changed: ${money(fresh.bill.due)} is still to pay.`) }
        await send('/orders/pay', { billId: bill.id, payments: rows })
      }} />}
      {open === 'split' && <SplitSheet items={active} onClose={() => setOpen('')} onSplit={async (rows) => { await send('/orders/split', { billId: bill.id, items: rows }) }} />}
    </>
  )
}
