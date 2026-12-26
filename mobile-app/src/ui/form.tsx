import { useState, type ReactNode } from 'react'
import { FlatList, Platform, Pressable, Switch, Text, TextInput, View, type KeyboardTypeOptions } from 'react-native'
import Ionicons from '@expo/vector-icons/Ionicons'
import { zodResolver } from '@hookform/resolvers/zod'
import { Controller, useForm } from 'react-hook-form'
import { z } from 'zod'
import type { Row } from '../lib/api'
import { day, words } from '../lib/format'
import { success, tap, warn } from '../lib/feel'
import { Button, Small } from './base'
import { DatePicker } from './picker'
import { Sheet } from './sheet'
import { C } from './theme'

export type Choice = string | [value: string, label: string]
export type Field = {
  name: string; label: string; type?: 'text' | 'number' | 'tel' | 'email' | 'password' | 'area' | 'select' | 'date' | 'time' | 'check'
  required?: boolean; hint?: string; options?: Choice[]; min?: number | string; max?: number | string; whole?: boolean; start?: unknown; placeholder?: string; show?: (v: Row) => boolean
}
const pair = (c: Choice): [string, string] => (typeof c === 'string' ? [c, words(c)] : c)

export const Label = ({ children, required }: { children: ReactNode; required?: boolean }) => <Text className='mb-1.5 text-[14px] font-semibold text-brown'>{children}{required && <Text className='text-bad'> *</Text>}</Text>
export function Input({ value, onChange, label, keyboard, area, secret, placeholder, bad, onBlur, max }: { value: string; onChange: (v: string) => void; label: string; keyboard?: KeyboardTypeOptions; area?: boolean; secret?: boolean; placeholder?: string; bad?: boolean; onBlur?: () => void; max?: number }) {
  const [hidden, setHidden] = useState(true)
  return (
    <View className={`flex-row items-center rounded-2xl border bg-white ${bad ? 'border-bad' : 'border-line'}`}>
      <TextInput accessibilityLabel={label} value={value} onChangeText={onChange} onBlur={onBlur} placeholder={placeholder} placeholderTextColor='#9A9089' keyboardType={keyboard} multiline={area} secureTextEntry={secret && hidden} maxLength={max}
        autoCapitalize={secret || keyboard === 'email-address' ? 'none' : 'sentences'} autoCorrect={!secret && !keyboard} textAlignVertical={area ? 'top' : 'center'} selectionColor={C.burgundy}
        className={`flex-1 px-4 text-[16px] text-ink ${area ? 'min-h-[96px] py-3' : 'min-h-[50px]'}`} />
      {secret && <Pressable accessibilityRole='button' accessibilityLabel={hidden ? 'Show the password' : 'Hide the password'} onPress={() => setHidden(!hidden)} className='h-12 w-12 items-center justify-center'><Ionicons name={hidden ? 'eye-outline' : 'eye-off-outline'} size={21} color={C.muted} /></Pressable>}
    </View>
  )
}

/** Opens a list from below. Long lists can be searched. */
export function Select({ value, onChange, options, label, placeholder = 'Choose…', bad, compact }: { value: string; onChange: (v: string) => void; options: Choice[]; label: string; placeholder?: string; bad?: boolean; compact?: boolean }) {
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const all = options.map(pair)
  const now = all.find(([k]) => k === value)
  const shown = text ? all.filter(([, l]) => l.toLowerCase().includes(text.toLowerCase())) : all
  return (
    <>
      <Pressable accessibilityRole='button' accessibilityLabel={`${label}: ${now?.[1] ?? 'not chosen'}`} onPress={() => { setText(''); setOpen(true) }}
        className={`flex-row items-center border bg-white ${compact ? 'min-h-[42px] rounded-full px-4' : 'min-h-[50px] rounded-2xl px-4'} ${bad ? 'border-bad' : compact && value ? 'border-burgundy' : 'border-line'}`}>
        <Text numberOfLines={1} className={`${compact ? 'text-[14px] font-bold' : 'flex-1 text-[16px]'} ${now && (now[0] || !compact) ? 'text-ink' : 'text-muted'}`}>{now ? now[1] : compact ? label : placeholder}</Text>
        <Ionicons name='chevron-down' size={17} color={C.muted} style={{ marginLeft: 6 }} />
      </Pressable>
      {open && (
        <Sheet title={label} onClose={() => setOpen(false)} scroll={false}>
          {all.length > 9 && <View className='mb-2'><Input label='Search' placeholder='Search' value={text} onChange={setText} /></View>}
          <FlatList data={shown} keyExtractor={([k]) => k} keyboardShouldPersistTaps='handled' style={{ flexShrink: 1 }} ListEmptyComponent={<Small className='py-6 text-center'>Nothing found.</Small>}
            renderItem={({ item: [k, l] }) => (
              <Pressable accessibilityRole='button' accessibilityState={{ selected: k === value }} onPress={() => { tap(); onChange(k); setOpen(false) }} className='min-h-[52px] flex-row items-center border-b border-line px-1 active:bg-blush'>
                <Text className={`flex-1 text-[16px] ${k === value ? 'font-bold text-burgundy' : 'text-ink'}`}>{l}</Text>{k === value && <Ionicons name='checkmark' size={21} color={C.burgundy} />}
              </Pressable>
            )} />
        </Sheet>
      )}
    </>
  )
}

/** Value "2027-01-31", or "18:30" for times. Uses the calendar and clock of the phone. */
export function DateInput({ value, onChange, label, clock, min, max, bad, compact }: { value: string; onChange: (v: string) => void; label: string; clock?: boolean; min?: string; max?: string; bad?: boolean; compact?: boolean }) {
  const [open, setOpen] = useState(false)
  if (Platform.OS === 'web') return <Input label={label} value={value} onChange={onChange} placeholder={clock ? 'HH:MM' : 'YYYY-MM-DD'} bad={bad} />
  return (
    <>
      <Pressable accessibilityRole='button' accessibilityLabel={`${label}: ${value || 'not chosen'}`} onPress={() => setOpen(true)} className={`flex-row items-center border bg-white px-4 ${compact ? 'min-h-[42px] rounded-full' : 'min-h-[50px] rounded-2xl'} ${bad ? 'border-bad' : 'border-line'}`}>
        <Text className={`${compact ? 'text-[14px] font-bold' : 'flex-1 text-[16px]'} ${value ? 'text-ink' : 'text-muted'}`}>{value ? (clock ? value.slice(0, 5) : day(value)) : compact ? label : 'Choose…'}</Text>
        <Ionicons name={clock ? 'time-outline' : 'calendar-outline'} size={18} color={C.muted} style={{ marginLeft: 6 }} />
      </Pressable>
      {open && <DatePicker value={value} clock={clock} min={min} max={max} onDone={(v) => { setOpen(false); if (v) onChange(v) }} />}
    </>
  )
}
export const Check = ({ value, onChange, label, hint }: { value: boolean; onChange: (v: boolean) => void; label: string; hint?: string }) => (
  <Pressable accessibilityRole='switch' accessibilityState={{ checked: value }} accessibilityLabel={label} onPress={() => { tap(); onChange(!value) }} className='min-h-[50px] flex-row items-center justify-between'>
    <View className='flex-1 pr-3'><Text className='text-[15px] font-semibold text-ink'>{label}</Text>{hint ? <Small>{hint}</Small> : null}</View>
    <View pointerEvents='none'><Switch value={value} trackColor={{ true: '#C98A8A', false: '#D9D0C3' }} thumbColor={value ? C.burgundy : '#fff'} /></View>
  </Pressable>
)

/** What a form checks on the phone. The server checks everything again. */
export function schemaOf(fields: Field[]) {
  const shape: Record<string, z.ZodType> = {}
  for (const f of fields) {
    if (f.type === 'check') { shape[f.name] = z.any(); continue }
    shape[f.name] = z.any().superRefine((raw, ctx) => {
      const value = String(raw ?? '').trim()
      const say = (message: string) => ctx.addIssue({ code: 'custom', message })
      if (!value) { if (f.required) say(f.type === 'select' ? 'Please choose' : 'Please fill this in'); return }
      if (f.type === 'number') {
        const n = Number(value)
        if (!Number.isFinite(n)) say('Please enter a number')
        else if (f.whole && !Number.isInteger(n)) say('Please enter a whole number')
        else if (f.min !== undefined && n < Number(f.min)) say(`At least ${f.min}`)
        else if (f.max !== undefined && n > Number(f.max)) say(`At most ${f.max}`)
      }
      if (f.type === 'email' && !z.email().safeParse(value).success) say('Please check the email address')
      if (f.type === 'tel' && value.replace(/\D/g, '').length < 10) say('Please check the phone number')
      if (f.type === 'date' && !/^\d{4}-\d{2}-\d{2}/.test(value)) say('Please choose a day')
    })
  }
  return z.looseObject(shape)
}
const KEYBOARD: Record<string, KeyboardTypeOptions> = { number: 'numbers-and-punctuation', tel: 'phone-pad', email: 'email-address' }
export const startOf = (fields: Field[], value: Row = {}) => ({ ...value, ...Object.fromEntries(fields.map((f) => [f.name, value[f.name] ?? f.start ?? (f.type === 'check' ? false : '')]).map(([k, v]) => [k, typeof v === 'number' ? String(v) : v])) }) as Row

/** A form from a list of fields. `children` may add more to it. */
export function FormSheet({ title, fields, value, save = 'Save', onSave, onClose, children }: { title: string; fields: Field[]; value?: Row; save?: string; onSave: (v: Row) => Promise<unknown>; onClose: () => void; children?: (v: Row, set: (more: Row) => void) => ReactNode }) {
  const [error, setError] = useState('')
  const { control, handleSubmit, formState: { isSubmitting, errors }, watch, setValue } = useForm<Row>({ defaultValues: startOf(fields, value), resolver: zodResolver(schemaOf(fields)) as any })
  const v = watch()
  const send = handleSubmit(async () => {
    setError('')
    // The values of the form and not those of zod, so that nothing extra is lost
    try { await onSave(v); success(); onClose() } catch (e) { setError((e as Error).message); warn() }
  }, () => { warn(); setError('Please check the marked fields.') })
  return (
    <Sheet title={title} onClose={onClose} busy={isSubmitting}
      footer={<View className='gap-2'>{error ? <Text accessibilityRole='alert' className='text-center text-[14px] font-semibold text-[#B3261E]'>{error}</Text> : null}<Button label={save} busy={isSubmitting} onPress={() => { send() }} /></View>}>
      {fields.filter((f) => !f.show || f.show(v)).map((f) => (
        <Controller key={f.name} control={control} name={f.name} render={({ field: { value: raw, onChange, onBlur } }) => {
          const bad = Boolean(errors[f.name])
          const text = raw === null || raw === undefined ? '' : String(raw)
          return (
            <View className='mb-4'>
              {f.type === 'check' ? <Check label={f.label} hint={f.hint} value={Boolean(raw)} onChange={onChange} /> : <>
                <Label required={f.required}>{f.label}</Label>
                {f.type === 'select' ? <Select label={f.label} value={text} onChange={onChange} options={f.options ?? []} bad={bad} />
                  : f.type === 'date' || f.type === 'time' ? <DateInput label={f.label} value={text} onChange={onChange} clock={f.type === 'time'} min={f.min as string} max={f.max as string} bad={bad} />
                    : <Input label={f.label} value={text} onChange={onChange} onBlur={onBlur} keyboard={KEYBOARD[f.type ?? '']} area={f.type === 'area'} secret={f.type === 'password'} placeholder={f.placeholder} bad={bad} />}
                {errors[f.name] ? <Text accessibilityRole='alert' className='mt-1 text-[13px] font-semibold text-[#B3261E]'>{String(errors[f.name]?.message)}</Text> : f.hint ? <Small className='mt-1'>{f.hint}</Small> : null}
              </>}
            </View>
          )
        }} />
      ))}
      {children?.(v, (more) => Object.entries(more).forEach(([k, x]) => setValue(k, x)))}
    </Sheet>
  )
}
