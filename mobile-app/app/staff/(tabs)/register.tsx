import { useState } from 'react'
import { Text, View } from 'react-native'
import { Module } from '@/features/guard'
import { post, type Row } from '@/lib/api'
import { money, round2, when, words } from '@/lib/format'
import { changed, useLoad } from '@/lib/queries'
import { Button, Card, Empty, Facts, Loaded, Small, Title } from '@/ui/base'
import { FormSheet, Input } from '@/ui/form'
import { List } from '@/ui/list'
import { Sheet } from '@/ui/sheet'

const NOTES = [500, 200, 100, 50, 20, 10, 1]
export default function Register() {
  const loaded = useLoad('/register', 15000)
  const [form, setForm] = useState<{ kind: 'open' | 'move' | 'close'; session?: Row } | null>(null)
  const [report, setReport] = useState<Row | null>(null)
  const save = async (path: string, body: Row) => { await post(path, body); await changed() }
  const free = (loaded.data?.free ?? []) as Row[]
  const s = form?.session
  return (
    <Module name='register'>
      <List path='/register/history' empty='Closed registers will be listed here.' onOpen={setReport}
        top={<View><Loaded from={loaded} rows={2}>{(d: Row) => <>
          {!d.sessions.length && <Card><Empty icon='cash-outline'>No register is open. {free.length ? 'Open one before you take cash, so the cash can be checked in the evening.' : ''}</Empty></Card>}
          {d.sessions.map((x: Row) => <Card key={x.id} className='mb-3'><Text className='text-[17px] font-extrabold text-brown'>{x.register}: {x.cashierName}</Text>
            <Facts rows={[['Open since', when(x.openedAt)], ['Cash at the start', money(x.totals.opening)], ['Cash sales with tips', money(x.totals.sales)], ['Party payments', x.totals.parties > 0 && money(x.totals.parties)], ['Refunds', x.totals.refunds > 0 && money(-x.totals.refunds)], ['Put in', x.totals.deposits > 0 && money(x.totals.deposits)], ['Taken out', x.totals.withdrawals > 0 && money(-x.totals.withdrawals)], ['Expenses', x.totals.expenses > 0 && money(-x.totals.expenses)], ['Should be in the drawer', <Text key='e' className='text-[18px] font-extrabold text-burgundy'>{money(x.totals.expected)}</Text>]]} />
            {x.movements.map((m: Row) => <Small key={m.id}>{words(m.type)} {money(m.amount)}: {m.reason} ({when(m.createdAt)})</Small>)}
            <View className='mt-3 flex-row gap-2'><Button grow small kind='plain' label='Put in / take out' onPress={() => setForm({ kind: 'move', session: x })} /><Button grow small label='Count and close' onPress={() => setForm({ kind: 'close', session: x })} /></View></Card>)}
          {free.length > 0 && <View className='mt-3'><Button icon='add' label='Open a register' onPress={() => setForm({ kind: 'open' })} /></View>}
        </>}</Loaded><Title>Closed registers</Title></View>}
        line={(r) => ({ title: `${r.register}, ${r.cashierName}`, sub: when(r.closedAt), right: money(r.countedCash), rightSub: r.difference ? `difference ${money(r.difference)}` : 'matches' })} />
      {form?.kind === 'open' && <FormSheet title='Open a register' save='Open' onClose={() => setForm(null)} onSave={(v) => save('/register/open', v)} fields={[{ name: 'registerId', label: 'Register', type: 'select', required: true, options: free.map((r) => [r.id, r.name]), start: free[0]?.id }, { name: 'openingCash', label: 'Cash in the drawer now', type: 'number', min: 0, required: true }]} />}
      {form?.kind === 'move' && <FormSheet title='Put in or take out cash' onClose={() => setForm(null)} onSave={(v) => save('/register/move', { ...v, sessionId: s!.id })} fields={[{ name: 'type', label: 'What', type: 'select', required: true, options: [['deposit', 'Put in'], ['withdrawal', 'Take out']] }, { name: 'amount', label: 'Amount', type: 'number', min: 0.01, required: true }, { name: 'reason', label: 'Why', required: true }]} />}
      {form?.kind === 'close' && <FormSheet title='Count and close' save='Close the register' value={{ notes: {} }} onClose={() => setForm(null)} onSave={(v) => save('/register/close', { sessionId: s!.id, countedCash: v.countedCash, note: v.note })} fields={[{ name: 'countedCash', label: 'Cash counted', type: 'number', min: 0, required: true }, { name: 'note', label: 'Why does it differ?', hint: 'Only needed if it differs.' }]}>
        {(v, set) => { const differs = v.countedCash === '' ? 0 : round2(Number(v.countedCash) - s!.totals.expected); return <>
          <Text className='mb-3 text-[15px] text-ink'>Should be in the drawer: <Text className='font-extrabold'>{money(s!.totals.expected)}</Text>{differs ? <Text>. Difference: <Text className='font-extrabold text-[#B3261E]'>{money(differs)}</Text></Text> : null}</Text>
          <Title>Count with notes</Title><View className='flex-row flex-wrap gap-2'>{NOTES.map((n) => <View key={n} className='w-[30%]'><Small className='mb-1'>{n === 1 ? 'Coins (₹)' : `₹${n} notes`}</Small><Input label={n === 1 ? 'Coins' : `${n} rupee notes`} keyboard='number-pad' value={v.notes[n] ?? ''} onChange={(x) => { const notes = { ...v.notes, [n]: x }; set({ notes, countedCash: String(NOTES.reduce((sum, y) => sum + y * (Number(notes[y]) || 0), 0)) }) }} /></View>)}</View></> }}
      </FormSheet>}
      {report && <Sheet title={`${report.register}, ${when(report.closedAt)}`} onClose={() => setReport(null)}><Facts rows={[['Cashier', report.cashierName], ['Opened', when(report.openedAt)], ['Closed', when(report.closedAt)], ['Cash at the start', money(report.openingCash)], ['Cash sales with tips', money(report.summary.sales)], ['Party payments', money(report.summary.parties)], ['Refunds', money(report.summary.refunds)], ['Put in', money(report.summary.deposits)], ['Taken out', money(report.summary.withdrawals)], ['Expenses', money(report.summary.expenses)], ['Expected', money(report.expectedCash)], ['Counted', money(report.countedCash)], ['Difference', money(report.difference)], ...((report.summary.otherMethods ?? []) as Row[]).map((m): [string, string] => [`Also taken: ${words(m.method)}`, money(m.amount)]), ['Note', report.note]]} /></Sheet>}
    </Module>
  )
}
