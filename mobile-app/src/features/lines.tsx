import { Text, View } from 'react-native'
import type { Row } from '@/lib/api'
import { Button, Card, IconButton, Title } from '@/ui/base'
import { Input, Label, Select } from '@/ui/form'

/** Ingredients with an amount, and a price for purchase orders. Amounts are in the unit the ingredient is bought in. */
export function Lines({ items, lines, onChange, priced }: { items: Row[]; lines: Row[]; onChange: (l: Row[]) => void; priced?: boolean }) {
  const set = (n: number, more: Row) => onChange(lines.map((l, i) => (i === n ? { ...l, ...more } : l)))
  return (
    <View><Title>Ingredients</Title>
      {lines.map((l, i) => {
        const item = items.find((x) => x.id === l.itemId)
        return (
          <Card key={i} className='mb-3'>
            <View className='flex-row items-center gap-2'><View className='flex-1'><Select label={`Ingredient ${i + 1}`} value={l.itemId} onChange={(itemId) => set(i, { itemId })} options={items.filter((x) => x.id === l.itemId || !lines.some((o) => o.itemId === x.id)).map((x) => [x.id, x.name])} /></View>{lines.length > 1 && <IconButton icon='trash-outline' label={`Remove ingredient ${i + 1}`} color='#B3261E' onPress={() => onChange(lines.filter((_, n) => n !== i))} />}</View>
            <View className='mt-3 flex-row gap-2'>
              <View className='flex-1'><Label required>Amount{item ? ` (${item.purchaseUnit})` : ''}</Label><Input label={`Amount ${i + 1}`} keyboard='decimal-pad' value={String(l.quantity ?? '')} onChange={(quantity) => set(i, { quantity })} /></View>
              {priced && <><View className='flex-1'><Label required>Price each</Label><Input label={`Price ${i + 1}`} keyboard='decimal-pad' value={String(l.rate ?? '')} onChange={(rate) => set(i, { rate })} /></View><View className='w-20'><Label>GST %</Label><Input label={`GST percent ${i + 1}`} keyboard='decimal-pad' value={String(l.taxRate ?? '')} onChange={(taxRate) => set(i, { taxRate })} /></View></>}
            </View>
          </Card>
        )
      })}
      <Button small kind='plain' icon='add' label='Add an ingredient' onPress={() => onChange([...lines, { itemId: '', quantity: '' }])} />
      {!items.length && <Text className='mt-2 text-[13px] text-[#B3261E]'>There are no ingredients yet. Add them under Inventory.</Text>}
    </View>
  )
}
/** Says what is missing, before the server is asked. */
export const checkLines = (lines: Row[], priced = false) => { if (lines.some((l) => !l.itemId || !(Number(l.quantity) > 0) || (priced && (l.rate === '' || l.rate === undefined || !(Number(l.rate) >= 0))))) throw new Error(`Every ingredient needs an amount${priced ? ' and a price' : ''}.`) }
