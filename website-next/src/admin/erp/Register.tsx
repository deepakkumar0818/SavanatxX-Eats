'use client'

import { useState } from 'react'
import { post, useLoad, type Row } from './api'
import { money, when, words } from './format'
import { Dialog, Empty, Facts, FormDialog, List, Loaded, Page, Table, useVersion } from './ui'

const NOTES = [500, 200, 100, 50, 20, 10]
export default function Register() {
  const loaded = useLoad('/register', 15000)
  const [form, setForm] = useState<{ kind: 'open' | 'move' | 'close'; session?: Row } | null>(null)
  const [report, setReport] = useState<Row | null>(null)
  const { version, changed } = useVersion()
  const save = async (path: string, body: Row) => { await post(path, body); await loaded.refresh(); changed() }
  return (
    <Page title='Cash register' actions={loaded.data?.free.length > 0 && <button type='button' className='btn btn-primary' onClick={() => setForm({ kind: 'open' })}>Open a register</button>}>
      <Loaded from={loaded}>
        {({ sessions, free }) => (
          <>
            {sessions.length === 0 && <section className='erp-card'><Empty>No register is open. {free.length ? 'Open one before you take cash, so the cash can be checked in the evening.' : ''}</Empty></section>}
            {sessions.map((s: Row) => (
              <section key={s.id} className='erp-card'>
                <h2>{s.register}: {s.cashierName}</h2>
                <Facts rows={[['Open since', when(s.openedAt)], ['Cash at the start', money(s.totals.opening)], ['Cash sales with tips', money(s.totals.sales)], ['Party payments', s.totals.parties > 0 && money(s.totals.parties)], ['Refunds', s.totals.refunds > 0 && money(-s.totals.refunds)],
                  ['Put in', s.totals.deposits > 0 && money(s.totals.deposits)], ['Taken out', s.totals.withdrawals > 0 && money(-s.totals.withdrawals)], ['Expenses', s.totals.expenses > 0 && money(-s.totals.expenses)], ['Should be in the drawer', <b key='e'>{money(s.totals.expected)}</b>]]} />
                <div className='erp-row' style={{ margin: '14px 0' }}>
                  <button type='button' className='btn btn-secondary' onClick={() => setForm({ kind: 'move', session: s })}>Put in or take out cash</button>
                  <button type='button' className='btn btn-primary' onClick={() => setForm({ kind: 'close', session: s })}>Count and close</button>
                </div>
                {s.movements.length > 0 && <Table rows={s.movements} columns={[{ label: 'What', show: (m) => <>{words(m.type)}<small>{m.reason}</small></> }, { label: 'When', show: (m) => when(m.createdAt) }, { label: 'By', show: (m) => m.by ?? '–' }, { label: 'Amount', right: true, show: (m) => money(m.type === 'deposit' ? m.amount : -m.amount) }]} />}
              </section>
            ))}
          </>
        )}
      </Loaded>
      <h2>Closed registers</h2>
      <List path='/register/history' search={false} version={version} empty='Closed registers will be listed here.' onOpen={setReport}
        columns={[{ label: 'Closed', show: (r) => when(r.closedAt) }, { label: 'Register', show: (r) => <span>{r.register}<small>{r.cashierName}</small></span> }, { label: 'Expected', right: true, show: (r) => money(r.expectedCash) }, { label: 'Counted', right: true, show: (r) => money(r.countedCash) }, { label: 'Difference', right: true, show: (r) => <b style={{ color: r.difference ? '#b42318' : undefined }}>{money(r.difference)}</b> }]} />
      {form?.kind === 'open' && <FormDialog title='Open a register' save='Open' onClose={() => setForm(null)} onSave={(v) => save('/register/open', v)}
        fields={[{ name: 'registerId', label: 'Register', type: 'select', required: true, options: loaded.data.free.map((r: Row) => [r.id, r.name]), start: loaded.data.free[0]?.id }, { name: 'openingCash', label: 'Cash in the drawer now', type: 'number', min: 0, step: '0.01', required: true }]} />}
      {form?.kind === 'move' && <FormDialog title='Put in or take out cash' onClose={() => setForm(null)} onSave={(v) => save('/register/move', { ...v, sessionId: form.session!.id })}
        fields={[{ name: 'type', label: 'What', type: 'select', required: true, options: [['deposit', 'Put in'], ['withdrawal', 'Take out']] }, { name: 'amount', label: 'Amount', type: 'number', min: 0.01, step: '0.01', required: true }, { name: 'reason', label: 'Why', required: true, wide: true }]} />}
      {form?.kind === 'close' && (
        <FormDialog title='Count and close' save='Close the register' onClose={() => setForm(null)} onSave={(v) => save('/register/close', { sessionId: form.session!.id, countedCash: v.countedCash, note: v.note })}
          fields={[{ name: 'countedCash', label: 'Cash counted', type: 'number', min: 0, step: '0.01', required: true }, { name: 'note', label: 'Why does it differ?', hint: 'Only needed if it differs.' }]}>
          {(v, set) => {
            const differs = v.countedCash === '' || v.countedCash === undefined ? 0 : Math.round((Number(v.countedCash) - form.session!.totals.expected) * 100) / 100
            return (
              <><p>Should be in the drawer: <b>{money(form.session!.totals.expected)}</b>{differs !== 0 && <>. Difference: <b>{money(differs)}</b></>}</p>
                <details><summary>Count with notes</summary><div className='erp-fields' style={{ marginTop: 10 }}>
                  {[...NOTES, 1].map((n) => <label key={n} className='erp-field'>{n === 1 ? 'Coins (total ₹)' : `₹${n} notes`}<input type='number' min='0' step='1' value={v[`n${n}`] ?? ''} onChange={(e) => { const next: Row = { ...v, [`n${n}`]: e.target.value }; next.countedCash = [...NOTES, 1].reduce((s, x) => s + x * (Number(next[`n${x}`]) || 0), 0); set(next) }} /></label>)}
                </div></details></>
            )
          }}
        </FormDialog>
      )}
      {report && (
        <Dialog title={`${report.register}, ${when(report.closedAt)}`} onClose={() => setReport(null)}>
          <Facts rows={[['Cashier', report.cashierName], ['Opened', when(report.openedAt)], ['Closed', when(report.closedAt)], ['Cash at the start', money(report.openingCash)], ['Cash sales with tips', money(report.summary.sales)], ['Party payments', money(report.summary.parties)], ['Refunds', money(report.summary.refunds)], ['Put in', money(report.summary.deposits)], ['Taken out', money(report.summary.withdrawals)], ['Expenses', money(report.summary.expenses)],
            ['Expected', money(report.expectedCash)], ['Counted', money(report.countedCash)], ['Difference', money(report.difference)], ...((report.summary.otherMethods ?? []) as Row[]).map((m): [string, string] => [`Also taken: ${words(m.method)}`, money(m.amount)]), ['Note', report.note]]} />
        </Dialog>
      )}
    </Page>
  )
}
