import { useState } from 'react'
import { FlatList, Text, View } from 'react-native'
import Ionicons from '@expo/vector-icons/Ionicons'
import { Image } from 'expo-image'
import { DishForm } from '@/features/dishForm'
import { Module } from '@/features/guard'
import { post, type Row } from '@/lib/api'
import { money } from '@/lib/format'
import { photo } from '@/lib/photo'
import { changed, useAct, useLoad } from '@/lib/queries'
import { Badge, Button, Card, Empty, IconButton, Loaded, Small, Tabs, useWide } from '@/ui/base'
import { FormSheet, Input } from '@/ui/form'
import { usePull } from '@/ui/list'
import { ask } from '@/ui/sheet'

const hidden = (d: Row) => d.status !== 'available'
export default function Menu() {
  const menu = useLoad('/api/food/list?all=1', 60000)
  const pull = usePull(menu.refresh)
  const wide = useWide()
  const { busy, act } = useAct()
  const [category, setCategory] = useState('')
  const [text, setText] = useState('')
  const [form, setForm] = useState<Row | null>(null)
  const [stock, setStock] = useState<Row | null>(null)
  const dishes = (menu.data?.data ?? []) as Row[]
  const names = [...new Set(dishes.map((d) => d.category as string))].sort()
  const shown = dishes.filter((d) => (category === '#hidden' ? hidden(d) : category === '#veg' ? d.isVeg === null || d.isVeg === undefined : !category || d.category === category) && (!text || d.name.toLowerCase().includes(text.toLowerCase())))
  const change = (path: string, body: Row, done: string) => act(async () => { await post(path, body); await changed() }, done)
  const unknown = dishes.filter((d) => d.isVeg === null || d.isVeg === undefined).length
  return (
    <Module name='menu' actions={<IconButton icon='add-circle' label='Add a dish' onPress={() => setForm({})} />}>
      <View className='px-4 pt-3'><Input label='Find a dish' placeholder='Find a dish' value={text} onChange={setText} /><Tabs value={category} onChange={setCategory} tabs={[['', 'All', dishes.length], ['#hidden', 'Off the menu', dishes.filter(hidden).length], ...(unknown ? [['#veg', 'Veg not set', unknown] as [string, string, number]] : []), ...names.map((n): [string, string, number] => [n, n, dishes.filter((d) => d.category === n).length])]} /></View>
      {menu.data ? <FlatList key={String(wide)} data={shown} numColumns={wide ? 2 : 1} columnWrapperStyle={wide ? { gap: 12 } : undefined} keyExtractor={(d) => d._id} refreshControl={pull} contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 100 }} ListEmptyComponent={<Empty icon='fast-food-outline'>No dish here.</Empty>}
        renderItem={({ item: d }) => (
          <View style={{ flex: wide ? 0.5 : 1 }}><Card className={hidden(d) ? 'opacity-80' : ''}>
            <View className='flex-row gap-3'>
              {d.image ? <Image source={photo(d.image, 200)} recyclingKey={d._id} contentFit='cover' style={{ width: 84, height: 84, borderRadius: 18, backgroundColor: '#EFE6D8' }} /> : <View className='h-[84px] w-[84px] items-center justify-center rounded-2xl bg-[#EFE6D8]'><Ionicons name='image-outline' size={26} color='#BBA98F' /></View>}
              <View className='flex-1'><Text className='text-[16px] font-bold text-ink'>{d.name}</Text><Small>{d.category} · {d.prepMins} min{d.options?.length ? ` · ${d.options.length} option group${d.options.length > 1 ? 's' : ''}` : ''}</Small><Text className='mt-0.5 text-[17px] font-extrabold text-burgundy'>{money(d.price)}</Text>
                <View className='mt-1 flex-row flex-wrap gap-1.5'><Badge value={hidden(d) ? (d.status === 'out_of_stock' ? 'Sold out' : 'Off the menu') : 'On the menu'} tone={hidden(d) ? 'bad' : 'good'} />{d.isVeg === true ? <Badge value='Veg' tone='good' /> : d.isVeg === false ? <Badge value='Non-veg' tone='bad' /> : <Badge value='Veg not set' tone='wait' />}{d.stock !== null && d.stock !== undefined && <Badge value={`${d.stock} left`} tone={d.stock <= 5 ? 'wait' : 'off'} />}</View></View>
            </View>
            <View className='mt-3 flex-row gap-2'>
              <Button small grow kind='plain' disabled={busy} label={hidden(d) ? 'Show' : 'Hide'} onPress={() => { change('/api/food/status', { id: d._id, status: hidden(d) ? 'available' : 'unavailable' }, hidden(d) ? `${d.name} is on the menu` : `${d.name} is hidden`) }} />
              <Button small grow kind='plain' label='Portions' onPress={() => setStock(d)} /><Button small grow kind='plain' label='Edit' onPress={() => setForm(d)} />
              <IconButton icon='trash-outline' label={`Delete ${d.name}`} color='#B3261E' onPress={async () => { if (await ask({ title: `Delete ${d.name}?`, text: 'Old bills keep it. To take it off the menu for a while, use Hide.', yes: 'Delete', danger: true })) change('/api/food/remove', { id: d._id }, 'Deleted') }} />
            </View>
          </Card></View>
        )} /> : <View className='p-4'><Loaded from={menu}>{() => null}</Loaded></View>}
      {form && <DishForm dish={form} categories={names} onClose={() => setForm(null)} />}
      {stock && <FormSheet title={`Portions of ${stock.name}`} value={{ stock: stock.stock ?? '' }} onClose={() => setStock(null)} fields={[{ name: 'stock', label: 'Portions left', type: 'number', min: 0, whole: true, hint: 'Leave empty to not count. 0 takes the dish off the menu.' }]} onSave={async (v) => { await post('/api/food/update', { id: stock._id, stock: v.stock }); await changed() }} />}
    </Module>
  )
}
