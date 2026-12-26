import { useEffect } from 'react'
import { Text, View } from 'react-native'
import { router } from 'expo-router'
import { backToCart, dropWaiting, isMine, isOld, retry, retryAll, useOutbox, type Waiting } from '@/lib/cart'
import { ago, money } from '@/lib/format'
import { useNetwork } from '@/lib/network'
import { changed, useAct } from '@/lib/queries'
import { useSession } from '@/lib/session'
import { Button, Card, Small } from '@/ui/base'
import { ask } from '@/ui/sheet'
import { toast } from '@/ui/toast'

/** Sends orders that had no answer: at once when the internet is back, and every 15 seconds. */
export function useOutboxSync(signedIn: boolean) {
  const online = useNetwork((s) => s.online)
  const open = useOutbox((s) => s.orders.filter((o) => !o.refused).length)
  useEffect(() => {
    if (!signedIn || !online || !open) return undefined
    const go = async () => { const sent = await retryAll(); if (sent) { toast(sent === 1 ? 'The waiting order reached the kitchen' : `${sent} waiting orders reached the kitchen`); changed() } }
    go()
    const timer = setInterval(go, 15000)
    return () => clearInterval(timer)
  }, [signedIn, online, open])
}

function WaitingOrder({ order }: { order: Waiting }) {
  const { busy, act } = useAct()
  const old = isOld(order)
  const fix = async () => { await backToCart(order); router.navigate('/staff/pos') }
  const remove = async () => {
    // Without an answer nobody knows if the kitchen has it
    const yes = await ask({ title: `Remove the order for ${order.title}?`, text: order.refused ? 'It was not saved by the server.' : 'It is not sure if the kitchen already has it. Look at the open orders first.', yes: 'Remove', danger: true })
    if (yes) dropWaiting(order.id)
  }
  return (
    <Card className={`mb-3 border ${order.refused || old ? 'border-bad' : 'border-warn'}`}>
      <View className='flex-row justify-between'><Text className='flex-1 text-[16px] font-bold text-ink'>{order.title}</Text><Text className='text-[16px] font-bold text-ink'>{money(order.total)}</Text></View>
      <Small>{order.lines.map((l) => `${l.quantity} × ${l.name}`).join(', ')}</Small>
      <Text className='mt-1.5 text-[14px] font-semibold text-[#8A5300]'>{order.refused ? `Not accepted: ${order.refused}` : old ? `Not sent for ${ago(new Date(order.at).toISOString())}. Please decide.` : 'Not confirmed yet. It is sent again by itself.'}</Text>
      <View className='mt-3 flex-row flex-wrap gap-2'>
        {order.refused ? <Button small label='Correct it' onPress={fix} /> : <Button small kind='plain' label='Send now' busy={busy} onPress={() => { act(async () => { await retry(order); await changed() }, 'Sent to the kitchen') }} />}
        {(order.refused || old) && <Button small kind='danger' label='Remove' onPress={remove} />}
      </View>
    </Card>
  )
}
/** Orders of this person that the server has not confirmed. Nothing is shown when there are none. */
export function WaitingOrders() {
  const orders = useOutbox((s) => s.orders)
  useSession((s) => s.me)
  return <>{orders.filter(isMine).map((o) => <WaitingOrder key={o.id} order={o} />)}</>
}
