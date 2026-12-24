'use client';

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link';
import axios from 'axios'
import { toast } from 'react-toastify'
import './Kitchen.css'
import { API_URL } from '../../config'
import { usePolling } from '../../components/usePolling'

const COLUMNS = [
  { status: 'New', title: 'New', next: 'Cooking', action: 'Start cooking' },
  { status: 'Cooking', title: 'Cooking', next: 'Ready', action: 'Ready' },
  { status: 'Ready', title: 'Ready to serve', next: 'Served', action: 'Served' },
]

const minutesSince = (date, now) => Math.max(0, Math.floor((now - new Date(date)) / 60000))

const Kitchen = () => {
  const { data, offline, refresh } = usePolling(`${API_URL}/api/dine/kitchen`, 5000)
  const [soundOn, setSoundOn] = useState(false)
  const [busy, setBusy] = useState('')
  const audio = useRef(null)
  const seen = useRef(null)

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
  const startSound = () => {
    audio.current = new AudioContext()
    setSoundOn(true)
    chime()
  }

  useEffect(() => () => audio.current?.close(), [])

  // Keep the kitchen screen awake (works on https and localhost)
  useEffect(() => {
    let lock
    const keepAwake = async () => {
      if (document.hidden) return
      try { lock = await navigator.wakeLock?.request('screen') } catch { /* not allowed on this device */ }
    }
    keepAwake()
    document.addEventListener('visibilitychange', keepAwake)
    return () => {
      document.removeEventListener('visibilitychange', keepAwake)
      lock?.release()
    }
  }, [])

  useEffect(() => {
    if (!data) return
    const ids = [...data.orders, ...data.calls].map((x) => x._id)
    if (seen.current && ids.some((id) => !seen.current.has(id))) chime()
    seen.current = new Set(ids)
  }, [data])

  const act = async (id, path, body) => {
    setBusy(id)
    try {
      const response = await axios.post(`${API_URL}/api/dine${path}`, body)
      if (!response.data.success) toast.error(response.data.message)
    } catch {
      toast.error('Not saved. Check the connection and tap again.')
    }
    await refresh()
    setBusy('')
  }

  const cancel = (order) => {
    if (window.confirm(`Cancel this order for Table ${order.tableNumber}?`)) {
      act(order._id, '/order/status', { orderId: order._id, status: 'Cancelled' })
    }
  }

  const now = data ? new Date(data.now) : new Date()

  return (
    <main className='kitchen-page'>
      <header>
        <h1>Kitchen</h1>
        {!soundOn && <button type='button' className='sound' onClick={startSound}>🔔 Tap to turn on sound</button>}
        <Link href='/admin/dashboard'>Dashboard</Link>
      </header>

      {offline && <p className='k-offline' role='alert'>Not connected. New orders are not showing. Trying again…</p>}

      {/* Always takes up space, so order buttons do not move while someone is tapping */}
      {data && (
        <section className='k-calls' aria-label='Tables calling a waiter'>
          {data.calls.length === 0 && <p>No table is calling a waiter</p>}
          {data.calls.map((call) => (
            <button type='button' key={call._id} disabled={busy === call._id}
              onClick={() => act(call._id, '/call/done', { callId: call._id })}>
              <strong>Table {call.tableNumber} needs help</strong>
              <span>{minutesSince(call.createdAt, now)} min · tap when done</span>
            </button>
          ))}
        </section>
      )}

      {data ? (
        <div className='k-board'>
          {COLUMNS.map(({ status, title, next, action }) => {
            const orders = data.orders.filter((order) => order.status === status)
            return (
              <section key={status} className={`k-column ${status.toLowerCase()}`}>
                <h2>{title} <span>{orders.length}</span></h2>
                {orders.map((order) => {
                  const age = minutesSince(order.createdAt, now)
                  const late = status !== 'Ready' && age > order.readyInMinutes
                  return (
                    <article key={order._id} className={late ? 'late' : ''}>
                      <div className='k-top'>
                        <h3>Table {order.tableNumber}</h3>
                        <span>{late ? `Late · ${age} min` : `${age} of ${order.readyInMinutes} min`}</span>
                      </div>
                      <ul>
                        {order.items.map((item) => (
                          <li key={item.foodId}><b>{item.quantity}×</b> {item.name}</li>
                        ))}
                      </ul>
                      {order.note && <p className='k-note'>{order.note}</p>}
                      <div className='k-buttons'>
                        <button type='button' className='main' disabled={busy === order._id}
                          onClick={() => act(order._id, '/order/status', { orderId: order._id, status: next })}>
                          {action}
                        </button>
                        {status !== 'Ready' && (
                          <button type='button' disabled={busy === order._id} onClick={() => cancel(order)}>Cancel</button>
                        )}
                      </div>
                    </article>
                  )
                })}
                {orders.length === 0 && <p className='k-none'>None</p>}
              </section>
            )
          })}
        </div>
      ) : !offline && <p className='k-none'>Loading orders…</p>}
    </main>
  )
}

export default Kitchen
