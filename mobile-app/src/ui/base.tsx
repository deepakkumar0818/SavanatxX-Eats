import { useEffect, type ComponentProps, type ReactNode } from 'react'
import { ActivityIndicator, Linking, Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native'
import Ionicons from '@expo/vector-icons/Ionicons'
import Animated, { useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated'
import { router } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { words } from '../lib/format'
import { tap } from '../lib/feel'
import { useNetwork } from '../lib/network'
import type { Loaded as Load } from '../lib/queries'
import { C, shadow } from './theme'

export type Icon = ComponentProps<typeof Ionicons>['name']
/** From this width on, lists stand next to details and grids get more columns. */
export const useWide = () => useWindowDimensions().width >= 760

export function Button({ label, onPress, kind = 'primary', icon, busy, disabled, small, grow }: { label: string; onPress: () => void; kind?: 'primary' | 'plain' | 'danger' | 'good' | 'ghost'; icon?: Icon; busy?: boolean; disabled?: boolean; small?: boolean; grow?: boolean }) {
  const look = { primary: 'bg-burgundy', plain: 'bg-white border border-line', danger: 'bg-[#FDECEA]', good: 'bg-[#2E7D32]', ghost: '' }[kind]
  const ink = { primary: '#fff', plain: C.brown, danger: '#B3261E', good: '#fff', ghost: C.burgundy }[kind]
  return (
    <Pressable accessibilityRole='button' accessibilityLabel={label} accessibilityState={{ disabled: disabled || busy, busy }} disabled={disabled || busy} onPress={() => { tap(); onPress() }}
      className={`flex-row items-center justify-center rounded-2xl active:opacity-70 ${small ? 'min-h-[44px] px-4' : 'min-h-[52px] px-5'} ${look} ${grow ? 'flex-1' : ''} ${disabled ? 'opacity-40' : ''}`}>
      {busy ? <ActivityIndicator color={ink} /> : <>
        {icon && <Ionicons name={icon} size={small ? 17 : 20} color={ink} style={{ marginRight: 8 }} />}
        <Text className={`flex-shrink text-center font-bold ${small ? 'text-[14px]' : 'text-[16px]'}`} style={{ color: ink }}>{label}</Text>
      </>}
    </Pressable>
  )
}

export const IconButton = ({ icon, label, onPress, color = C.brown, count = 0 }: { icon: Icon; label: string; onPress: () => void; color?: string; count?: number }) => (
  <Pressable accessibilityRole='button' accessibilityLabel={count ? `${label}, ${count}` : label} hitSlop={6} onPress={() => { tap(); onPress() }} className='h-11 w-11 items-center justify-center rounded-full active:bg-blush'>
    <Ionicons name={icon} size={23} color={color} />
    {count > 0 && <View className='absolute right-0 top-0 h-5 min-w-[20px] items-center justify-center rounded-full bg-bad px-1'><Text className='text-[11px] font-bold text-white'>{count > 99 ? '99+' : count}</Text></View>}
  </Pressable>
)

export const Card = ({ children, onPress, className = '', label, back = 'bg-white' }: { children: ReactNode; onPress?: () => void; className?: string; label?: string; back?: string }) => (onPress
  ? <Pressable accessibilityRole='button' accessibilityLabel={label} onPress={() => { tap(); onPress() }} style={shadow} className={`rounded-3xl ${back} p-4 active:opacity-80 ${className}`}>{children}</Pressable>
  : <View style={shadow} className={`rounded-3xl ${back} p-4 ${className}`}>{children}</View>)

const TONE: Record<string, string> = {
  New: 'wait', Pending: 'wait', pending: 'wait', unpaid: 'wait', reserved: 'info', Confirmed: 'info', Accepted: 'info', approved: 'info', Preparing: 'busy', Cooking: 'busy', occupied: 'busy', partly_received: 'busy', ordered: 'info', in_progress: 'busy', Seated: 'busy',
  Ready: 'good', 'Ready to Serve': 'good', Served: 'good', Completed: 'good', paid: 'good', available: 'good', received: 'good', done: 'good', resolved: 'good', active: 'good', Connected: 'good',
  Cancelled: 'bad', Refunded: 'bad', rejected: 'bad', cancelled: 'bad', failed: 'bad', 'No Show': 'bad', Blocked: 'bad', new: 'wait', cleaning: 'wait', maintenance: 'off', out_of_stock: 'bad', unavailable: 'bad', draft: 'wait',
}
const PAINT: Record<string, [string, string]> = { good: ['#E6F4E7', '#1F6B25'], wait: ['#FEF3DC', '#8A5300'], busy: ['#F8E9E6', '#8F1D1D'], bad: ['#FDECEA', '#B3261E'], info: ['#E7EEF8', '#234E86'], off: ['#ECE8E2', '#5B524B'] }
export const Badge = ({ value, tone }: { value: string; tone?: string }) => {
  const [back, ink] = PAINT[tone ?? TONE[value] ?? 'off']
  return <View className='self-start rounded-full px-2.5 py-1' style={{ backgroundColor: back }}><Text className='text-[12px] font-bold' style={{ color: ink }}>{words(value)}</Text></View>
}

export const Title = ({ children }: { children: ReactNode }) => <Text accessibilityRole='header' className='mb-2 mt-5 text-[18px] font-extrabold text-brown'>{children}</Text>
export const Small = ({ children, className = '' }: { children: ReactNode; className?: string }) => <Text className={`text-[13px] leading-[18px] text-muted ${className}`}>{children}</Text>

/** A row of choices, for example the states of an order. */
export function Tabs({ tabs, value, onChange }: { tabs: [key: string, label: string, count?: number][]; value: string; onChange: (key: string) => void }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 8, paddingVertical: 4, paddingRight: 8 }} keyboardShouldPersistTaps='handled'>
      {tabs.map(([key, label, count]) => (
        <Pressable key={key} accessibilityRole='button' accessibilityState={{ selected: value === key }} onPress={() => { tap(); onChange(key) }}
          className={`min-h-[42px] flex-row items-center rounded-full border px-4 ${value === key ? 'border-burgundy bg-burgundy' : 'border-line bg-white'}`}>
          <Text className={`text-[14px] font-bold ${value === key ? 'text-white' : 'text-brown'}`}>{label}</Text>
          {count !== undefined && <Text className={`ml-2 text-[13px] font-bold ${value === key ? 'text-white' : 'text-muted'}`}>{count}</Text>}
        </Pressable>
      ))}
    </ScrollView>
  )
}

/** Name and value below each other; empty values are left out. */
export const Facts = ({ rows }: { rows: [label: string, value: ReactNode][] }) => (
  <View>{rows.filter(([, v]) => v !== null && v !== undefined && v !== '' && v !== false && v !== 0).map(([label, value], i) => (
    <View key={label} className={`flex-row items-start justify-between gap-4 py-2.5 ${i ? 'border-t border-line' : ''}`}>
      <Text className='text-[14px] text-muted'>{label}</Text>
      <View className='flex-1 items-end'>{typeof value === 'string' || typeof value === 'number' ? <Text selectable className='text-right text-[15px] font-semibold text-ink'>{value}</Text> : value}</View>
    </View>
  ))}</View>
)
export const Call = ({ phone }: { phone: string }) => <Pressable accessibilityRole='link' accessibilityLabel={`Call ${phone}`} hitSlop={10} onPress={() => Linking.openURL(`tel:${phone}`)}><Text className='text-[15px] font-bold text-burgundy underline'>{phone}</Text></Pressable>

export const Empty = ({ children, icon = 'file-tray-outline' }: { children: ReactNode; icon?: Icon }) => (
  <View className='items-center px-6 py-10'><Ionicons name={icon} size={38} color='#CDBFAE' /><Text className='mt-3 text-center text-[15px] leading-[21px] text-muted'>{children}</Text></View>
)
export const Problem = ({ text, retry }: { text: string; retry?: () => void }) => (
  <View accessibilityRole='alert' className='my-3 items-center rounded-3xl bg-[#FDECEA] p-5'>
    <Text className='mb-3 text-center text-[15px] text-[#8C1D18]'>{text}</Text>{retry && <Button small kind='plain' label='Try again' icon='refresh' onPress={retry} />}
  </View>
)
export function Skeleton({ rows = 4 }: { rows?: number }) {
  const light = useSharedValue(0.4)
  useEffect(() => { light.value = withRepeat(withTiming(1, { duration: 750 }), -1, true) }, [light])
  const style = useAnimatedStyle(() => ({ opacity: light.value }))
  return <Animated.View accessibilityLabel='Loading' style={style}>{Array.from({ length: rows }, (_, i) => <View key={i} className='mb-3 h-20 rounded-3xl bg-[#EDE4D6]' />)}</Animated.View>
}
/** Shows a skeleton, the problem or the content. Old content stays visible when a refresh fails. */
export function Loaded<T>({ from, children, rows }: { from: Load<T>; children: (data: T) => ReactNode; rows?: number }) {
  if (from.data) return <>{from.error ? <Text className='mb-2 text-[13px] font-semibold text-[#8A5300]'>Not up to date: {from.error}</Text> : null}{children(from.data)}</>
  return from.error ? <Problem text={from.error} retry={() => from.refresh()} /> : <Skeleton rows={rows} />
}

export function OfflineBar() {
  const online = useNetwork((s) => s.online)
  return online ? null : <View accessibilityRole='alert' className='flex-row items-center justify-center bg-warn px-4 py-2'><Ionicons name='cloud-offline-outline' size={17} color={C.ink} /><Text className='ml-2 text-[13px] font-bold text-ink'>No internet. Numbers may be old; payments need a connection.</Text></View>
}

/** Header, offline notice and content of every screen. */
export function Screen({ title, back, actions, children }: { title: string; back?: boolean; actions?: ReactNode; children: ReactNode }) {
  const { top } = useSafeAreaInsets()
  return (
    <View className='flex-1 bg-cream' style={{ paddingTop: top }}>
      <View className='min-h-[56px] flex-row items-center border-b border-line bg-cream px-3'>
        {back && <IconButton icon='arrow-back' label='Back' onPress={() => (router.canGoBack() ? router.back() : router.replace('/staff'))} />}
        <Text accessibilityRole='header' numberOfLines={1} className='flex-1 px-2 text-[21px] font-extrabold text-brown'>{title}</Text>
        {actions}
      </View>
      <OfflineBar />
      {children}
    </View>
  )
}
export const Stat = ({ label, value, note, icon, onPress }: { label: string; value: ReactNode; note?: string; icon?: Icon; onPress?: () => void }) => (
  <Card onPress={onPress} label={`${label}: ${value}`} className='min-w-[46%] flex-1'>
    <View className='flex-row items-center'>{icon && <View className='mr-2 h-8 w-8 items-center justify-center rounded-full bg-blush'><Ionicons name={icon} size={16} color={C.burgundy} /></View>}<Text className='flex-1 text-[13px] font-semibold text-muted'>{label}</Text></View>
    <Text adjustsFontSizeToFit numberOfLines={1} className='mt-1.5 text-[22px] font-extrabold text-ink'>{value}</Text>
    {note ? <Small>{note}</Small> : null}
  </Card>
)
export const Stepper = ({ value, onChange, name, size = 40 }: { value: number; onChange: (by: number) => void; name: string; size?: number }) => (
  <View className='flex-row items-center rounded-full border border-line bg-white'>
    {([[-1, 'remove', 'less'], [1, 'add', 'more']] as const).map(([by, icon, word], i) => (
      <View key={word} className='flex-row items-center'>
        {i === 1 && <Text className='min-w-[26px] text-center text-[16px] font-extrabold text-ink'>{value}</Text>}
        <Pressable accessibilityRole='button' accessibilityLabel={`One ${name} ${word}`} hitSlop={4} onPress={() => { tap(); onChange(by) }} style={{ width: size, height: size }} className='items-center justify-center rounded-full active:bg-blush'><Ionicons name={icon} size={20} color={C.burgundy} /></Pressable>
      </View>
    ))}
  </View>
)
