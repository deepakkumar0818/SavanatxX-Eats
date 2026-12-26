import { useState, type ReactNode } from 'react'
import { ActivityIndicator, FlatList, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, Text, TextInput, useWindowDimensions, View, type KeyboardTypeOptions, type StyleProp, type TextStyle, type ViewStyle } from 'react-native'
import { Image, type ImageStyle } from 'expo-image'
import { router, type Href } from 'expo-router'
import { Controller } from 'react-hook-form'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Svg, { Path } from 'react-native-svg'
import { PATHS } from '@site/components/Icon/paths'
import { optimizedImage } from '@site/utils/image'
import { API_URL } from '../lib/api'
import { tap } from '../lib/feel'
import { DatePicker, WebDate } from '../ui/picker'
import { Toast } from '../ui/toast'

/** The colours of website-next/src/app/globals.css */
export const K = { maroon: '#861919', deep: '#641111', dark: '#2b100e', gold: '#e8b76a', cream: '#fff8f1', ink: '#241817', soft: '#6a5a56', line: '#eee0d3', white: '#fff', veg: '#0f8a65', muted: '#7e808c', border: '#e8e8e8', green: '#2e7d32', sand: '#ecd9c9', error: '#b42331' }
export const G = {
  hero: 'linear-gradient(135deg, #861919 0%, #a3322a 50%, #b0702e 100%)', dark: 'linear-gradient(135deg, #2b100e 0%, #4a1512 100%)', promo: 'linear-gradient(135deg, #8a5a24 0%, #861919 100%)', button: 'linear-gradient(135deg, #861919 0%, #a3322a 100%)',
  checkout: 'linear-gradient(135deg, #861919 0%, #8f2219 100%)', good: 'linear-gradient(135deg, #e8f5e9 0%, #c8e6c9 100%)', wait: 'linear-gradient(135deg, #fff3e0 0%, #ffe0b2 100%)', soft: 'linear-gradient(135deg, #fff8f1 0%, #f3e2cb 100%)',
}
export const gradient = (value: string) => ({ backgroundImage: value, experimental_backgroundImage: value }) as unknown as ViewStyle
export const shadow: ViewStyle = { boxShadow: '0 2px 12px rgba(0, 0, 0, 0.08)' }
export const card: ViewStyle = { borderRadius: 20, backgroundColor: K.white, ...shadow }
const FONT = { 400: 'Outfit_400Regular', 500: 'Outfit_500Medium', 600: 'Outfit_600SemiBold', 700: 'Outfit_700Bold' }

/** Text in the two typefaces of the website. */
export function T({ s = 16, w = 400, c = K.ink, serif, lh, center, style, head, lines, live, onPress, children }: { s?: number; w?: 400 | 500 | 600 | 700; c?: string; serif?: boolean; lh?: number; center?: boolean; style?: StyleProp<TextStyle>; head?: boolean; lines?: number; live?: boolean; onPress?: () => void; children: ReactNode }) {
  return <Text accessibilityRole={head ? 'header' : onPress ? 'link' : undefined} accessibilityLiveRegion={live ? 'polite' : undefined} numberOfLines={lines} onPress={onPress} style={[{ fontFamily: serif ? 'PlayfairDisplay_600SemiBold' : FONT[w], fontSize: s, lineHeight: lh ?? Math.round(s * (serif ? 1.22 : 1.5)), color: c }, center && { textAlign: 'center' }, style]}>{children}</Text>
}

const MORE = {
  trash: 'M3 6h18M8 6V4h8v2M6 6l1 15h10l1-15M10 11v6M14 11v6', tag: 'M20.6 13.4l-7.2 7.2a2 2 0 0 1-2.8 0L2 12V2h10l8.6 8.6a2 2 0 0 1 0 2.8zM7 7h.01', edit: 'M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z', lock: 'M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4',
  bolt: 'M13 2L3 14h9l-1 8 10-12h-9z', grid: 'M3 3h7v7H3zM14 3h7v7h-7zM14 14h7v7h-7zM3 14h7v7H3z', list: 'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01', locate: 'M12 2v4M12 18v4M2 12h4M18 12h4M12 19a7 7 0 1 0 0-14 7 7 0 0 0 0 14z', send: 'M22 2L11 13M22 2l-7 20-4-9-9-4z',
  cart: 'M9 22a1 1 0 1 0 0-2 1 1 0 0 0 0 2zM20 22a1 1 0 1 0 0-2 1 1 0 0 0 0 2zM1 1h4l2.7 13.4a2 2 0 0 0 2 1.6h9.7a2 2 0 0 0 2-1.6L23 6H6', print: 'M6 9V2h12v7M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2M6 14h12v8H6z', card: 'M2 5h20v14H2zM2 10h20', cash: 'M2 6h20v12H2zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  bell: 'M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 0 1-3.4 0', refresh: 'M23 4v6h-6M1 20v-6h6M3.5 9a9 9 0 0 1 14.9-3.4L23 10M1 14l4.6 4.4A9 9 0 0 0 20.5 15', eye: 'M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z', house: 'M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM9 22V12h6v10',
}
const SHAPES: Record<string, string> = { ...MORE, ...PATHS }
export type IconName = keyof typeof MORE | keyof typeof PATHS
export const Icon = ({ name, size = 20, color = K.ink, fill }: { name: IconName; size?: number; color?: string; fill?: boolean }) => (
  <Svg width={size} height={size} viewBox='0 0 24 24' fill={fill ? color : 'none'} stroke={color} strokeWidth={1.7} strokeLinecap='round' strokeLinejoin='round' aria-hidden><Path d={SHAPES[name]} /></Svg>
)

/** A picture of the website ("/images/…"), of Cloudinary, or a file of the app. */
export const Photo = ({ src, alt = '', width = 600, style }: { src: string | number; alt?: string; width?: number; style?: StyleProp<ImageStyle> }) => (
  <Image source={typeof src === 'string' ? { uri: src.startsWith('/') ? API_URL + src : optimizedImage(src, width) } : src} accessibilityLabel={alt || undefined} accessible={Boolean(alt)} contentFit='cover' transition={150} cachePolicy='memory-disk' style={[{ backgroundColor: K.cream }, style]} />
)
export const Logo = ({ height }: { height: number }) => <Image source={require('../../assets/logo.png')} accessibilityLabel='The Coterie House' contentFit='contain' style={{ height, width: height * 1.643 }} />

export const go = (path: string) => { if (path === '/') router.dismissTo('/'); else router.navigate(path as Href) }

type Kind = 'maroon' | 'gold' | 'outline' | 'light'
const KIND: Record<Kind, [back: string, border: string, text: string]> = { maroon: [K.maroon, K.maroon, K.white], gold: [K.gold, K.gold, K.dark], outline: ['transparent', K.maroon, K.maroon], light: ['transparent', 'rgba(255,255,255,.6)', K.white] }
/** The round button of the website. */
export function Btn({ label, to, onPress, kind = 'maroon', icon, fill, busy, disabled, grow, small, square, style }: { label: string; to?: string; onPress?: () => void; kind?: Kind; icon?: IconName; fill?: boolean; busy?: boolean; disabled?: boolean; grow?: boolean; small?: boolean; square?: boolean; style?: StyleProp<ViewStyle> }) {
  const [back, border, text] = KIND[kind]
  const off = disabled || busy
  return (
    <Pressable accessibilityRole={to ? 'link' : 'button'} accessibilityLabel={label} accessibilityState={{ disabled: Boolean(off), busy: Boolean(busy) }} disabled={off} onPress={() => { tap(); if (to) go(to); else onPress?.() }}
      style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, minHeight: small ? 44 : 50, paddingVertical: 10, paddingHorizontal: small ? 16 : 26, borderWidth: 1.5, borderColor: border, borderRadius: square ? 12 : 999, backgroundColor: back, opacity: off ? 0.55 : pressed ? 0.85 : 1 }, grow ? { flex: 1, paddingHorizontal: 10 } : { alignSelf: 'flex-start' }, style]}>
      {busy ? <ActivityIndicator size='small' color={text} /> : icon ? <Icon name={icon} size={18} color={text} fill={fill} /> : null}
      <T s={small ? 15 : 16} w={600} c={text} center style={{ flexShrink: 1 }}>{label}</T>
    </Pressable>
  )
}
export const TextLink = ({ label, to, onPress, arrow = true, color = K.maroon }: { label: string; to?: string; onPress?: () => void; arrow?: boolean; color?: string }) => (
  <Pressable accessibilityRole='link' hitSlop={8} onPress={() => { tap(); if (to) go(to); else onPress?.() }} style={{ flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 8, minHeight: 32 }}><T w={600} c={color}>{label}</T>{arrow && <Icon name='arrow' size={18} color={color} />}</Pressable>
)
/** Something that can be tapped, without the looks of a button. */
export const Tap = ({ label, onPress, on, disabled, style, children, role = 'button' }: { label: string; onPress: () => void; on?: boolean; disabled?: boolean; style?: StyleProp<ViewStyle>; children: ReactNode; role?: 'button' | 'link' | 'radio' | 'checkbox' }) => (
  <Pressable accessibilityRole={role} accessibilityLabel={label} accessibilityState={{ disabled: Boolean(disabled), ...(on !== undefined && (role === 'button' || role === 'link' ? { selected: on } : { checked: on })) }} disabled={disabled} onPress={() => { tap(); onPress() }} style={({ pressed }) => [style, pressed && { opacity: 0.75 }, disabled && { opacity: 0.55 }]}>{children}</Pressable>
)

export function useWide() {
  const { width } = useWindowDimensions()
  return { width, inner: Math.min(width, 1272) - 32, cols: (phone: number, tablet: number, large = tablet) => (width <= 560 ? phone : width <= 1100 ? tablet : large) }
}
/** Equal columns. */
export function Grid({ cols, gap = 18, space, children }: { cols: number; gap?: number; space?: number; children: ReactNode[] }) {
  const { inner } = useWide()
  const width = Math.floor(((space ?? inner) - gap * (cols - 1)) / cols)
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap }}>{children.flat().map((child, i) => (child ? <View key={i} style={{ width }}>{child}</View> : null))}</View>
}
/** One part of a page: 16 px at the sides, at most as wide as on the website. */
export const Section = ({ children, back, top = 52, bottom = 52, style }: { children: ReactNode; back?: string; top?: number; bottom?: number; style?: StyleProp<ViewStyle> }) => (
  <View style={{ backgroundColor: back, paddingTop: top, paddingBottom: bottom }}><View style={[{ width: '100%', maxWidth: 1272, alignSelf: 'center', paddingHorizontal: 16 }, style]}>{children}</View></View>
)
export const SectionTop = ({ title, text, center, light, children }: { title: string; text?: string; center?: boolean; light?: boolean; children?: ReactNode }) => (
  <View style={{ gap: 10, marginBottom: 32, alignItems: center ? 'center' : 'flex-start' }}><T head serif s={30} c={light ? K.white : K.ink} center={center}>{title}</T>{text ? <T s={17} lh={26} c={light ? K.sand : K.soft} center={center}>{text}</T> : null}{children}</View>
)
export const PageTop = ({ title, text, children }: { title: string; text?: string; children?: ReactNode }) => (
  <Section back={K.dark} top={48} bottom={48}><View style={{ alignItems: 'center', gap: 10 }}><T head serif s={32} c={K.white} center>{title}</T>{text ? <T s={17} lh={26} c={K.sand} center>{text}</T> : null}{children && <View style={{ marginTop: 14 }}>{children}</View>}</View></Section>
)
export const EmptyNote = ({ children }: { children: ReactNode }) => <View style={{ alignItems: 'center', gap: 18, paddingVertical: 44, paddingHorizontal: 24, borderWidth: 1, borderStyle: 'dashed', borderColor: K.line, borderRadius: 20, backgroundColor: K.cream }}>{children}</View>
export const Loading = ({ text }: { text?: string }) => <View style={{ minHeight: 320, alignItems: 'center', justifyContent: 'center', gap: 14 }}><ActivityIndicator size='large' color={K.maroon} accessibilityLabel='Loading' />{text ? <T c={K.soft}>{text}</T> : null}</View>
export const Problem = ({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) => <View accessibilityRole='alert' style={[{ paddingVertical: 10, paddingHorizontal: 14, borderRadius: 8, backgroundColor: '#fdecee' }, style]}><T s={14} c={K.error}>{children}</T></View>
export const Veg = ({ veg, size = 18 }: { veg: boolean; size?: number }) => <View accessible accessibilityLabel={veg ? 'Vegetarian' : 'Non-vegetarian'} style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderRadius: 4, borderColor: veg ? K.veg : K.maroon, backgroundColor: K.white }}><View style={{ width: size * 0.44, height: size * 0.44, borderRadius: size, backgroundColor: veg ? K.veg : K.maroon }} /></View>
export const Row = ({ left, right, bold, color = K.ink, s = 15 }: { left: ReactNode; right: ReactNode; bold?: boolean; color?: string; s?: number }) => <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 16, paddingVertical: 5 }}><T s={s} w={bold ? 700 : 400} c={color} style={{ flex: 1 }}>{left}</T><T s={s} w={bold ? 700 : 500} c={color}>{right}</T></View>

/** A window over the page. `sheet` comes from below, as on the table page. */
export function Popup({ title, onClose, children, sheet, plain, width = 440 }: { title: string; onClose: () => void; children: ReactNode; sheet?: boolean; plain?: boolean; width?: number }) {
  const { top, bottom } = useSafeAreaInsets()
  return (
    <Modal visible transparent animationType={sheet ? 'slide' : 'fade'} statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
      <KeyboardAvoidingView behavior='padding' style={{ flex: 1, justifyContent: sheet ? 'flex-end' : 'center', alignItems: 'center', paddingTop: top + 16, paddingBottom: sheet ? 0 : bottom + 16, paddingHorizontal: sheet ? 0 : 16 }}>
        <Pressable accessible={false} onPress={onClose} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,.56)' }} />
        <View accessibilityViewIsModal style={{ width: '100%', maxWidth: sheet ? 640 : width, maxHeight: '100%', overflow: 'hidden', backgroundColor: K.white, borderRadius: 20, ...(sheet && { borderBottomLeftRadius: 0, borderBottomRightRadius: 0 }) }}>
          {!plain && <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingLeft: 20, paddingRight: 10, paddingTop: 12, paddingBottom: 4 }}><T head s={20} w={600} style={{ flex: 1 }}>{title}</T><Tap label='Close' onPress={onClose} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}><Icon name='close' size={20} /></Tap></View>}
          <ScrollView keyboardShouldPersistTaps='handled' style={{ flexShrink: 1 }} contentContainerStyle={plain ? undefined : { padding: 20, paddingTop: 8, paddingBottom: (sheet ? bottom : 0) + 20 }}>{children}</ScrollView>
          {plain && <Tap label='Close' onPress={onClose} style={{ position: 'absolute', top: 12, right: 12, width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: K.white, ...shadow }}><Icon name='close' size={18} /></Tap>}
        </View>
      </KeyboardAvoidingView>
      <Toast />
    </Modal>
  )
}

/* Fields */
const BOX = { minHeight: 50, paddingHorizontal: 16, borderWidth: 1, borderColor: '#dccabb', borderRadius: 12, backgroundColor: K.white } as const
export type Kind2 = 'text' | 'email' | 'tel' | 'number' | 'password' | 'area' | 'date'
const BOARD: Partial<Record<Kind2, KeyboardTypeOptions>> = { email: 'email-address', tel: 'phone-pad', number: 'number-pad' }
const FILL: Partial<Record<Kind2, 'email' | 'tel' | 'current-password'>> = { email: 'email', tel: 'tel', password: 'current-password' }
export type Option = string | [value: string, label: string]
export function Entry({ label, value, onChange, type = 'text', placeholder, max, min, bad, disabled, rows = 4, onBlur, onSubmit, auto, style, focus }: { label: string; value: string; onChange: (v: string) => void; type?: Kind2; placeholder?: string; max?: number | string; min?: string; bad?: boolean; disabled?: boolean; rows?: number; onBlur?: () => void; onSubmit?: () => void; auto?: 'name' | 'given-name' | 'family-name' | 'new-password' | 'street-address' | 'postal-code' | 'country'; style?: StyleProp<TextStyle>; focus?: boolean }) {
  const [open, setOpen] = useState(false)
  const box = { ...BOX, ...(bad && { borderColor: K.error }), ...(disabled && { backgroundColor: '#f6f1ec' }) }
  if (type === 'date') {
    if (Platform.OS === 'web') return <WebDate label={label} value={value} min={min} max={max as string} onChange={onChange} style={{ height: 50, padding: '0 16px', border: `1px solid ${box.borderColor}`, borderRadius: 12, background: box.backgroundColor, color: K.ink, font: '16px Outfit_400Regular' }} />
    const shown = value ? new Date(`${value}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }) : 'Choose a day'
    return <><Tap label={`${label}: ${shown}`} disabled={disabled} onPress={() => setOpen(true)} style={[box, { flexDirection: 'row', alignItems: 'center' }]}><T c={value ? K.ink : '#8d807b'} style={{ flex: 1 }}>{shown}</T><Icon name='calendar' size={18} color={K.soft} /></Tap>{open && <DatePicker value={value} min={min} max={max as string} onDone={(v) => { setOpen(false); if (v) onChange(v) }} />}</>
  }
  return <TextInput accessibilityLabel={label} value={value} onChangeText={onChange} onBlur={onBlur} onSubmitEditing={onSubmit} editable={!disabled} autoFocus={focus} placeholder={placeholder} placeholderTextColor='#8d807b' maxLength={max as number} keyboardType={BOARD[type]} secureTextEntry={type === 'password'} multiline={type === 'area'} returnKeyType={onSubmit ? 'done' : undefined} selectionColor={K.maroon}
    autoComplete={auto ?? FILL[type]} autoCapitalize={['email', 'password'].includes(type) ? 'none' : auto?.includes('name') ? 'words' : 'sentences'} autoCorrect={type === 'text' && !auto} textAlignVertical={type === 'area' ? 'top' : 'center'}
    style={[box, { fontFamily: FONT[400], fontSize: 16, color: disabled ? K.soft : K.ink }, type === 'area' && { minHeight: rows * 24 + 26, paddingTop: 12 }, style]} />
}
export function Choose({ label, value, onChange, options, placeholder = 'Choose…', bad, small }: { label: string; value: string; onChange: (v: string) => void; options: Option[]; placeholder?: string; bad?: boolean; small?: boolean }) {
  const [open, setOpen] = useState(false)
  const all = options.map((o): [string, string] => (typeof o === 'string' ? [o, o] : o))
  const now = all.find(([k]) => k === value)
  return (
    <>
      <Tap label={`${label}: ${now?.[1] ?? placeholder}`} onPress={() => setOpen(true)} style={[BOX, { flexDirection: 'row', alignItems: 'center', gap: 8 }, bad && { borderColor: K.error }, small && { minHeight: 42, borderRadius: 8, borderColor: K.border, paddingHorizontal: 12 }]}><T s={small ? 14 : 16} c={now ? K.ink : '#8d807b'} lines={1} style={small ? undefined : { flex: 1 }}>{now?.[1] ?? placeholder}</T><Icon name='down' size={16} color={K.soft} /></Tap>
      {open && <Popup sheet title={label} onClose={() => setOpen(false)}><FlatList scrollEnabled={false} data={all} keyExtractor={([k]) => k} renderItem={({ item: [k, l] }) => <Tap label={l} on={k === value} onPress={() => { onChange(k); setOpen(false) }} style={{ minHeight: 50, flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, borderBottomColor: K.line }}><T w={k === value ? 600 : 400} c={k === value ? K.maroon : K.ink} style={{ flex: 1 }}>{l}</T>{k === value && <Icon name='check' color={K.maroon} />}</Tap>} /></Popup>}
    </>
  )
}
export const Label = ({ children, light }: { children: ReactNode; light?: boolean }) => <T s={15} w={500} c={light ? K.white : K.ink} style={{ marginBottom: 6 }}>{children}</T>
/* react-hook-form cannot type one field component for forms of different shapes, so `control` is open here. */
type FieldProps = Omit<Parameters<typeof Entry>[0], 'value' | 'onChange' | 'onBlur' | 'bad'> & { control: any; name: string; options?: Option[]; hint?: string; half?: boolean }
/** A field of a form, with what is wrong below it. */
export const Field = ({ control, name, options, hint, half, ...rest }: FieldProps) => (
  <Controller control={control} name={name} render={({ field, fieldState: { error } }) => (
    <View style={half ? { flex: 1, minWidth: 0 } : undefined}>
      <Label>{rest.label}</Label>
      {options ? <Choose label={rest.label} value={field.value ?? ''} onChange={field.onChange} options={options} placeholder={rest.placeholder} bad={Boolean(error)} /> : <Entry {...rest} value={field.value ?? ''} onChange={field.onChange} onBlur={field.onBlur} bad={Boolean(error)} />}
      {error?.message ? <T s={13} c={K.error} style={{ marginTop: 4 }}>{error.message}</T> : hint ? <T s={14} c={K.soft} style={{ marginTop: 4 }}>{hint}</T> : null}
    </View>
  )} />
)
export const Check = ({ value, onChange, label, children }: { value: boolean; onChange: (v: boolean) => void; label: string; children?: ReactNode }) => (
  <Tap role='checkbox' label={label} on={value} onPress={() => onChange(!value)} style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 10 }}><View style={{ width: 22, height: 22, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: value ? K.maroon : '#a89a92', borderRadius: 5, backgroundColor: value ? K.maroon : K.white }}>{value && <Icon name='check' size={16} color={K.white} />}</View><View style={{ flex: 1 }}>{children ?? <T s={15}>{label}</T>}</View></Tap>
)
/** − 2 + */
export const Counter = ({ name, count, onChange, light, disabledAt, limit = 999 }: { name: string; count: number; onChange: (n: number) => void; light?: boolean; disabledAt?: number; limit?: number }) => (
  <View style={{ flexDirection: 'row', alignItems: 'center', borderRadius: 999, backgroundColor: light ? K.white : K.maroon, ...(light && { borderWidth: 1.5, borderColor: K.maroon }) }}>
    <Tap label={`Remove one ${name}`} disabled={count === disabledAt} onPress={() => onChange(count - 1)} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}><T s={20} w={600} c={light ? K.maroon : K.white}>−</T></Tap>
    <T w={700} c={light ? K.ink : K.white} center live style={{ minWidth: 24 }}>{count}</T>
    <Tap label={`Add one ${name}`} disabled={count >= limit} onPress={() => onChange(count + 1)} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}><T s={20} w={600} c={light ? K.maroon : K.white}>+</T></Tap>
  </View>
)
export const Pill = ({ label, on, onPress, children }: { label: string; on: boolean; onPress: () => void; children?: ReactNode }) => <Tap label={label} on={on} onPress={onPress} style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 20, borderWidth: 1, borderColor: on ? K.maroon : K.line, borderRadius: 999, backgroundColor: on ? K.maroon : K.white }}>{children}<T s={15} w={500} c={on ? K.white : K.ink}>{label}</T></Tap>
export const Pills = ({ children }: { children: ReactNode }) => <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps='handled' style={{ flexGrow: 0, marginHorizontal: -16 }} contentContainerStyle={{ gap: 10, paddingHorizontal: 16 }}>{children}</ScrollView>
