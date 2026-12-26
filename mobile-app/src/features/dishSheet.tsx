import { useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import Ionicons from '@expo/vector-icons/Ionicons'
import type { Row } from '@/lib/api'
import type { Option } from '@/lib/cart'
import { tap } from '@/lib/feel'
import { money } from '@/lib/format'
import { Button, Small } from '@/ui/base'
import { Input, Label } from '@/ui/form'
import { Sheet } from '@/ui/sheet'
import { C } from '@/ui/theme'

/** Sizes, extras and a wish for one dish. */
export function DishSheet({ dish, onAdd, onClose }: { dish: Row; onAdd: (options: Option[], note: string) => void; onClose: () => void }) {
  const [picked, setPicked] = useState<Record<string, string[]>>({})
  const [note, setNote] = useState('')
  const missing = dish.options.find((g: Row) => g.required && !picked[g.name]?.length)
  const options: Option[] = dish.options.flatMap((g: Row) => (picked[g.name] ?? []).map((choice) => ({ group: g.name, choice, price: Number(g.choices.find((c: Row) => c.name === choice)?.price) || 0 })))
  const choose = (g: Row, name: string) => {
    tap()
    setPicked((p) => {
      const now = p[g.name] ?? []
      if ((g.max || 1) === 1) return { ...p, [g.name]: now.includes(name) && !g.required ? [] : [name] }
      return { ...p, [g.name]: now.includes(name) ? now.filter((n) => n !== name) : now.length < g.max ? [...now, name] : now }
    })
  }
  return (
    <Sheet title={dish.name} onClose={onClose} footer={<Button disabled={Boolean(missing)} label={missing ? `Choose ${missing.name}` : `Add for ${money(dish.price + options.reduce((s, o) => s + o.price, 0))}`} onPress={() => onAdd(options, note.trim())} />}>
      {dish.options.map((g: Row) => (
        <View key={g.name} className='mb-4'>
          <View className='mb-1 flex-row items-baseline justify-between'><Text className='text-[16px] font-extrabold text-brown'>{g.name}</Text><Small>{g.required ? 'choose one' : g.max > 1 ? `up to ${g.max}` : 'optional'}</Small></View>
          {g.choices.map((c: Row) => {
            const on = (picked[g.name] ?? []).includes(c.name), many = g.max > 1
            return (
              <Pressable key={c.name} accessibilityRole={many ? 'checkbox' : 'radio'} accessibilityState={{ checked: on }} accessibilityLabel={`${c.name}${c.price > 0 ? `, plus ${money(c.price)}` : ''}`} onPress={() => choose(g, c.name)} className={`mb-2 min-h-[52px] flex-row items-center rounded-2xl border px-4 ${on ? 'border-burgundy bg-blush' : 'border-line bg-white'}`}>
                <Ionicons name={many ? (on ? 'checkbox' : 'square-outline') : on ? 'radio-button-on' : 'radio-button-off'} size={21} color={on ? C.burgundy : C.muted} />
                <Text className='ml-3 flex-1 text-[16px] font-semibold text-ink'>{c.name}</Text>{c.price > 0 && <Text className='text-[15px] font-bold text-ink'>+ {money(c.price)}</Text>}
              </Pressable>
            )
          })}
        </View>
      ))}
      <Label>Note for the kitchen</Label><Input label='Note for the kitchen' placeholder='Less spicy, no onion …' value={note} onChange={setNote} max={200} />
    </Sheet>
  )
}
