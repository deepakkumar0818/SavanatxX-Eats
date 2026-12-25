'use client'

import { useEffect, useMemo, useState } from 'react'
import { toast } from 'react-toastify'
import { get, newId, post, useLoad, type Row } from './api'
import { money, words } from './format'
import { printTicket } from './print'
import { Badge, Dialog, Loaded, Page, useAct, useMe } from './ui'
import { OrderDialog } from './OrderDialog'
import './pos.css'

type Line = { key: string; dish: Row; quantity: number; options: { group: string; choice: string }[]; note: string }
const priceOf = (l: Line) => l.dish.price + l.options.reduce((sum, o) => sum + (Number(l.dish.options.find((g: Row) => g.name === o.group)?.choices.find((c: Row) => c.name === o.choice)?.price) || 0), 0)

/** Sizes, extras and a note for one dish. */
function DishDialog({ dish, onAdd, onClose }: { dish: Row; onAdd: (options: Line['options'], note: string) => void; onClose: () => void }) {
  const [picked, setPicked] = useState<Record<string, string[]>>({})
  const [note, setNote] = useState('')
  const missing = dish.options.find((g: Row) => g.required && !picked[g.name]?.length)
  const choose = (g: Row, name: string) => setPicked((p) => {
    const now = p[g.name] ?? []
    if ((g.max || 1) === 1) return { ...p, [g.name]: now.includes(name) && !g.required ? [] : [name] }
    return { ...p, [g.name]: now.includes(name) ? now.filter((n) => n !== name) : now.length < g.max ? [...now, name] : now }
  })
  return (
    <Dialog title={dish.name} onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); if (!missing) onAdd(Object.entries(picked).flatMap(([group, all]) => all.map((choice) => ({ group, choice }))), note.trim()) }}>
        {dish.options.map((g: Row) => (
          <fieldset key={g.name} className='pos-options'>
            <legend>{g.name} <small>{g.required ? 'choose one' : g.max > 1 ? `up to ${g.max}` : 'optional'}</small></legend>
            {g.choices.map((c: Row) => (
              <button type='button' key={c.name} aria-pressed={picked[g.name]?.includes(c.name) ?? false} onClick={() => choose(g, c.name)}>{c.name}{c.price > 0 && ` +${money(Number(c.price))}`}</button>
            ))}
          </fieldset>
        ))}
        <label className='erp-field'>Note for the kitchen<input value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} placeholder='For example: less spicy' /></label>
        <footer><button type='button' className='btn btn-secondary' onClick={onClose}>Cancel</button><button className='btn btn-primary' disabled={Boolean(missing)}>{missing ? `Choose ${missing.name}` : 'Add'}</button></footer>
      </form>
    </Dialog>
  )
}

const emptyOrder = { orderType: 'dine_in', channel: 'pos', tableId: '', customerName: '', phone: '', guests: '', address: '', deliveryCharge: '', externalRef: '', note: '', priority: false }

export default function Pos() {
  const menu = useLoad('/pos/menu', 30000)
  const { can } = useMe()
  const { busy, act } = useAct()
  const [lines, setLines] = useState<Line[]>([])
  const [order, setOrder] = useState<Row>(emptyOrder)
  const [addTo, setAddTo] = useState<Row | null>(null) // an open bill that gets more dishes
  const [category, setCategory] = useState('')
  const [text, setText] = useState('')
  const [choosing, setChoosing] = useState<Row | null>(null)
  const [opened, setOpened] = useState('')
  const [requestId, setRequestId] = useState(newId)
  const [printing, setPrinting] = useState(false)
  const set = (name: string) => (e: any) => setOrder((o) => ({ ...o, [name]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }))

  // From the floor plan (?table=) or from an order (?bill=)
  useEffect(() => {
    const at = new URLSearchParams(window.location.search)
    if (at.get('table')) setOrder((o) => ({ ...o, tableId: at.get('table') }))
    if (at.get('bill')) get(`/orders/details?billId=${at.get('bill')}`).then(({ bill }) => setAddTo(bill)).catch((e) => toast.error(e.message))
    setPrinting(localStorage.getItem('pos-print') === 'yes')
  }, [])
  // A changed order is a new order; the same one sent twice is not
  useEffect(() => setRequestId(newId()), [lines, order, addTo])

  const dishes: Row[] = useMemo(() => menu.data?.dishes ?? [], [menu.data])
  const categories = useMemo(() => [...new Set(dishes.map((d) => d.category))], [dishes])
  const shown = dishes.filter((d) => (!category || d.category === category) && (!text || d.name.toLowerCase().includes(text.toLowerCase())))
  const total = lines.reduce((sum, l) => sum + l.quantity * priceOf(l), 0)
  const add = (dish: Row, options: Line['options'] = [], note = '') => {
    const key = JSON.stringify([dish.id, options, note])
    setLines((all) => (all.some((l) => l.key === key) ? all.map((l) => (l.key === key ? { ...l, quantity: l.quantity + 1 } : l)) : [...all, { key, dish, quantity: 1, options, note }]))
    setChoosing(null)
  }
  const change = (key: string, by: number) => setLines((all) => all.map((l) => (l.key === key ? { ...l, quantity: l.quantity + by } : l)).filter((l) => l.quantity > 0))

  const send = (open: boolean) => act(async () => {
    const { bill, ticket } = await post('/orders/create', {
      ...order, ...(addTo && { billId: addTo.id, orderType: addTo.orderType }), requestId,
      items: lines.map((l) => ({ id: l.dish.id, quantity: l.quantity, options: l.options, note: l.note })),
    })
    if (printing && ticket) printTicket(bill, ticket, lines.map((l) => ({ name: l.dish.name, quantity: l.quantity, options: l.options, note: l.note })), menu.data.settings.billing.paperWidth)
    toast.success(`${bill.orderNumber} sent to the kitchen`)
    setLines([]); setOrder({ ...emptyOrder, orderType: order.orderType, channel: order.channel }); setAddTo(null)
    if (open) setOpened(bill.id)
    menu.refresh()
  })

  return (
    <Page title='New order'>
      <Loaded from={menu}>
        {({ tables, offer, settings }) => {
          const table = tables.find((t: Row) => t.id === order.tableId)
          const outside = ['swiggy', 'zomato'].includes(order.channel)
          return (
            <div className='pos'>
              <section className='pos-menu' aria-label='Dishes'>
                <input type='search' aria-label='Find a dish' placeholder='Find a dish' value={text} onChange={(e) => setText(e.target.value)} />
                <div className='erp-tabs'>
                  <button type='button' aria-pressed={!category} onClick={() => setCategory('')}>All</button>
                  {categories.map((c) => <button type='button' key={c} aria-pressed={category === c} onClick={() => setCategory(c)}>{c}</button>)}
                </div>
                <div className='pos-dishes'>
                  {shown.map((d) => {
                    const out = d.status !== 'available' || d.stock === 0
                    return (
                      <button type='button' key={d.id} disabled={out} onClick={() => (d.options.length ? setChoosing(d) : add(d))}>
                        {d.image && <img src={d.image} alt='' loading='lazy' />}
                        <span>{d.isVeg !== null && <i className={d.isVeg ? 'veg' : 'nonveg'} title={d.isVeg ? 'Veg' : 'Non-veg'} />}{d.name}</span>
                        <b>{money(d.price)}</b>
                        <small>{out ? 'Sold out' : d.stock !== null && d.stock <= 10 ? `${d.stock} left` : d.options.length ? 'With options' : ''}</small>
                      </button>
                    )
                  })}
                </div>
                {!shown.length && <p className='erp-empty'>No dish found.</p>}
              </section>

              {lines.length > 0 && <a className='pos-jump btn btn-primary' href='#this-order'>{lines.reduce((n, l) => n + l.quantity, 0)} dishes · {money(total)}: see the order</a>}
              <section id='this-order' className='pos-order erp-card' aria-label='This order'>
                {addTo ? (
                  <p className='pos-addto'>Adding to <b>{addTo.orderNumber}</b>{addTo.tableNumber && `, table ${addTo.tableNumber}`} <button type='button' className='erp-link' onClick={() => setAddTo(null)}>Start a new order instead</button></p>
                ) : (
                  <>
                    <div className='erp-tabs'>{['dine_in', 'takeaway', 'delivery'].map((t) => <button type='button' key={t} aria-pressed={order.orderType === t} onClick={() => setOrder({ ...order, orderType: t, channel: t === 'dine_in' ? 'pos' : order.channel })}>{words(t)}</button>)}</div>
                    <div className='erp-fields'>
                      {order.orderType === 'dine_in' ? (
                        <>
                          <label className='erp-field'>Table<select value={order.tableId} onChange={set('tableId')}><option value=''>Choose…</option>
                            {tables.filter((t: Row) => !t.mergedInto).map((t: Row) => <option key={t.id} value={t.id} disabled={t.status === 'maintenance'}>{t.tableNumber} · {t.billId ? `open bill ${money(t.total)}` : `${words(t.status)}, ${t.capacity} seats`}</option>)}</select></label>
                          <label className='erp-field'>Guests<input type='number' min='1' max='200' value={order.guests} onChange={set('guests')} /></label>
                        </>
                      ) : (
                        <label className='erp-field'>Came by<select value={order.channel} onChange={set('channel')}>{['pos', 'phone', 'swiggy', 'zomato'].map((c) => <option key={c} value={c}>{c === 'pos' ? 'Counter' : words(c)}</option>)}</select></label>
                      )}
                      {outside && <label className='erp-field'>Their order number<input value={order.externalRef} maxLength={60} onChange={set('externalRef')} /></label>}
                      <label className='erp-field'>Phone{order.orderType === 'delivery' && !outside ? '' : ' (optional)'}<input type='tel' value={order.phone} maxLength={20} onChange={set('phone')} /></label>
                      <label className='erp-field'>Name (optional)<input value={order.customerName} maxLength={100} onChange={set('customerName')} /></label>
                      {order.orderType === 'delivery' && !outside && (
                        <><label className='erp-field wide'>Address<input value={order.address} maxLength={400} onChange={set('address')} /></label>
                          <label className='erp-field'>Delivery charge<input type='number' min='0' placeholder={String(settings.delivery.charge)} value={order.deliveryCharge} onChange={set('deliveryCharge')} /></label></>
                      )}
                    </div>
                    {table?.billId && <p className='pos-addto'>Table {table.tableNumber} has an open bill. These dishes are added to it.</p>}
                  </>
                )}
                <ul className='pos-lines'>
                  {lines.map((l) => (
                    <li key={l.key}>
                      <span>{l.dish.name}<small>{[...l.options.map((o) => o.choice), l.note].filter(Boolean).join(', ')}</small></span>
                      <div className='pos-step'><button type='button' aria-label={`One ${l.dish.name} less`} onClick={() => change(l.key, -1)}>−</button><b>{l.quantity}</b><button type='button' aria-label={`One more ${l.dish.name}`} onClick={() => change(l.key, 1)}>+</button></div>
                      <b>{money(l.quantity * priceOf(l))}</b>
                      {l.dish.options.length === 0 && (
                        <input className='pos-note' aria-label={`Note for ${l.dish.name}`} placeholder='Note for the kitchen' maxLength={200} defaultValue={l.note}
                          onBlur={(e) => { const note = e.target.value.trim(); setLines((all) => all.map((x) => (x.key === l.key ? { ...x, note } : x))) }} />
                      )}
                    </li>
                  ))}
                </ul>
                {!lines.length && <p className='erp-empty'>Tap a dish to add it.</p>}
                <label className='erp-field'>Note for the whole order<input value={order.note} maxLength={300} onChange={set('note')} /></label>
                <div className='erp-row'>
                  <label className='erp-field check'><input type='checkbox' checked={order.priority} onChange={set('priority')} />Urgent</label>
                  <label className='erp-field check'><input type='checkbox' checked={printing} onChange={(e) => { setPrinting(e.target.checked); localStorage.setItem('pos-print', e.target.checked ? 'yes' : 'no') }} />Print kitchen ticket</label>
                </div>
                <div className='erp-sum'><div className='total'><span>Dishes</span><span>{money(total)}</span></div></div>
                <small>{offer && !outside && !addTo && <><Badge value={offer.title} tone='good' /> </>}Discounts, service charge{settings.tax.gstin ? ' and GST' : ''} are added on the bill.</small>
                <div className='pos-send'>
                  <button type='button' className='btn btn-primary' disabled={busy || !lines.length || (!addTo && order.orderType === 'dine_in' && !order.tableId)} onClick={() => send(false)}>{busy ? 'Sending…' : 'Send to kitchen'}</button>
                  {can('orders.view') && <button type='button' className='btn btn-secondary' disabled={busy || !lines.length || (!addTo && order.orderType === 'dine_in' && !order.tableId)} onClick={() => send(true)}>Send and open the bill</button>}
                </div>
              </section>
            </div>
          )
        }}
      </Loaded>
      {choosing && <DishDialog dish={choosing} onClose={() => setChoosing(null)} onAdd={(options, note) => add(choosing, options, note)} />}
      {opened && <OrderDialog billId={opened} onClose={() => { setOpened(''); menu.refresh() }} />}
    </Page>
  )
}
