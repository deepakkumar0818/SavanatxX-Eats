import { useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import { Image } from 'expo-image'
import * as ImagePicker from 'expo-image-picker'
import { Platform } from 'react-native'
import { upload, type Row } from '@/lib/api'
import { tap } from '@/lib/feel'
import { photo } from '@/lib/photo'
import { changed, useAll } from '@/lib/queries'
import { useSession } from '@/lib/session'
import { Button, Card, IconButton, Small, Title } from '@/ui/base'
import { Check, FormSheet, Input, type Field } from '@/ui/form'
import { toast } from '@/ui/toast'

/** The categories of the website (website-next/src/utils/category.js). Others that are in use are added to them. */
const CATEGORIES = ['Breakfast', 'Starters', 'Main Course', 'Pizza', 'Burgers', 'Beverages', 'Salad', 'Rolls', 'Desserts', 'Sandwich', 'Cake', 'Pure Veg', 'Pasta', 'Noodles']
const ALLERGENS = ['Dairy', 'Gluten', 'Eggs', 'Nuts', 'Soy', 'Fish', 'Shellfish', 'Sesame']
const MAX = 4 * 1024 * 1024 // the server takes 4 MB

async function takePhoto(camera: boolean): Promise<ImagePicker.ImagePickerAsset | null> {
  if (camera && !(await ImagePicker.requestCameraPermissionsAsync()).granted) { toast('Allow the camera in the settings of the phone.', 'bad'); return null }
  const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], allowsEditing: true, aspect: [4, 3], quality: 0.6 }
  const result = await (camera ? ImagePicker.launchCameraAsync(options) : ImagePicker.launchImageLibraryAsync(options))
  const picked = result.canceled ? null : result.assets[0]
  if (picked?.fileSize && picked.fileSize > MAX) { toast('This photo is larger than 4 MB. Please choose a smaller one.', 'bad'); return null }
  return picked
}

/** Adds or changes a dish. The photo goes to the website, which stores it where all dish photos are. */
export function DishForm({ dish, categories, onClose }: { dish: Row; categories: string[]; onClose: () => void }) {
  const { branches } = useSession()
  const stations = useAll('/stations').rows.filter((s) => s.isActive)
  const [image, setImage] = useState<ImagePicker.ImagePickerAsset | null>(null)
  const isNew = !dish._id
  const fields: Field[] = [
    { name: 'name', label: 'Name', required: true }, { name: 'description', label: 'Description', type: 'area', required: true }, { name: 'category', label: 'Category', type: 'select', required: true, options: [...new Set([...CATEGORIES, ...categories])].map((c) => [c, c]) }, { name: 'price', label: 'Price (₹)', type: 'number', min: 0, required: true },
    { name: 'isVeg', label: 'Veg or non-veg', type: 'select', required: true, options: [['true', 'Veg'], ['false', 'Non-veg']] }, { name: 'spice', label: 'Spice level', type: 'select', options: [['', 'Not shown'], ['none', 'Not spicy'], ['mild', 'Mild'], ['medium', 'Medium'], ['hot', 'Hot']] },
    { name: 'prepMins', label: 'Ready in (minutes)', type: 'number', min: 1, max: 180, whole: true, required: true, start: 15 }, { name: 'stock', label: 'Portions in stock', type: 'number', min: 0, whole: true, hint: 'Leave empty to not count' }, { name: 'taxRate', label: 'GST %', type: 'number', min: 0, max: 100, hint: 'Empty: the usual rate' },
    { name: 'stationId', label: 'Kitchen station', type: 'select', options: [['', 'By category'], ...stations.map((s): [string, string] => [s.id, s.name])] }, ...(branches.length > 1 ? [{ name: 'branchId', label: 'On the menu of', type: 'select', options: [['', 'Every branch'], ...branches.map((b): [string, string] => [b.id, b.name])] } as Field] : []),
    ...(isNew ? [{ name: 'status', label: 'On the menu', type: 'select', start: 'available', options: [['available', 'Available now'], ['unavailable', 'Unavailable, show it later']] } as Field] : []),
  ]
  const save = async (v: Row) => {
    if (isNew && !image) throw new Error('Please add a photo of the dish.')
    const form = new FormData()
    if (!isNew) form.append('id', dish._id)
    for (const f of fields) form.append(f.name, String(v[f.name] ?? ''))
    form.append('allergens', v.allergens.join(','))
    form.append('options', JSON.stringify(v.options.map((g: Row) => ({ ...g, max: Number(g.max) || 1, choices: g.choices.map((c: Row) => ({ ...c, price: Number(c.price) || 0 })) }))))
    if (image) {
      const name = image.fileName ?? 'dish.jpg', type = image.mimeType ?? 'image/jpeg'
      if (Platform.OS === 'web') form.append('image', image.file as Blob, name)
      else form.append('image', { uri: image.uri, name, type } as unknown as Blob)
    }
    await upload(`/api/food/${isNew ? 'add' : 'update'}`, form)
    toast(isNew ? 'The dish is added' : 'The dish is saved')
    await changed()
  }
  return (
    <FormSheet title={isNew ? 'Add a dish' : dish.name} fields={fields} onClose={onClose} onSave={save}
      value={{ ...dish, isVeg: dish.isVeg === true ? 'true' : dish.isVeg === false ? 'false' : '', options: dish.options ?? [], allergens: dish.allergens ?? [] }}>
      {(v, set) => {
        const groups = v.options as Row[]
        const setGroup = (n: number, more: Row) => set({ options: groups.map((g, i) => (i === n ? { ...g, ...more } : g)) })
        const setChoice = (n: number, c: number, more: Row) => setGroup(n, { choices: groups[n].choices.map((x: Row, i: number) => (i === c ? { ...x, ...more } : x)) })
        const shown = image?.uri ?? (dish.image && photo(dish.image, 600))
        return (
          <>
            <Title>Photo</Title>
            {shown ? <Image source={shown} contentFit='cover' accessibilityLabel='Photo of the dish' style={{ width: '100%', aspectRatio: 4 / 3, borderRadius: 24, marginBottom: 12 }} /> : null}
            <View className='flex-row gap-2'><Button small grow kind='plain' icon='camera-outline' label='Camera' onPress={async () => { const p = await takePhoto(true); if (p) setImage(p) }} /><Button small grow kind='plain' icon='images-outline' label='Choose a photo' onPress={async () => { const p = await takePhoto(false); if (p) setImage(p) }} /></View>
            <Title>Sizes and extras</Title>
            {groups.map((g, n) => (
              <Card key={n} className='mb-3'>
                <View className='flex-row items-center gap-2'><View className='flex-1'><Input label='Name of the choice' placeholder='Size, extras …' max={40} value={g.name} onChange={(name) => setGroup(n, { name })} /></View><IconButton icon='trash-outline' label='Remove this group' color='#B3261E' onPress={() => set({ options: groups.filter((_, i) => i !== n) })} /></View>
                <Check label='Guest must choose' value={Boolean(g.required)} onChange={(required) => setGroup(n, { required })} />
                <View className='mb-3 flex-row items-center gap-3'><Text className='flex-1 text-[15px] font-semibold text-ink'>How many may be chosen</Text><View className='w-20'><Input label='How many may be chosen' keyboard='number-pad' value={String(g.max)} onChange={(max) => setGroup(n, { max: max.replace(/\D/g, '') })} max={2} /></View></View>
                {g.choices.map((c: Row, i: number) => <View key={i} className='mb-2 flex-row items-center gap-2'><View className='flex-1'><Input label='Choice' placeholder='Half, Full …' max={40} value={c.name} onChange={(name) => setChoice(n, i, { name })} /></View><View className='w-24'><Input label={`Extra price of ${c.name}`} placeholder='+ ₹' keyboard='decimal-pad' value={String(c.price)} onChange={(price) => setChoice(n, i, { price })} /></View>{g.choices.length > 1 && <IconButton icon='close' label='Remove this choice' onPress={() => setGroup(n, { choices: g.choices.filter((_: Row, x: number) => x !== i) })} />}</View>)}
                <Button small kind='ghost' icon='add' label='Add a choice' onPress={() => setGroup(n, { choices: [...g.choices, { name: '', price: 0 }] })} />
              </Card>
            ))}
            <Button small kind='plain' icon='add' label='Add sizes or extras' onPress={() => set({ options: [...groups, { name: '', required: false, max: 1, choices: [{ name: '', price: 0 }] }] })} />
            <Small className='mt-2'>Prices are added to the price of the dish.</Small>
            <Title>Contains (allergens)</Title>
            <View className='flex-row flex-wrap gap-2'>{[...new Set([...ALLERGENS, ...v.allergens as string[]])].map((name) => { const on = v.allergens.includes(name); return <Pressable key={name} accessibilityRole='checkbox' accessibilityState={{ checked: on }} accessibilityLabel={name} onPress={() => { tap(); set({ allergens: on ? v.allergens.filter((x: string) => x !== name) : [...v.allergens, name] }) }} className={`min-h-[42px] justify-center rounded-full border px-4 ${on ? 'border-burgundy bg-burgundy' : 'border-line bg-white'}`}><Text className={`text-[14px] font-bold ${on ? 'text-white' : 'text-brown'}`}>{name}</Text></Pressable> })}</View>
            <Small className='mt-2'>If nothing is chosen, guests are told to ask your staff.</Small>
          </>
        )
      }}
    </FormSheet>
  )
}
