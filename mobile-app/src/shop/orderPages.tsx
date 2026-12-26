import { useState } from 'react'
import { Linking, View } from 'react-native'
import { telLink } from '@site/config/restaurant'
import { rupees } from '@site/utils/money'
import { followOrders, unfollowOrders, useOrderNews } from '../lib/push'
import type { Row as Data } from '../lib/api'
import { toast } from '../ui/toast'
import { OrderBill } from './bill'
import { InvoiceButtons } from './invoice'
import { Page, visit } from './shell'
import { openLogin, useOrder } from './store'
import { Btn, EmptyNote, Icon, K, Loading, Section, T, type IconName } from './ui'

const PAYMENT: Record<string, string> = { COD: 'Cash on delivery', UPI: 'UPI', CARD: 'Card' }
export const orderNumber = (o: Data) => `#${o._id.slice(-8).toUpperCase()}`
const Plain = ({ children }: { children: React.ReactNode }) => <View style={{ marginTop: 24, padding: 20, borderRadius: 24, backgroundColor: K.cream }}>{children}</View>
const NoOrder = ({ signedOut, error, refresh }: { signedOut: boolean; error: string; refresh: () => Promise<unknown> }) => (
  <Page>{!signedOut && !error ? <Loading /> : <Section><EmptyNote><T c={K.soft} center>{signedOut ? 'Sign in to see this order.' : error}</T>{signedOut ? <Btn label='Sign In' onPress={() => openLogin()} /> : <><Btn label='Try again' onPress={() => { refresh() }} /><Btn kind='outline' label='My Orders' to='/myorders' /></>}</EmptyNote></Section>}</Page>
)
function Facts({ order }: { order: Data }) {
  const rows = ([['Order number', orderNumber(order)], ['Payment', `${PAYMENT[order.paymentMethod] ?? 'Online'}${order.payment ? ', paid' : ''}`], ['Payment ID', order.paymentId], ['Deliver to', `${order.address.street}, ${order.address.city} ${order.address.zipCode ?? order.address.zipcode ?? ''}`], ['Note to the kitchen', order.note]] as [string, string][]).filter(([, v]) => v)
  return <View style={{ gap: 16, marginBottom: 20 }}>{rows.map(([a, b]) => <View key={a}><T s={14} c={K.soft}>{a}</T><T w={600}>{b}</T></View>)}</View>
}
/** Asked here, after the first order, because this is where news is useful. */
export function OrderNews() {
  const news = useOrderNews()
  const [busy, setBusy] = useState(false)
  const turn = async () => {
    setBusy(true)
    try {
      if (news.on) await unfollowOrders()
      else { await followOrders(true); if (useOrderNews.getState().text.startsWith('Switched off')) Linking.openSettings() }
    } catch (e) { toast((e as Error).message, 'bad') } finally { setBusy(false) }
  }
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}><Icon name='bell' size={26} color={K.maroon} /><View style={{ flex: 1 }}><T w={600}>Notifications about my orders</T><T s={14} c={K.soft} live>{news.text}</T></View>{(news.on || news.canAsk) && <Btn small kind='outline' label={news.on ? 'Switch off' : 'Switch on'} busy={busy} onPress={() => { turn() }} />}</View>
  )
}

export function OrderConfirmed({ id }: { id: string }) {
  const { order, error, signedOut, refresh } = useOrder(id)
  const news = useOrderNews()
  if (!order) return <NoOrder {...{ signedOut, error, refresh }} />
  if (['Pending Payment', 'Payment Failed'].includes(order.status)) return <TrackOrder id={id} />
  return (
    <Page onRefresh={refresh}>
      <Section style={{ maxWidth: 760 }}>
        <View style={{ alignItems: 'center' }}>
          <View style={{ width: 84, height: 84, alignItems: 'center', justifyContent: 'center', marginBottom: 20, borderRadius: 42, backgroundColor: K.green }}><Icon name='check' size={42} color={K.white} /></View>
          <T head serif s={30} center>Order Placed Successfully!</T>
          <T s={17} c={K.soft} center style={{ marginTop: 10 }}>Thank you, {order.address.firstName}. The kitchen has your order, and most deliveries take 25 to 30 minutes.</T>
        </View>
        {!news.on && news.canAsk && <Plain><OrderNews /></Plain>}
        <Plain><Facts order={order} /><OrderBill order={order} /></Plain>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 14, marginTop: 28 }}><Btn label='Track Your Order' to={`/order/${id}`} /><Btn kind='outline' label='Back to Home' to='/' /></View>
      </Section>
    </Page>
  )
}

const STEPS: [string, IconName, string, string][] = [['Food Processing', 'chef', 'Preparing your food', 'The kitchen has your order.'], ['Out for delivery', 'truck', 'On the way', 'Your order has left the restaurant.'], ['Delivered', 'check', 'Delivered', 'Enjoy your meal!']]
/** Follows the kitchen: the page asks the server again by itself until the order is delivered. */
export function TrackOrder({ id }: { id: string }) {
  const { order, error, signedOut, refresh } = useOrder(id)
  if (!order) return <NoOrder {...{ signedOut, error, refresh }} />
  const step = STEPS.findIndex(([s]) => s === order.status)
  const delivered = order.status === 'Delivered'
  return (
    <Page onRefresh={refresh}>
      <Section top={40} style={{ maxWidth: 760 }}>
        <T head serif s={30}>Track Your Order</T>
        {error ? <T c='#a3480b' style={{ marginTop: 12 }}>{error}</T> : null}
        <Plain>
          {order.status === 'Cancelled' ? <><T head serif s={24}>This order was cancelled</T><T c={K.soft} style={{ marginTop: 10 }}>If you have a question or paid online, please call us.</T></>
            : step < 0 ? <><T head serif s={24}>{order.status === 'Pending Payment' ? 'Waiting for your payment' : 'This order was not paid'}</T><T c={K.soft} style={{ marginTop: 10, marginBottom: 20 }}>The kitchen starts when the payment of {rupees(order.amount)} arrives. If you closed the payment window, please check out again. If money left your account, contact us.</T><Btn label='Back to Cart' to='/cart' /></>
              : STEPS.map(([status, icon, title, text], i) => {
                const state = i < step || delivered ? 'done' : i === step ? 'now' : ''
                return (
                  <View key={status} accessible accessibilityLabel={`${title}: ${state === 'done' ? 'done' : state ? 'now' : 'not yet'}`} style={{ flexDirection: 'row', gap: 18, paddingBottom: i < 2 ? 30 : 0 }}>
                    {i < 2 && <View style={{ position: 'absolute', top: 44, bottom: 0, left: 21, width: 2, backgroundColor: state === 'done' ? K.maroon : '#e3d2c1' }} />}
                    <View style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 22, backgroundColor: state === 'done' ? K.maroon : state ? K.gold : K.white }}><Icon name={state === 'done' ? 'check' : icon} size={22} color={state === 'done' ? K.white : state ? K.dark : K.soft} /></View>
                    <View style={{ flex: 1 }}><T s={18} w={600}>{title}</T>{i <= step && <T c={K.soft}>{text}</T>}</View>
                  </View>
                )
              })}
        </Plain>
        <Plain><T head serif s={24} style={{ marginBottom: 16 }}>Order Details</T><Facts order={order} /><OrderBill order={order} />{step >= 0 && <InvoiceButtons order={order} />}</Plain>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 14, marginTop: 28 }}><Btn kind='outline' icon='phone' label='Call Us' onPress={() => visit(telLink)} /><Btn kind='outline' label='All My Orders' to='/myorders' /></View>
      </Section>
    </Page>
  )
}
