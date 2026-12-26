import { useState } from 'react'
import { ScrollView, Text, View } from 'react-native'
import { router } from 'expo-router'
import type { Row } from '@/lib/api'
import { dishCount, priceOf, sendOrder, totalOf, useCart } from '@/lib/cart'
import { money, round2, words } from '@/lib/format'
import { useNetwork } from '@/lib/network'
import { changed, useAct } from '@/lib/queries'
import { useCan } from '@/lib/session'
import { Badge, Button, Card, Empty, Small, Stepper, Tabs } from '@/ui/base'
import { Check, Input, Label, Select } from '@/ui/form'
import { ask } from '@/ui/sheet'
import { toast } from '@/ui/toast'

/** The order before it goes to the kitchen: dishes, table or address, and notes. */
export function Checkout({ data, onSent }: { data: Row; onSent?: () => void }) {
  const { lines, details: d, addTo, set, change, note, clear } = useCart()
  const can = useCan()
  const online = useNetwork((s) => s.online)
  const { busy, act } = useAct()
  const [noting, setNoting] = useState('')
  const tables = (data.tables as Row[]).filter((t) => !t.mergedInto && t.status !== 'maintenance')
  const table = tables.find((t) => t.id === d.tableId)
  const outside = ['swiggy', 'zomato'].includes(d.channel)
  const needsAddress = !addTo && d.orderType === 'delivery' && !outside
  const missing = !lines.length ? 'Add a dish first' : addTo ? '' : d.orderType === 'dine_in' && !table ? 'Choose a table' : needsAddress && !d.phone.trim() ? 'Enter the phone number' : needsAddress && !d.address.trim() ? 'Enter the address' : ''
  const title = addTo ? `${addTo.orderNumber}${addTo.tableNumber ? `, table ${addTo.tableNumber}` : ''}` : d.orderType === 'dine_in' ? `Table ${table?.tableNumber ?? ''}` : words(d.orderType)
  const send = (open: boolean) => act(async () => {
    const answer = await sendOrder(title)
    if (answer) toast(`${answer.bill.orderNumber} sent to the kitchen`)
    else toast('No answer from the server. The order waits here and is sent again by itself.', 'bad')
    changed(); onSent?.()
    if (answer && open) router.push(`/staff/order/${answer.bill.id}`)
  })
  if (!lines.length && !onSent) return <Empty icon='cart-outline'>Tap a dish to add it to the order.</Empty>
  return (
    <View className='flex-1'>
      <ScrollView keyboardShouldPersistTaps='handled' contentContainerStyle={{ padding: 16, paddingBottom: 24 }}>
        {addTo ? <Card className='mb-3'><Text className='text-[15px] font-semibold text-ink'>These dishes are added to {title}.</Text></Card> : (
          <View className='mb-4 gap-3'>
            <Tabs tabs={[['dine_in', 'Dine-in'], ['takeaway', 'Takeaway'], ['delivery', 'Delivery']]} value={d.orderType} onChange={(orderType) => set({ orderType, channel: orderType === 'dine_in' ? 'pos' : d.channel })} />
            {d.orderType === 'dine_in' ? (
              <View className='flex-row gap-3'>
                <View className='flex-1'><Label required>Table</Label><Select label='Table' value={d.tableId} onChange={(tableId) => set({ tableId })} options={tables.map((t) => [t.id, `${t.tableNumber} · ${t.billId ? `open bill ${money(t.total)}` : `${words(t.status)}, ${t.capacity} seats`}`])} /></View>
                <View className='w-24'><Label>Guests</Label><Input label='Guests' keyboard='number-pad' value={d.guests} onChange={(guests) => set({ guests: guests.replace(/\D/g, '') })} max={3} /></View>
              </View>
            ) : <View><Label>Came by</Label><Select label='Came by' value={d.channel} onChange={(channel) => set({ channel })} options={[['pos', 'Counter'], ['phone', 'Phone'], ['swiggy', 'Swiggy'], ['zomato', 'Zomato']]} /></View>}
            {table?.billId && d.orderType === 'dine_in' && <Small>Table {table.tableNumber} has an open bill. These dishes are added to it.</Small>}
            {outside && <View><Label>Their order number</Label><Input label='Their order number' value={d.externalRef} onChange={(externalRef) => set({ externalRef })} max={60} /></View>}
            <View className='flex-row gap-3'>
              <View className='flex-1'><Label required={needsAddress}>Phone</Label><Input label='Phone' keyboard='phone-pad' value={d.phone} onChange={(phone) => set({ phone })} max={20} /></View>
              <View className='flex-1'><Label>Name</Label><Input label='Customer name' value={d.customerName} onChange={(customerName) => set({ customerName })} max={100} /></View>
            </View>
            {needsAddress && <><View><Label required>Address</Label><Input label='Address' area value={d.address} onChange={(address) => set({ address })} max={400} /></View>
              <View><Label>Delivery charge</Label><Input label='Delivery charge' keyboard='decimal-pad' placeholder={String(data.settings.delivery.charge)} value={d.deliveryCharge} onChange={(deliveryCharge) => set({ deliveryCharge })} /></View></>}
          </View>
        )}
        <Card>
          <View className='flex-row items-center justify-between'><Text className='text-[17px] font-extrabold text-brown'>{dishCount(lines)}</Text>{lines.length > 0 && <Button small kind='ghost' label='Clear' onPress={async () => { if (await ask({ title: 'Remove all dishes from this order?', yes: 'Remove', danger: true })) clear() }} />}</View>
          {lines.map((l) => (
            <View key={l.key} className='border-t border-line py-3'>
              <View className='flex-row items-center gap-3'>
                <View className='flex-1'><Text className='text-[15px] font-bold text-ink'>{l.name}</Text>{l.options.length > 0 && <Small>{l.options.map((o) => o.choice).join(', ')}</Small>}<Text className='text-[14px] font-semibold text-burgundy'>{money(round2(l.quantity * priceOf(l)))}</Text></View>
                <Stepper name={l.name} value={l.quantity} onChange={(by) => change(l.key, by)} />
              </View>
              {noting === l.key || l.note ? <View className='mt-2'><Input label={`Note for ${l.name}`} placeholder='Note for the kitchen' value={l.note} onChange={(text) => note(l.key, text)} max={200} /></View> : <Text accessibilityRole='button' onPress={() => setNoting(l.key)} className='mt-1 py-1 text-[13px] font-bold text-burgundy'>Add a note</Text>}
            </View>
          ))}
          {!lines.length && <Empty icon='cart-outline'>No dishes yet.</Empty>}
        </Card>
        <View className='mt-4'><Label>Note for the whole order</Label><Input label='Note for the whole order' value={d.note} onChange={(text) => set({ note: text })} max={300} /></View>
        <Check label='Urgent' hint='The kitchen sees it at the top.' value={d.priority} onChange={(priority) => set({ priority })} />
      </ScrollView>
      <View className='gap-2 border-t border-line bg-white px-4 pb-4 pt-3'>
        <View className='flex-row items-center justify-between'><Text className='text-[16px] font-bold text-ink'>Dishes</Text><Text className='text-[21px] font-extrabold text-burgundy'>{money(totalOf(lines))}</Text></View>
        {data.offer && !outside && !addTo && <Badge value={data.offer.title} tone='good' />}
        <Small>Discounts, service charge{data.settings.tax.gstin ? ', GST' : ''} and payment come on the bill. The server works out the final amount.</Small>
        {!online && <Text className='text-[13px] font-semibold text-[#8A5300]'>No internet: the order is kept on this phone and sent as soon as there is a connection.</Text>}
        <View className='flex-row gap-3'>
          {can('orders.view') && online && <Button grow kind='plain' label='Send and bill' disabled={Boolean(missing)} busy={busy} onPress={() => { send(true) }} />}
          <Button grow label={missing || 'Send to kitchen'} disabled={Boolean(missing)} busy={busy} onPress={() => { send(false) }} />
        </View>
      </View>
    </View>
  )
}
