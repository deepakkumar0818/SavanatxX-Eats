import { useState } from 'react'
import { Text, View } from 'react-native'
import type { Row } from '@/lib/api'
import { success, warn } from '@/lib/feel'
import { money, round2 } from '@/lib/format'
import { useNetwork } from '@/lib/network'
import { Button, Card, Small, Tabs } from '@/ui/base'
import { Input, Label } from '@/ui/form'
import { Sheet } from '@/ui/sheet'

const METHODS: [string, string][] = [['cash', 'Cash'], ['upi', 'UPI'], ['card', 'Card'], ['aggregator', 'Swiggy / Zomato pays']]
type Part = { method: string; amount: string; tip: string; reference: string }
const part = (method: string, amount: number): Part => ({ method, amount: String(amount), tip: '', reference: '' })
/** Equal parts to the paisa: the first one takes the rest. */
export const shares = (due: number, n: number) => { const each = Math.floor(due / n * 100 + 1e-6) / 100; return Array.from({ length: n }, (_, i) => (i ? each : round2(due - each * (n - 1)))) }

/** One payment, or several for a split or part payment. Saved only by the server, never kept for later. */
export function PaySheet({ due, onPay, onClose }: { due: number; onPay: (payments: Row[]) => Promise<unknown>; onClose: () => void }) {
  const online = useNetwork((s) => s.online)
  const [rows, setRows] = useState<Part[]>([part('cash', due)])
  const [given, setGiven] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const sum = round2(rows.reduce((s, r) => s + (Number(r.amount) || 0), 0))
  const set = (i: number, more: Partial<Part>) => setRows(rows.map((r, n) => (n === i ? { ...r, ...more } : r)))
  const back = round2(Number(given) - sum - (Number(rows[0].tip) || 0))
  const save = async () => {
    if (busy) return
    setBusy(true); setError('')
    try { await onPay(rows.map((r) => ({ method: r.method, amount: Number(r.amount), tip: Number(r.tip) || 0, reference: r.reference }))); success(); onClose() } catch (e) { warn(); setError((e as Error).message) } finally { setBusy(false) }
  }
  const wrong = rows.some((r) => !(Number(r.amount) > 0) || !(Number(r.tip || 0) >= 0))
  return (
    <Sheet title={`To pay: ${money(due)}`} onClose={onClose} busy={busy} footer={<View className='gap-2'>
      <Text className='text-center text-[14px] text-ink'>{sum < due ? `${money(round2(due - sum))} stays open.` : sum > due ? 'That is more than the bill.' : 'This pays the bill completely.'}</Text>
      {error ? <Text accessibilityRole='alert' className='text-center text-[14px] font-semibold text-[#B3261E]'>{error}</Text> : null}
      {!online && <Text accessibilityRole='alert' className='text-center text-[14px] font-semibold text-[#8A5300]'>Payments can only be saved with internet.</Text>}
      <Button kind='good' icon='checkmark-circle-outline' label={`Payment received: ${money(sum)}`} busy={busy} disabled={wrong || sum > due || !online} onPress={save} /></View>}>
      <Label>Split equally between</Label>
      <View className='mb-4 flex-row gap-2'>{[1, 2, 3, 4, 5].map((n) => <Button key={n} small grow kind={rows.length === n ? 'primary' : 'plain'} label={String(n)} onPress={() => setRows(n === 1 ? [part('cash', due)] : shares(due, n).map((amount) => part('upi', amount)))} />)}</View>
      {rows.map((r, i) => (
        <Card key={i} className='mb-3'>
          <Tabs tabs={METHODS} value={r.method} onChange={(method) => set(i, { method })} />
          <View className='mt-3 flex-row gap-3'><View className='flex-1'><Label>Amount</Label><Input label={`Amount ${i + 1}`} keyboard='decimal-pad' value={r.amount} onChange={(amount) => set(i, { amount })} /></View><View className='w-28'><Label>Tip</Label><Input label={`Tip ${i + 1}`} keyboard='decimal-pad' value={r.tip} onChange={(tip) => set(i, { tip })} /></View></View>
          {r.method !== 'cash' && <View className='mt-3'><Label>Reference</Label><Input label={`Reference ${i + 1}`} placeholder='UPI or card slip number' max={80} value={r.reference} onChange={(reference) => set(i, { reference })} /><Small className='mt-1'>Check on the UPI app or card machine that the money has arrived.</Small></View>}
        </Card>
      ))}
      <View className='mb-4 flex-row flex-wrap gap-2'><Button small kind='plain' icon='add' label='Another payment' onPress={() => setRows([...rows, { ...part('upi', 0), amount: sum < due ? String(round2(due - sum)) : '' }])} />{rows.length > 1 && <Button small kind='plain' label='Remove the last' onPress={() => setRows(rows.slice(0, -1))} />}</View>
      {rows.length === 1 && rows[0].method === 'cash' && <View className='mb-3'><Label>Cash given by the guest</Label><Input label='Cash given by the guest' keyboard='decimal-pad' value={given} onChange={setGiven} />{back > 0 && <Text className='mt-2 text-[18px] font-extrabold text-burgundy'>Give back {money(back)}</Text>}</View>}
    </Sheet>
  )
}
