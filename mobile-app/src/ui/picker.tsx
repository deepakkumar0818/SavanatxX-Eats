import { createElement, useState } from 'react'
import { Modal, Platform, Pressable, Text, View } from 'react-native'
import DateTimePicker from '@react-native-community/datetimepicker'

const two = (n: number) => String(n).padStart(2, '0')
const dateOf = (text?: string) => { if (!text) return undefined; const [y, m, d] = text.slice(0, 10).split('-').map(Number); return new Date(y, m - 1, d) }

/** The calendar or clock of the phone. Values are "2027-01-31" or "18:30". `onDone` gets nothing when it was closed. */
export function DatePicker({ value, clock, min, max, onDone }: { value: string; clock?: boolean; min?: string; max?: string; onDone: (value?: string) => void }) {
  const now = new Date()
  const [picked, setPicked] = useState(clock ? new Date(now.getFullYear(), now.getMonth(), now.getDate(), Number(value.slice(0, 2)) || 0, Number(value.slice(3, 5)) || 0) : dateOf(value) ?? dateOf(min) ?? now)
  const text = (d: Date) => (clock ? `${two(d.getHours())}:${two(d.getMinutes())}` : `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`)
  if (Platform.OS !== 'ios') return <DateTimePicker value={picked} mode={clock ? 'time' : 'date'} minimumDate={dateOf(min)} maximumDate={dateOf(max)} onChange={(event, d) => onDone(event.type === 'set' && d ? text(d) : undefined)} />
  // On iPhones the calendar is part of the page, so it needs its own window with a button
  return (
    <Modal transparent animationType='fade' onRequestClose={() => onDone()}>
      <Pressable accessibilityLabel='Close' onPress={() => onDone()} style={{ flex: 1, justifyContent: 'center', padding: 20, backgroundColor: 'rgba(0,0,0,0.5)' }}>
        <Pressable accessible={false} style={{ padding: 16, borderRadius: 20, backgroundColor: '#fff' }}>
          <DateTimePicker value={picked} mode={clock ? 'time' : 'date'} display={clock ? 'spinner' : 'inline'} accentColor='#861919' themeVariant='light' minimumDate={dateOf(min)} maximumDate={dateOf(max)} onChange={(_, d) => { if (d) setPicked(d) }} />
          <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 24, padding: 8 }}>
            <Text accessibilityRole='button' onPress={() => onDone()} style={{ padding: 10, fontSize: 16, color: '#6a5a56' }}>Cancel</Text>
            <Text accessibilityRole='button' onPress={() => onDone(text(picked))} style={{ padding: 10, fontSize: 16, fontWeight: '700', color: '#861919' }}>Done</Text>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  )
}
/** Only for the browser preview, which has no calendar of a phone. */
export const WebDate = ({ value, label, min, max, clock, onChange, style }: { value: string; label: string; min?: string; max?: string; clock?: boolean; onChange: (v: string) => void; style: object }) =>
  createElement('input', { type: clock ? 'time' : 'date', value, min, max, 'aria-label': label, style: { boxSizing: 'border-box', width: '100%', ...style }, onChange: (e: { target: { value: string } }) => onChange(e.target.value) })
