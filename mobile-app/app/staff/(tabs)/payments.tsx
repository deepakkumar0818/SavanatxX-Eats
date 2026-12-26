import { View } from 'react-native'
import { router } from 'expo-router'
import { Module } from '@/features/guard'
import { ago, money, round2, words } from '@/lib/format'
import { useLoad } from '@/lib/queries'
import { useCan } from '@/lib/session'
import { Badge, Button, Card, Small, Title } from '@/ui/base'
import { List } from '@/ui/list'

const due = (r: any) => round2(r.total - r.paid + r.refunded)
/** Bills that still have to be paid. */
export default function Payments() {
  const can = useCan()
  const register = useLoad(can('register.use') ? '/register' : '', 30000)
  const closed = register.data && !register.data.sessions.length
  return (
    <Module name='payments'>
      <List path='/orders' params={{ open: 'yes' }} everyMs={10000} search='Order, name, phone or table' empty='Every open order is paid.' keep={(r) => r.status === 'open' && due(r) > 0} onOpen={(r) => router.push(`/staff/order/${r.id}`)}
        top={<View className='gap-3'>{closed && <Card className='border border-warn'><Small className='mb-2'>No cash register is open. Open one before you take cash, so that the cash can be checked in the evening.</Small><View className='flex-row'><Button small kind='plain' label='Open a register' onPress={() => router.navigate('/staff/register')} /></View></Card>}<Title>Bills to pay</Title></View>}
        line={(r) => ({ title: r.tableNumber ? `Table ${r.tableNumber}` : `${words(r.orderType)} ${r.orderNumber}`, sub: `${r.orderNumber} · ${ago(r.createdAt)}`, more: r.dishes, right: money(due(r)), rightSub: r.paid > 0 ? `of ${money(r.total)}` : 'to pay', badge: <Badge value={r.stage} /> })} />
    </Module>
  )
}
