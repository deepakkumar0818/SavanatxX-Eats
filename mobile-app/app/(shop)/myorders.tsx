import { useState } from 'react'
import { View } from 'react-native'
import { rupees } from '@site/utils/money'
import type { Row as Data } from '@/lib/api'
import { toast } from '@/ui/toast'
import { InvoiceButtons, invoiceNumber } from '@/shop/invoice'
import { OrderBill } from '@/shop/bill'
import { Page } from '@/shop/shell'
import { isAvailable } from '@/shop/dish'
import { addMany, openLogin, useMenu, useMine, useShop } from '@/shop/store'
import { Btn, card, go, G, gradient, Icon, K, Loading, Popup, Section, T, Tap, useWide } from '@/shop/ui'

const when = (d: string) => new Date(d).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' })
const LOOK: Record<string, [emoji: string, back: string, text: string]> = { 'Food Processing': ['🍳', G.wait, '#a3480b'], 'Out for delivery': ['🚚', 'linear-gradient(135deg, #e3f2fd 0%, #bbdefb 100%)', '#1565c0'], Delivered: ['✅', G.good, K.green] }
const NONE = {}
const Tag = ({ children, back = '#f5f5f5', color = K.ink }: { children: React.ReactNode; back?: string; color?: string }) => <View style={{ paddingVertical: 4, paddingHorizontal: 12, borderRadius: 999, backgroundColor: back }}><T s={13} w={500} c={color}>{children}</T></View>

export default function MyOrders() {
  const { token, ready } = useShop()
  const { menu } = useMenu()
  const { inner } = useWide()
  // Orders change while the kitchen works, so the list asks again by itself
  const { data, error, refresh } = useMine<{ data: Data[] }>('/api/order/userorders', { body: NONE, every: 20000 })
  const [paper, setPaper] = useState<Data | null>(null)
  const orders = [...(data?.data ?? [])].sort((a, b) => Date.parse(b.date) - Date.parse(a.date))
  const number = (status?: string) => (status ? orders.filter((o) => o.status === status).length : orders.length)
  // The dishes of an old order go back in the cart, at today's prices
  const again = (order: Data) => {
    const there = order.items.filter((i: Data) => menu.some((d) => d._id === i._id && isAvailable(d)))
    if (!there.length) { toast('These dishes are not available right now.', 'bad'); return }
    addMany(there.map((i: Data) => ({ id: i._id, quantity: i.quantity })))
    if (there.length < order.items.length) toast('Some dishes are not available and were left out.')
    go('/cart')
  }
  return (
    <Page onRefresh={refresh}>
      <Section top={24} style={{ maxWidth: 860 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 18 }}><T head serif s={26}>📦 My Orders</T>{token ? <Btn small kind='outline' icon='refresh' label='Refresh' onPress={() => { refresh() }} /> : null}</View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginBottom: 20 }}>{([['Total Orders'], ['Processing', 'Food Processing'], ['On the Way', 'Out for delivery'], ['Delivered', 'Delivered']] as [string, string?][]).map(([label, status]) => <View key={label} style={[card, { width: (Math.min(inner, 828) - 12) / 2, alignItems: 'center', paddingVertical: 16 }]}><T s={26} w={700} c={K.maroon}>{number(status)}</T><T s={13} c={K.muted}>{label}</T></View>)}</View>
        {!ready ? <Loading /> : !token ? <Nothing text='Sign in to see and track your orders.'><Btn label='Sign In' onPress={() => openLogin()} /></Nothing>
          : !data ? (error ? <Nothing text={error}><Btn label='Try again' onPress={() => { refresh() }} /></Nothing> : <Loading text='Loading your orders...' />)
            : !orders.length ? <Nothing text='No orders yet. Your orders will show here after you place one.'><Btn label='See the menu' to='/menu' /></Nothing>
              : <View style={{ gap: 18 }}>{orders.map((o) => { const [emoji, back, color] = LOOK[o.status] ?? ['', G.wait, '#a3480b']; const a = o.address; return (
                <View key={o._id} style={[card, { overflow: 'hidden' }]}>
                  <View style={{ gap: 10, padding: 16, backgroundColor: K.cream }}><T s={17} w={700}><T s={17} w={700} c={K.maroon}>#</T>{o._id.slice(-8).toUpperCase()}</T><View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}><T s={13} c={K.muted}>{when(o.date)}</T><Tag back={K.white}>{o.paymentMethod === 'COD' ? '💵 COD' : '💳 Online'}</Tag><Tag back={o.payment ? '#e8f5e9' : '#fff3e0'} color={o.payment ? K.green : '#a3480b'}>{o.payment ? '✓ Paid' : '⏳ Pending'}</Tag></View></View>
                  <View style={{ gap: 14, padding: 16 }}>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{o.items.map((i: Data, n: number) => <Tag key={n}>{i.name} × {i.quantity}</Tag>)}</View>
                    <View style={{ flexDirection: 'row', gap: 8 }}><Icon name='pin' size={18} color={K.maroon} /><T s={14} c={K.soft} style={{ flex: 1 }}>{a.street}, {a.city}, {a.state} - {a.zipCode ?? a.zipcode}</T></View>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T w={600}>Total</T><T s={18} w={700} c={K.maroon}>{rupees(o.amount)}</T></View>
                    <View accessible accessibilityLabel={`Status: ${o.status}`} style={[{ alignSelf: 'flex-start', paddingVertical: 8, paddingHorizontal: 16, borderRadius: 999, backgroundColor: K.cream }, gradient(back)]}><T s={14} w={600} c={color}>{emoji} {o.status}</T></View>
                    <View style={{ flexDirection: 'row', gap: 8 }}>{([['Order again', () => again(o)], ['Track', () => go(`/order/${o._id}`)], ['Invoice', () => setPaper(o)]] as [string, () => void][]).map(([label, work]) => <Tap key={label} label={`${label}, order ${o._id.slice(-8).toUpperCase()}`} onPress={work} style={{ flexGrow: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10, borderWidth: 1, borderColor: K.maroon, borderRadius: 10 }}><T s={14} w={600} c={K.maroon}>{label}</T></Tap>)}</View>
                  </View>
                </View>
              ) })}</View>}
      </Section>
      {paper && <Popup title='Order Invoice' onClose={() => setPaper(null)} width={520}>
        <T s={14} c={K.muted}>{invoiceNumber(paper)}</T>
        <T s={14} c={K.soft} style={{ marginTop: 6, marginBottom: 16 }}>{paper.address.firstName} {paper.address.lastName} · {when(paper.date)}{'\n'}{paper.paymentMethod === 'COD' ? 'Cash on Delivery' : 'Online Payment'}, {paper.payment ? 'paid' : 'pending'}</T>
        <OrderBill order={paper} /><InvoiceButtons order={paper} />
      </Popup>}
    </Page>
  )
}
const Nothing = ({ text, children }: { text: string; children: React.ReactNode }) => <View style={{ alignItems: 'center', gap: 18, paddingVertical: 40 }}><T c={K.soft} center>{text}</T>{children}</View>
