'use client'

import { createContext, useCallback, useContext, useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { toast } from 'react-toastify'
import './erp.css'
import { get, query, useLoad, type Row } from './api'
import { words } from './format'
import type { Permission } from '../../server/erp/permissions'

// ---------------------------------------------------------------- who is signed in

export type Me = {
  me: { id: string; name: string; role: string; branchId: string; allBranches: boolean; permissions: '*' | string[] }
  branches: { id: string; name: string; code: string }[]
  working: { checkIn: string; checkOut: string | null } | null
}
const MeContext = createContext<{ data: Me; refresh: () => void } | null>(null)
export const MeProvider = MeContext.Provider
export function useMe() {
  const value = useContext(MeContext)!
  const { permissions } = value.data.me
  return { ...value.data, refresh: value.refresh, can: (...any: Permission[]) => permissions === '*' || any.some((p) => permissions.includes(p)) }
}

// ---------------------------------------------------------------- small parts

export const Page = ({ title, actions, children }: { title: string; actions?: ReactNode; children: ReactNode }) => (
  <div className='erp'>
    <header className='erp-head'><h1>{title}</h1>{actions && <div className='erp-actions'>{actions}</div>}</header>
    {children}
  </div>
)
const TONE: Record<string, string> = {
  Completed: 'good', approved: 'good', paid: 'good', done: 'good', active: 'good', available: 'good', resolved: 'good', received: 'good', Confirmed: 'good', sent: 'good', delivered: 'good', read: 'good', present: 'good',
  Cancelled: 'bad', rejected: 'bad', failed: 'bad', Refunded: 'bad', 'No Show': 'bad', left: 'bad', cancelled: 'bad', absent: 'bad',
  Pending: 'wait', pending: 'wait', draft: 'wait', new: 'wait', Enquiry: 'wait', cleaning: 'wait', in_progress: 'wait', partly_received: 'wait', queued: 'wait', skipped: 'wait', reserved: 'wait',
}
export const Badge = ({ value, tone }: { value: string; tone?: string }) => <span className={`tag ${tone ?? TONE[value] ?? ''}`}>{words(value)}</span>
export const Empty = ({ children }: { children: ReactNode }) => <p className='erp-empty'>{children}</p>
export const Problem = ({ text, retry }: { text: string; retry?: () => void }) => (
  <p className='erp-problem' role='alert'>{text}{retry && <button type='button' className='btn btn-secondary' onClick={retry}>Try again</button>}</p>
)
export const Skeleton = () => <div className='erp-loading' role='status'><i /><i /><i /><span className='sr'>Loading…</span></div>
/** Shows loading, problem or the content of one useLoad. */
export function Loaded<T>({ from, children }: { from: { data: T | null; error: string; refresh: () => void }; children: (data: T) => ReactNode }) {
  if (!from.data) return from.error ? <Problem text={from.error} retry={from.refresh} /> : <Skeleton />
  return <>{from.error && <Problem text={`Not up to date. ${from.error}`} />}{children(from.data)}</>
}
export const Tabs = ({ tabs, value, onChange }: { tabs: [string, string][]; value: string; onChange: (v: string) => void }) => (
  <nav className='erp-tabs' aria-label='Sections'>{tabs.map(([key, label]) => <button type='button' key={key} aria-pressed={value === key} onClick={() => onChange(key)}>{label}</button>)}</nav>
)
/** The open tab stays in the address, so links and the back button work. */
export function useTab(first: string) {
  const [tab, setTab] = useState(first)
  useEffect(() => { const t = new URLSearchParams(window.location.search).get('tab'); if (t) setTab(t) }, [])
  return [tab, (t: string) => { setTab(t); window.history.replaceState(null, '', `?tab=${t}`) }] as const
}
export const Facts = ({ rows }: { rows: [string, ReactNode][] }) => (
  <dl className='erp-facts'>{rows.filter(([, v]) => v !== null && v !== undefined && v !== '' && v !== false).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
)
export const Stat = ({ label, value, note }: { label: string; value: ReactNode; note?: ReactNode }) => <div className='erp-stat'><span>{label}</span><b>{value}</b>{note && <small>{note}</small>}</div>

/** Numbers that are filters at the same time: tap "Pending 3" to see those three. */
export const Counters = ({ items, value, onChange }: { items: [key: string, label: string, count: number | undefined, tone?: string][]; value: string; onChange: (key: string) => void }) => (
  <div className='counters' role='group' aria-label='Filter'>{items.map(([key, label, count, tone]) => (
    <button type='button' key={key} className={tone} aria-pressed={value === key} onClick={() => onChange(key)}><b>{count ?? '–'}</b><span>{label}</span></button>
  ))}</div>
)

/** Runs one action at a time and shows what went wrong. Answers whether it worked. */
export function useAct() {
  const [busy, setBusy] = useState(false)
  const running = useRef(false)
  const act = useCallback(async (work: () => Promise<unknown>, done = '') => {
    if (running.current) return false
    running.current = true
    setBusy(true)
    try {
      await work()
      if (done) toast.success(done)
      return true
    } catch (error: any) {
      toast.error(error.message)
      return false
    } finally { running.current = false; setBusy(false) }
  }, [])
  return { busy, act }
}

// ---------------------------------------------------------------- dialogs

export function Dialog({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const box = useRef<HTMLDivElement>(null)
  const id = useId()
  const close = useRef(onClose)
  useEffect(() => { close.current = onClose })
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null
    const inside = () => [...box.current!.querySelectorAll<HTMLElement>('a[href], button, input, select, textarea')].filter((e) => !(e as HTMLButtonElement).disabled && e.offsetParent)
    // On a touch screen the keyboard would jump up and cover half of the dialog
    const field = window.matchMedia('(pointer: coarse)').matches ? null : box.current!.querySelector<HTMLElement>('input:not([type=checkbox]), select, textarea')
    ;(field ?? box.current!).focus()
    const key = (e: KeyboardEvent) => {
      // Only the dialog on top listens
      const open = document.querySelectorAll('.erp-dialog')
      if (open[open.length - 1] !== box.current) return
      if (e.key === 'Escape') { e.stopPropagation(); close.current() }
      if (e.key !== 'Tab') return
      const all = inside()
      const last = all[all.length - 1]
      if (e.shiftKey && (document.activeElement === all[0] || document.activeElement === box.current)) { e.preventDefault(); last?.focus() }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); all[0]?.focus() }
    }
    document.addEventListener('keydown', key)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', key)
      if (document.querySelectorAll('.erp-dialog').length <= 1) document.body.style.overflow = ''
      before?.focus?.()
    }
  }, [])
  return (
    <div className='erp-shade' onMouseDown={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div ref={box} className={`erp-dialog ${wide ? 'wide' : ''}`} role='dialog' aria-modal='true' aria-labelledby={id} tabIndex={-1}>
        <header><h2 id={id}>{title}</h2><button type='button' className='erp-close' aria-label='Close' onClick={onClose}>✕</button></header>
        {children}
      </div>
    </div>
  )
}

type Question = { title: string; text?: ReactNode; yes?: string; danger?: boolean; reason?: string; answer: (value: string | null) => void }
let show: (q: Question) => void = () => {}
/** Asks before something important. Answers null when the person changes their mind, otherwise the reason or 'yes'. */
export const ask = (q: Omit<Question, 'answer'>) => new Promise<string | null>((answer) => show({ ...q, answer }))
export function AskHost() {
  const [q, setQ] = useState<Question | null>(null)
  useEffect(() => { show = setQ; return () => { show = () => {} } }, [])
  if (!q) return null
  const end = (value: string | null) => { setQ(null); q.answer(value) }
  return (
    <Dialog title={q.title} onClose={() => end(null)}>
      <form onSubmit={(e) => { e.preventDefault(); end(q.reason ? String(new FormData(e.currentTarget).get('reason')).trim() || null : 'yes') }}>
        {q.text && <p>{q.text}</p>}
        {q.reason && <label className='erp-field'>{q.reason}<input name='reason' required maxLength={300} autoComplete='off' /></label>}
        <footer><button type='button' className='btn btn-secondary' onClick={() => end(null)}>Go back</button><button className={`btn ${q.danger ? 'btn-danger' : 'btn-primary'}`}>{q.yes ?? 'Yes'}</button></footer>
      </form>
    </Dialog>
  )
}

// ---------------------------------------------------------------- forms

export type Field = {
  name: string; label: string; type?: 'text' | 'number' | 'date' | 'time' | 'tel' | 'email' | 'password' | 'area' | 'select' | 'check'
  options?: (string | [string, string])[]; required?: boolean; hint?: string; wide?: boolean; step?: string; min?: number | string; max?: number | string; start?: any; show?: (v: Row) => boolean; placeholder?: string
}
export function Fields({ fields, value, onChange }: { fields: Field[]; value: Row; onChange: (v: Row) => void }) {
  return (
    <div className='erp-fields'>
      {fields.filter((f) => !f.show || f.show(value)).map((f) => {
        const common = { name: f.name, required: f.required, value: value[f.name] ?? '', onChange: (e: any) => onChange({ ...value, [f.name]: e.target.value }) }
        if (f.type === 'check') {
          return <label key={f.name} className='erp-field check'><input type='checkbox' checked={Boolean(value[f.name])} onChange={(e) => onChange({ ...value, [f.name]: e.target.checked })} /><span>{f.label}{f.hint && <small>{f.hint}</small>}</span></label>
        }
        return (
          <label key={f.name} className={`erp-field ${f.wide || f.type === 'area' ? 'wide' : ''}`}>
            <span>{f.label}{f.required && <em aria-hidden='true'> *</em>}</span>
            {f.type === 'select' ? (
              <select {...common}>{!f.options!.some((o) => (Array.isArray(o) ? o[0] : o) === '') && <option value='' disabled={f.required}>Choose…</option>}
                {f.options!.map((o) => (Array.isArray(o) ? <option key={o[0]} value={o[0]}>{o[1]}</option> : <option key={o} value={o}>{words(o)}</option>))}</select>
            ) : f.type === 'area' ? <textarea {...common} rows={3} maxLength={3000} />
              : <input {...common} type={f.type ?? 'text'} step={f.type === 'number' ? f.step ?? 'any' : undefined} min={f.min} max={f.max} placeholder={f.placeholder} autoComplete={f.type === 'password' ? 'new-password' : 'off'} />}
            {f.hint && <small>{f.hint}</small>}
          </label>
        )
      })}
    </div>
  )
}
/** A dialog with a form. onSave throws with a message when it does not work. */
export function FormDialog({ title, fields, value, onSave, onClose, save = 'Save', wide, children }: {
  title: string; fields: Field[]; value?: Row; onSave: (v: Row) => Promise<unknown>; onClose: () => void; save?: string; wide?: boolean; children?: (v: Row, set: (v: Row) => void) => ReactNode
}) {
  const [v, setV] = useState<Row>(() => Object.fromEntries([...Object.entries(value ?? {}), ...fields.filter((f) => (value?.[f.name] ?? null) === null).map((f) => [f.name, f.start ?? (f.type === 'check' ? false : '')])]))
  const [error, setError] = useState('')
  const { busy, act } = useAct()
  const submit = (e: FormEvent) => {
    e.preventDefault()
    setError('')
    act(async () => { try { await onSave(v) } catch (x: any) { setError(x.message); return } onClose() })
  }
  return (
    <Dialog title={title} onClose={onClose} wide={wide}>
      <form onSubmit={submit}>
        <Fields fields={fields} value={v} onChange={setV} />
        {children?.(v, setV)}
        {error && <p className='erp-problem' role='alert'>{error}</p>}
        <footer><button type='button' className='btn btn-secondary' onClick={onClose}>Cancel</button><button className='btn btn-primary' disabled={busy}>{busy ? 'Saving…' : save}</button></footer>
      </form>
    </Dialog>
  )
}

// ---------------------------------------------------------------- lists

export type Column = { label: string; show: (row: any) => ReactNode; right?: boolean }
export function Table({ columns, rows, onOpen, keyOf = (r) => r.id, name }: { columns: Column[]; rows: any[]; onOpen?: (row: any) => void; keyOf?: (r: any, i: number) => string; name?: string }) {
  return (
    <div className='erp-scroll'>
      <table className={`erp-table ${onOpen ? 'opens' : ''}`} aria-label={name}>
        <thead><tr>{columns.map((c) => <th key={c.label} className={c.right ? 'right' : ''}>{c.label}</th>)}</tr></thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={keyOf(row, i) ?? i} onClick={onOpen && ((e) => { if (!(e.target as HTMLElement).closest('button, a, input, select')) onOpen(row) })}>
              {columns.map((c, n) => (
                <td key={c.label} data-label={c.label} className={c.right ? 'right' : ''}>
                  {n === 0 && onOpen ? <button type='button' className='erp-link' onClick={() => onOpen(row)}>{c.show(row)}</button> : c.show(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
/** A searchable list, one page at a time, straight from the server. Change `version` to load it again. */
export function List({ path, params = {}, columns, onOpen, empty, search = 'Search', filters, version = 0, everyMs = 0, start = '' }: {
  path: string; params?: Row; columns: Column[]; onOpen?: (row: any) => void; empty: string; search?: string | false; filters?: ReactNode; version?: number; everyMs?: number; start?: string
}) {
  const [text, setText] = useState(start)
  const [q, setQ] = useState(start)
  const [page, setPage] = useState(1)
  const filter = JSON.stringify(params)
  useEffect(() => { const t = setTimeout(() => setQ(text.trim()), 300); return () => clearTimeout(t) }, [text])
  useEffect(() => setPage(1), [q, filter, path])
  const loaded = useLoad(path + query({ ...params, q, page }), everyMs)
  const { refresh } = loaded
  const first = useRef(version)
  useEffect(() => { if (first.current !== version) { first.current = version; refresh() } }, [version, refresh])
  return (
    <section className='erp-card'>
      {(search || filters) && (
        <div className='erp-filters'>
          {search && <input type='search' aria-label={search} placeholder={search} value={text} maxLength={80} onChange={(e) => setText(e.target.value)} />}
          {filters}
        </div>
      )}
      <Loaded from={loaded}>
        {({ rows, total, pages }) => (rows.length === 0 ? <Empty>{q ? `Nothing found for “${q}”.` : empty}</Empty> : (
          <>
            <Table columns={columns} rows={rows} onOpen={onOpen} />
            <div className='erp-pages'>
              <span>{total} in total</span>
              {pages > 1 && <><button type='button' className='btn btn-secondary' disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button><span>Page {page} of {pages}</span>
                <button type='button' className='btn btn-secondary' disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</button></>}
            </div>
          </>
        ))}
      </Loaded>
    </section>
  )
}
export const Pick = ({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: (string | [string, string])[] }) => (
  <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}><option value=''>{label}: all</option>{options.map((o) => (Array.isArray(o) ? <option key={o[0]} value={o[0]}>{o[1]}</option> : <option key={o} value={o}>{words(o)}</option>))}</select>
)
export const DateRange = ({ from, to, onChange }: { from: string; to: string; onChange: (from: string, to: string) => void }) => (
  <span className='erp-range'><label>From <input type='date' value={from} max={to || undefined} onChange={(e) => onChange(e.target.value, to)} /></label><label>To <input type='date' value={to} min={from || undefined} onChange={(e) => onChange(from, e.target.value)} /></label></span>
)
/** Everything of a short list (suppliers, ingredients, stations ...) for a drop-down. */
export function useAll(path: string) {
  const { data, refresh } = useLoad(path ? `${path}?all=1` : '')
  return { rows: (data?.rows ?? []) as Row[], refresh }
}
/** Number of new changes; pass `version` to a List and call `changed` after saving. */
export function useVersion() {
  const [version, setVersion] = useState(0)
  return { version, changed: useCallback(() => setVersion((n) => n + 1), []) }
}
export { get }

// ---------------------------------------------------------------- charts

/** Columns for one measure over time or by hour. Values show on hover, on keyboard focus and in the table below. */
export function Columns({ rows, value, title, show }: { rows: { label: string; [k: string]: any }[]; value: string; title: string; show: (n: number) => string }) {
  const [at, setAt] = useState<number | null>(null)
  if (!rows.length) return <Empty>No sales in this period.</Empty>
  const top = Math.max(...rows.map((r) => r[value]), 1)
  const step = 10 ** Math.floor(Math.log10(top))
  const max = Math.ceil(top / step * 2) / 2 * step
  const every = Math.ceil(rows.length / 8)
  const name = (l: string) => (/^\d{4}-\d{2}-\d{2}$/.test(l) ? new Date(l).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : l)
  return (
    <figure className='erp-chart'>
      <div className='plot' role='img' aria-label={`${title}. The numbers are in the table below.`} onMouseLeave={() => setAt(null)}>
        {[1, 0.5].map((n) => <div className='grid' key={n} style={{ bottom: `${n * 100}%` }}><span>{show(max * n)}</span></div>)}
        <div className='bars'>
          {rows.map((r, i) => (
            <div key={r.label} className={`slot ${at === i ? 'on' : ''}`} onMouseEnter={() => setAt(i)} onClick={() => setAt(i)}>
              <i style={{ height: `${Math.max(r[value], 0) / max * 100}%` }} />
              {i % every === 0 && <span>{name(r.label)}</span>}
              {at === i && <div className={`tip ${i > rows.length / 2 ? 'left' : ''}`}><b>{show(r[value])}</b>{name(r.label)}{r.orders !== undefined && ` · ${r.orders} orders`}</div>}
            </div>
          ))}
        </div>
      </div>
      <details><summary>Show as table</summary><Table keyOf={(r) => r.label} rows={rows} columns={[{ label: 'When', show: (r) => name(r.label) }, { label: title, show: (r) => show(r[value]), right: true }]} /></details>
    </figure>
  )
}
/** Compares a few named amounts. The number stands next to every bar. */
export function Bars({ rows, value, show, empty = 'Nothing in this period.' }: { rows: { label: string; [k: string]: any }[]; value: string; show: (n: number) => string; empty?: string }) {
  if (!rows.length) return <Empty>{empty}</Empty>
  const max = Math.max(...rows.map((r) => r[value]), 1)
  return <ul className='erp-bars'>{rows.map((r) => <li key={r.label}><span>{r.label}</span><b>{show(r[value])}</b><i><i style={{ width: `${Math.max(r[value] / max, 0) * 100}%` }} /></i></li>)}</ul>
}
