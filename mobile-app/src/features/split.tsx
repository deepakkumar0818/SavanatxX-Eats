import { useState } from 'react'
import { Text, View } from 'react-native'
import type { Row } from '@/lib/api'
import { useAct } from '@/lib/queries'
import { Button, Small, Stepper } from '@/ui/base'
import { Sheet } from '@/ui/sheet'

/** Dishes that go on a second bill, for guests who pay for what they had. */
export function SplitSheet({ items, onSplit, onClose }: { items: Row[]; onSplit: (items: Row[]) => Promise<unknown>; onClose: () => void }) {
  const [take, setTake] = useState<Record<string, number>>({})
  const { busy, act } = useAct()
  const rows = items.filter((i) => take[i.id] > 0).map((i) => ({ id: i.id, quantity: take[i.id] }))
  const taken = rows.reduce((n, r) => n + r.quantity, 0), all = items.reduce((n, i) => n + i.quantity, 0)
  return (
    <Sheet title='Move dishes to a second bill' onClose={onClose} busy={busy} footer={<View className='gap-2'>{taken > 0 && taken >= all && <Small className='text-center'>Leave at least one dish on the first bill.</Small>}<Button label={taken ? `Make a second bill with ${taken}` : 'Choose dishes'} busy={busy} disabled={!taken || taken >= all} onPress={async () => { if (await act(() => onSplit(rows), 'The second bill is made')) onClose() }} /></View>}>
      {items.map((i) => <View key={i.id} className='flex-row items-center border-b border-line py-3'><View className='flex-1 pr-3'><Text className='text-[15px] font-semibold text-ink'>{i.name}</Text><Small>{i.quantity} on this bill</Small></View>
        <Stepper name={i.name} value={take[i.id] ?? 0} onChange={(by) => setTake({ ...take, [i.id]: Math.min(Math.max((take[i.id] ?? 0) + by, 0), i.quantity) })} /></View>)}
    </Sheet>
  )
}
