'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import './Kitchen.css'
import { post, useLoad, type Row } from '../../erp/api'
import { words } from '../../erp/format'
import { toast } from 'react-toastify'
import { ask, useMe } from '../../erp/ui'

const COLUMNS = [
  { key: 'new', title: 'New', has: ['New', 'Accepted'], next: 'Cooking', action: 'Start cooking' },
  { key: 'cooking', title: 'Cooking', has: ['Cooking'], next: 'Ready', action: 'Ready' },
  { key: 'ready', title: 'Ready to serve', has: ['Ready'], next: 'Served', action: 'Served' },
]
const REASON: Record<string, string> = { bill: 'wants the bill', help: 'needs help' }

/** Every ticket stands in the column of its slowest dish. Dishes can also be moved on one by one. */
export default function Kitchen() {
  const { data, error, refresh } = useLoad('/kitchen', 5000)
  const { can } = useMe()
  const [soundOn, setSoundOn] = useState(false)
  const [station, setStation] = useState('')
  const [tab, setTab] = useState('new') // on phones one column at a time
  const audio = useRef<AudioContext | null>(null)
  const seen = useRef<Set<string> | null>(null)

  const chime = () => {
    const ctx = audio.current
    if (!ctx) return
    ;[0, 0.25, 0.5].forEach((delay, i) => {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.frequency.value = [660, 880, 1100][i]
      gain.gain.setValueAtTime(0.4, ctx.currentTime + delay)
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + delay + 0.4)
      osc.connect(gain).connect(ctx.destination)
      osc.start(ctx.currentTime + delay)
      osc.stop(ctx.currentTime + delay + 0.4)
    })
  }
  // Browsers only allow sound after a tap
  const startSound = () => { audio.current = new AudioContext(); setSoundOn(true); chime() }

  useEffect(() => { setStation(localStorage.getItem('kitchen-station') || ''); return () => { audio.current?.close() } }, [])
  // Keep the kitchen screen awake (works on https and localhost)
  useEffect(() => {
    let lock: any
    const keepAwake = async () => { if (!document.hidden) try { lock = await navigator.wakeLock?.request('screen') } catch { /* not allowed on this device */ } }
    keepAwake()
    document.addEventListener('visibilitychange', keepAwake)
    return () => { document.removeEventListener('visibilitychange', keepAwake); lock?.release() }
  }, [])
  useEffect(() => {
    if (!data) return
    const ids: string[] = [...data.tickets, ...data.calls].map((x: Row) => x.id)
    if (seen.current && ids.some((id) => !seen.current!.has(id))) chime()
    seen.current = new Set(ids)
  }, [data])

  // Every ticket and call waits only for itself, so a cook can tap one after the other
  const [sending, setSending] = useState<string[]>([])
  const change = async (id: string, path: string, body: Row) => {
    if (sending.includes(id)) return
    setSending((all) => [...all, id])
    try { await post(path, body) } catch (e: any) { toast.error(e.message) }
    await refresh()
    setSending((all) => all.filter((x) => x !== id))
  }
  const now = data ? Date.parse(data.now) : 0
  const minutes = (date: string) => Math.max(0, Math.floor((now - Date.parse(date)) / 60000))
  const cook = can('kitchen.update')
  const mine = (i: Row) => !station || i.stationId === station
  const tickets = ((data?.tickets ?? []) as Row[]).map((t) => ({ ...t, items: t.items.filter(mine) })).filter((t) => t.items.length) as Row[]
  const columnOf = (t: Row) => COLUMNS.findIndex((c) => t.items.some((i: Row) => c.has.includes(i.status)))
  const move = (t: Row, items: Row[], status: string) => change(t.id, '/orders/items/status', { itemIds: items.map((i) => i.id), status })

  return (
    <main className='kitchen-page'>
      <header>
        <h1>Kitchen</h1>
        {data?.stations.length > 0 && (
          <select aria-label='Station' value={station} onChange={(e) => { setStation(e.target.value); localStorage.setItem('kitchen-station', e.target.value) }}>
            <option value=''>All stations</option>{data.stations.map((s: Row) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        )}
        {!soundOn && <button type='button' className='sound' onClick={startSound}>🔔 Tap to turn on sound</button>}
        <Link href='/admin/dashboard' className='k-back'>Dashboard</Link>
      </header>
      {error && <p className='k-offline' role='alert'>Not connected. New orders are not showing. Trying again…</p>}

      {/* Always takes up space, so order buttons do not move while someone is tapping */}
      {data && (
        <section className='k-calls' aria-label='Tables calling a waiter'>
          {data.calls.length === 0 && <p>No table is calling a waiter</p>}
          {data.calls.map((call: Row) => (
            <button type='button' key={call.id} disabled={sending.includes(call.id)} onClick={() => change(call.id, '/calls/done', { id: call.id })}>
              <strong>Table {call.tableNumber} {REASON[call.reason] ?? 'needs help'}</strong><span>{minutes(call.createdAt)} min · tap when done</span>
            </button>
          ))}
        </section>
      )}

      {data ? (
        <>
        <div className='k-tabs' role='group' aria-label='Status'>{COLUMNS.map((c, n) => <button type='button' key={c.key} className={c.key} aria-pressed={tab === c.key} onClick={() => setTab(c.key)}><b>{tickets.filter((t) => columnOf(t) === n).length}</b>{c.title}</button>)}</div>
        <div className='k-board' data-tab={tab}>
          {COLUMNS.map(({ key, title, has, next, action }, n) => {
            const here = tickets.filter((t) => columnOf(t) === n)
            return (
              <section key={key} className={`k-column ${key}`}>
                <h2>{title} <span>{here.length}</span></h2>
                {here.map((t) => {
                  const age = minutes(t.createdAt)
                  const late = key !== 'ready' && age > t.readyInMinutes
                  return (
                    <article key={t.id} className={late ? 'late' : ''}>
                      <div className='k-top'>
                        <h3>{t.tableNumber ? `Table ${t.tableNumber}` : t.orderNumber}</h3>
                        <span>{late ? `Late · ${age} min` : `${age} of ${t.readyInMinutes} min`}</span>
                      </div>
                      <p className='k-meta'>KOT {t.kotNumber}{!t.tableNumber && ` · ${words(t.orderType)}`} · {words(t.channel)}{t.waiterName && ` · ${t.waiterName}`}{t.priority && <b> URGENT</b>}</p>
                      <ul>
                        {t.items.map((i: Row) => {
                          const step = COLUMNS.find((c) => c.has.includes(i.status))
                          return (
                            <li key={i.id} className={i.status.toLowerCase()}>
                              <span><b>{i.quantity}×</b> {i.name}{(i.options.length > 0 || i.note) && <small>{[...i.options.map((o: Row) => o.choice), i.note].filter(Boolean).join(', ')}</small>}</span>
                              {t.items.length > 1 && step && (cook || step.key === 'ready') && <button type='button' disabled={sending.includes(t.id)} aria-label={`${i.name}: ${step.action}`} onClick={() => move(t, [i], step.next)}>{i.status === 'Ready' ? '✓ Ready' : i.status === 'Cooking' ? 'Ready' : 'Start'}</button>}
                            </li>
                          )
                        })}
                      </ul>
                      {cook && key !== 'ready' && data.stations.length > 1 && (
                        <details className='k-move'><summary>Move to another station</summary>
                          {t.items.map((i: Row) => (
                            <label key={i.id}>{i.name}
                              <select value={i.stationId ?? ''} disabled={sending.includes(t.id)} onChange={(e) => change(t.id, '/kitchen/station', { itemId: i.id, stationId: e.target.value })}>
                                <option value=''>No station</option>{data.stations.map((s: Row) => <option key={s.id} value={s.id}>{s.name}</option>)}
                              </select>
                            </label>
                          ))}
                        </details>
                      )}
                      {t.note && <p className='k-note'>{t.note}</p>}
                      <div className='k-buttons'>
                        {(cook || key === 'ready') && <button type='button' className='main' disabled={sending.includes(t.id)} onClick={() => move(t, t.items.filter((i: Row) => has.includes(i.status)), next)}>{action}</button>}
                        {key === 'new' && cook && <button type='button' disabled={sending.includes(t.id)} onClick={() => change(t.id, '/kitchen/priority', { ticketId: t.id, priority: !t.priority })}>{t.priority ? 'Not urgent' : 'Urgent'}</button>}
                        {key !== 'ready' && can('orders.cancel') && (
                          <button type='button' disabled={sending.includes(t.id)} onClick={async () => {
                            const reason = await ask({ title: `Cancel this ticket for ${t.tableNumber ? `table ${t.tableNumber}` : t.orderNumber}?`, reason: 'Why?', yes: 'Cancel it', danger: true })
                            if (reason) change(t.id, '/orders/items/cancel', { billId: t.billId, itemIds: t.items.map((i: Row) => i.id), reason })
                          }}>Cancel</button>
                        )}
                      </div>
                    </article>
                  )
                })}
                {here.length === 0 && <p className='k-none'>None</p>}
              </section>
            )
          })}
        </div>
        </>
      ) : !error && <p className='k-none'>Loading orders…</p>}
    </main>
  )
}
