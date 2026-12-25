'use client'

import { useState } from 'react'
import { download, get, newId, post, useLoad, type Row } from './api'
import { day, money, num, when, words } from './format'
import { ask, Badge, Dialog, Empty, Facts, FormDialog, List, Loaded, Page, Pick, Table, Tabs, useAct, useMe, useTab, useVersion, type Field } from './ui'
import { OrderDialog } from './OrderDialog'

// ---------------------------------------------------------------- customers

export function Customers() {
  const { can } = useMe()
  const manage = can('customers.manage')
  const [f, setF] = useState({ segment: '', sort: '' })
  const [open, setOpen] = useState('')
  const [form, setForm] = useState<'edit' | 'new' | 'points' | ''>('')
  const [bill, setBill] = useState('')
  const loaded = useLoad(open ? `/customers/details?id=${open}` : '')
  const { version, changed } = useVersion()
  const { busy, act } = useAct()
  const fields: Field[] = [{ name: 'name', label: 'Name', required: true }, { name: 'phone', label: 'Phone', type: 'tel' }, { name: 'email', label: 'Email', type: 'email' }, { name: 'customerType', label: 'Kind', type: 'select', options: ['Regular', 'VIP', 'Corporate', 'Blocked'], start: 'Regular' }, { name: 'birthday', label: 'Birthday', type: 'date' }, { name: 'anniversary', label: 'Anniversary', type: 'date' },
    { name: 'address', label: 'Address', wide: true }, { name: 'preferences', label: 'Likes and allergies', wide: true }, { name: 'notes', label: 'Notes', type: 'area' }, ...(form === 'new' ? [{ name: 'referredByCode', label: 'Invited by (referral code)' }] : []), { name: 'marketingConsent', label: 'Agreed to receive offers on WhatsApp', type: 'check', hint: 'Only tick this if the customer said yes.' }]
  return (
    <Page title='Customers' actions={manage && <button type='button' className='btn btn-primary' onClick={() => setForm('new')}>Add a customer</button>}>
      <List path='/customers' version={version} params={f} search='Name, phone or email' empty='Customers appear here with their first order or booking.' onOpen={(r) => setOpen(r.id)}
        filters={<><Pick label='Group' value={f.segment} onChange={(segment) => setF({ ...f, segment })} options={['VIP', 'Regular', 'Occasional', 'New', 'Inactive']} /><select aria-label='Sort' value={f.sort} onChange={(e) => setF({ ...f, sort: e.target.value })}><option value=''>Last visit first</option><option value='spent'>Spent most first</option><option value='orders'>Most visits first</option></select></>}
        columns={[{ label: 'Customer', show: (r) => <>{r.name}<small>{r.phone || r.email}</small></> }, { label: 'Group', show: (r) => <Badge value={r.segment} tone={r.segment === 'VIP' ? 'good' : r.segment === 'Inactive' ? 'wait' : ''} /> }, { label: 'Paid orders', right: true, show: (r) => r.orders }, { label: 'Spent', right: true, show: (r) => money(r.spent) }, { label: 'Last visit', show: (r) => day(r.lastVisit) }]} />
      {open && (
        <Dialog wide title={loaded.data?.customer.name ?? 'Customer'} onClose={() => setOpen('')}>
          <Loaded from={loaded}>
            {({ customer: c, loyalty, orders, favourites, points, feedback, bookings }) => (
              <>
                <Facts rows={[['Phone', c.phone && <a href={`tel:${c.phone}`}>{c.phone}</a>], ['Email', c.email], ['Kind', c.customerType], ['Points', `${num(loyalty.points)}${loyalty.level ? ` · ${loyalty.level.name ?? loyalty.level}` : ''}`], ['Paid orders', c.orders], ['Spent', money(c.spent)], ['Average', c.orders > 0 && money(Math.round(c.spent / c.orders))], ['First visit', c.firstVisit && day(c.firstVisit)], ['Birthday', c.birthday && day(c.birthday)], ['Anniversary', c.anniversary && day(c.anniversary)],
                  ['Likes and allergies', c.preferences], ['Notes', c.notes], ['Address', c.address], ['Favourites', favourites.map((x: Row) => x.name).join(', ')], ['Offers on WhatsApp', c.marketingConsent ? `Agreed ${day(c.consentAt)}` : 'Not agreed'], ['Referral code', c.referralCode]]} />
                <h3>Orders</h3>
                {orders.length ? <Table rows={orders} onOpen={can('orders.view') ? (o) => setBill(o.id) : undefined} columns={[{ label: 'Order', show: (o) => o.orderNumber }, { label: 'When', show: (o) => when(o.createdAt) }, { label: 'Type', show: (o) => words(o.orderType) }, { label: 'Status', show: (o) => <Badge value={o.stage} /> }, { label: 'Total', right: true, show: (o) => money(o.total) }]} /> : <Empty>No orders yet.</Empty>}
                {points.length > 0 && <><h3>Points</h3><Table keyOf={(_p, i) => String(i)} rows={points} columns={[{ label: 'What', show: (p) => <span>{words(p.type)}<small>{p.note}</small></span> }, { label: 'When', show: (p) => when(p.createdAt) }, { label: 'Points', right: true, show: (p) => num(p.points) }]} /></>}
                {bookings.length > 0 && <><h3>Bookings</h3><p>{bookings.map((b: Row) => `${day(b.date)} ${b.time} (${b.status})`).join(', ')}</p></>}
                {feedback.length > 0 && <><h3>Feedback</h3>{feedback.map((x: Row) => <p key={x.id}>{'★'.repeat(x.rating)} {x.comment || 'No comment'} <small style={{ display: 'inline' }}>{day(x.createdAt)}</small></p>)}</>}
                <footer>
                  {!c.referralCode && <button type='button' className='btn btn-secondary' disabled={busy} onClick={() => act(async () => { await post('/customers/referral', { id: c.id }); await loaded.refresh() })}>Make a referral code</button>}
                  {manage && <><button type='button' className='btn btn-secondary' onClick={() => setForm('points')}>Change points</button><button type='button' className='btn btn-primary' onClick={() => setForm('edit')}>Edit</button></>}
                </footer>
              </>
            )}
          </Loaded>
        </Dialog>
      )}
      {(form === 'new' || form === 'edit') && <FormDialog wide title={form === 'new' ? 'Add a customer' : 'Edit customer'} fields={fields} value={form === 'edit' ? loaded.data.customer : {}} onClose={() => setForm('')} onSave={async (v) => { await post('/customers', { ...v, email: v.email ?? '' }); loaded.refresh(); changed() }} />}
      {form === 'points' && <FormDialog title='Change points' value={{ requestId: newId() }} onClose={() => setForm('')} onSave={async (v) => { await post('/customers/points', { ...v, id: open }); loaded.refresh() }} fields={[{ name: 'points', label: 'Points', type: 'number', step: '1', required: true, hint: 'With a minus to take points away' }, { name: 'reason', label: 'Reason', required: true }]} />}
      {bill && <OrderDialog billId={bill} onClose={() => setBill('')} />}
    </Page>
  )
}

// ---------------------------------------------------------------- offers

export function Offers() {
  const [form, setForm] = useState<Row | null>(null)
  const [kind, setKind] = useState('')
  const { version, changed } = useVersion()
  const coupon = (v: Row) => v.kind === 'coupon'
  return (
    <Page title='Offers and coupons' actions={<button type='button' className='btn btn-primary' onClick={() => setForm({ kind: 'coupon', isActive: true, isPublic: true })}>Add an offer</button>}>
      <List path='/coupons' version={version} params={{ kind }} search='Code or title' empty='No offers yet.' onOpen={setForm} filters={<Pick label='Kind' value={kind} onChange={setKind} options={[['coupon', 'Coupon'], ['automatic', 'Automatic (happy hour)']]} />}
        columns={[{ label: 'Offer', show: (r) => <>{r.code}<small>{r.title}</small></> }, { label: 'Gives', show: (r) => (r.percent ? `${num(r.percent)}%${r.maxDiscount ? `, up to ${money(r.maxDiscount)}` : ''}` : money(r.amount)) },
          { label: 'When', show: (r) => <span>{r.validFrom || r.validTo ? `${day(r.validFrom)} to ${day(r.validTo)}` : r.weekendOnly ? 'Weekends' : r.birthdayOnly ? 'Birthday month' : r.anniversaryOnly ? 'Anniversary month' : r.firstOrderOnly ? 'First order' : 'Always'}{r.startTime && <small>{r.startTime.slice(0, 5)} to {r.endTime.slice(0, 5)}</small>}</span> }, { label: 'Used', right: true, show: (r) => `${r.used}${r.usageLimit ? ` of ${r.usageLimit}` : ''}` }, { label: 'Status', show: (r) => (r.isActive ? <Badge value='active' /> : <Badge value='Off' />) }]} />
      {form && <FormDialog wide title={form.id ? form.code : 'Add an offer'} value={form} onClose={() => setForm(null)} onSave={async (v) => { await post('/coupons', v); changed() }}
        fields={[{ name: 'kind', label: 'Kind', type: 'select', required: true, options: [['coupon', 'Coupon: the guest gives a code'], ['automatic', 'Automatic: on every order in that time']] }, { name: 'code', label: 'Code', required: true }, { name: 'title', label: 'Title', required: true }, { name: 'text', label: 'Text for guests', wide: true }, { name: 'percent', label: 'Percent off', type: 'number', min: 0.01, max: 100 }, { name: 'amount', label: 'Or a fixed amount off', type: 'number', min: 0.01 },
          { name: 'maxDiscount', label: 'At most', type: 'number', min: 0.01 }, { name: 'minSubtotal', label: 'From an order of', type: 'number', min: 0, start: 0 }, { name: 'validFrom', label: 'From day', type: 'date' }, { name: 'validTo', label: 'To day', type: 'date' }, { name: 'startTime', label: 'From time', type: 'time' }, { name: 'endTime', label: 'To time', type: 'time' }, { name: 'usageLimit', label: 'Times in total', type: 'number', min: 1, step: '1', show: coupon }, { name: 'perCustomerLimit', label: 'Times per customer', type: 'number', min: 1, step: '1', show: coupon },
          { name: 'firstOrderOnly', label: 'Only the first order', type: 'check', show: coupon }, { name: 'weekendOnly', label: 'Only on weekends', type: 'check' }, { name: 'birthdayOnly', label: 'Only in the birthday month', type: 'check', show: coupon }, { name: 'anniversaryOnly', label: 'Only in the anniversary month', type: 'check', show: coupon }, { name: 'isPublic', label: 'Show on the website', type: 'check' }, { name: 'isActive', label: 'Switched on', type: 'check' }]} />}
    </Page>
  )
}

// ---------------------------------------------------------------- feedback

export function Feedback() {
  const { can } = useMe()
  const [f, setF] = useState({ status: '', low: '' })
  const [open, setOpen] = useState<Row | null>(null)
  const [bill, setBill] = useState('')
  const { version, changed } = useVersion()
  return (
    <Page title='Feedback'>
      <List path='/feedback' version={version} params={f} search='Comment or name' empty='No feedback yet. Guests can rate their visit on the receipt page.' onOpen={setOpen}
        filters={<><Pick label='Status' value={f.status} onChange={(status) => setF({ ...f, status })} options={['new', 'in_progress', 'resolved']} /><label className='erp-field check'><input type='checkbox' checked={Boolean(f.low)} onChange={(e) => setF({ ...f, low: e.target.checked ? 'yes' : '' })} />Only 3 stars or less</label></>}
        columns={[{ label: 'Rating', show: (r) => <span aria-label={`${r.rating} of 5 stars`}>{'★'.repeat(r.rating)}{'☆'.repeat(5 - r.rating)}</span> }, { label: 'Comment', show: (r) => <span>{r.comment || '–'}</span> }, { label: 'Guest', show: (r) => <span>{r.customerName || r.phone || '–'}<small>{r.tableNumber && `Table ${r.tableNumber}`}</small></span> }, { label: 'When', show: (r) => when(r.createdAt) }, { label: 'Status', show: (r) => <Badge value={r.status} /> }]} />
      {open && (can('customers.manage') ? (
        <FormDialog title={`${open.rating} of 5 stars`} value={{ status: open.status, resolution: open.resolution }} onClose={() => setOpen(null)} onSave={async (v) => { await post('/feedback/handle', { id: open.id, ...v }); changed() }} fields={[{ name: 'status', label: 'Status', type: 'select', required: true, options: ['new', 'in_progress', 'resolved'] }, { name: 'resolution', label: 'What was done', type: 'area' }]}>
          {() => <div style={{ marginTop: 14 }}><Facts rows={[['Comment', open.comment], ['Food', open.foodRating && `${open.foodRating} of 5`], ['Service', open.serviceRating && `${open.serviceRating} of 5`], ['Guest', open.customerName], ['Phone', open.phone && <a href={`tel:${open.phone}`}>{open.phone}</a>], ['Order', open.billId && <button type='button' className='erp-link' onClick={() => setBill(open.billId)}>{open.orderNumber}</button>], ['Handled by', open.handler]]} /></div>}
        </FormDialog>
      ) : <Dialog title={`${open.rating} of 5 stars`} onClose={() => setOpen(null)}><Facts rows={[['Comment', open.comment], ['Status', words(open.status)], ['What was done', open.resolution]]} /></Dialog>)}
      {bill && <OrderDialog billId={bill} onClose={() => setBill('')} />}
    </Page>
  )
}

// ---------------------------------------------------------------- WhatsApp

const AUDIENCES: [string, string][] = [['all', 'Everyone who agreed'], ['vip', 'VIP customers'], ['inactive', 'Not here for 60 days'], ['birthday', 'Birthday this month']]
export function WhatsApp() {
  const { can } = useMe()
  const [tab, setTab] = useTab('log')
  const [status, setStatus] = useState('')
  const [form, setForm] = useState<Row | null>(null)
  const { version, changed } = useVersion()
  const { busy, act } = useAct()
  const log = useLoad('/messages/log')
  return (
    <Page title='WhatsApp' actions={tab === 'campaigns' && can('messages.send') && <button type='button' className='btn btn-primary' onClick={() => setForm({ audience: 'all' })}>New campaign</button>}>
      {log.data && !log.data.connected && <p className='erp-problem'>WhatsApp is not connected yet, so nothing is sent. Someone has to add WA_PHONE_ID and WA_TOKEN to the website settings.</p>}
      <Tabs tabs={[['log', 'Sent messages'], ['campaigns', 'Campaigns']]} value={tab} onChange={setTab} />
      {tab === 'log' && <List path='/messages/log' version={version} params={{ status }} search='Phone or kind' empty='No messages yet.' filters={<Pick label='Status' value={status} onChange={setStatus} options={['queued', 'sent', 'delivered', 'read', 'failed', 'skipped']} />}
        columns={[{ label: 'To', show: (r) => <b>{r.phone}</b> }, { label: 'Message', show: (r) => words(r.kind) }, { label: 'When', show: (r) => when(r.createdAt) }, { label: 'Status', show: (r) => <span><Badge value={r.status} /><small>{r.error}</small></span> }, ...(can('messages.send') ? [{ label: '', show: (r: Row) => ['failed', 'skipped'].includes(r.status) && <button type='button' className='btn btn-secondary small' disabled={busy} onClick={async () => { await act(() => post('/messages/retry', { id: r.id }), 'It will be sent again in a minute'); changed() }}>Send again</button> }] : [])]} />}
      {tab === 'campaigns' && <List path='/campaigns' version={version} search={false} empty='No campaigns yet.'
        columns={[{ label: 'Campaign', show: (r) => <span><b>{r.title}</b><small>{r.template}</small></span> }, { label: 'To', show: (r) => AUDIENCES.find(([k]) => k === r.audience)?.[1] }, { label: 'Status', show: (r) => <span><Badge value={r.status} />{r.status === 'sent' && <small>{r.recipients} people, {when(r.sentAt)}</small>}</span> }, ...(can('messages.send') ? [{ label: '', show: (r: Row) => r.status === 'draft' && <div className='erp-row'><button type='button' className='btn btn-secondary small' onClick={() => setForm(r)}>Edit</button><button type='button' className='btn btn-primary small' disabled={busy} onClick={() => act(async () => {
          const { count } = await get(`/campaigns/audience?audience=${r.audience}`)
          if (!count) throw new Error('No customer in this group has agreed to receive offers.')
          if (await ask({ title: `Send to ${count} customer${count === 1 ? '' : 's'}?`, text: 'WhatsApp charges for every message. This cannot be taken back.', yes: 'Send now' })) { await post('/campaigns/send', { id: r.id }); changed() }
        })}>Send</button></div> }] : [])]} />}
      {form && <FormDialog title={form.id ? 'Edit campaign' : 'New campaign'} value={form} onClose={() => setForm(null)} onSave={async (v) => { await post('/campaigns', { id: v.id, title: v.title, template: v.template, audience: v.audience }); changed() }} fields={[{ name: 'title', label: 'Title', required: true }, { name: 'audience', label: 'Send to', type: 'select', required: true, options: AUDIENCES, hint: 'Only customers who agreed to offers ever get one.' }, { name: 'template', label: 'Template name', required: true, wide: true, hint: 'A marketing template approved in WhatsApp Manager, without variables.' }]} />}
    </Page>
  )
}

// ---------------------------------------------------------------- party bookings

const partyFields: Field[] = [{ name: 'customerName', label: 'Customer', required: true }, { name: 'phone', label: 'Phone', type: 'tel' }, { name: 'email', label: 'Email', type: 'email' }, { name: 'eventType', label: 'Kind', type: 'select', required: true, options: ['Birthday', 'Corporate', 'Private party', 'Catering', 'Anniversary', 'Other'] }, { name: 'eventDate', label: 'Day', type: 'date', required: true }, { name: 'startTime', label: 'Time', type: 'time' }, { name: 'guests', label: 'Guests', type: 'number', min: 1, step: '1', required: true }, { name: 'venue', label: 'Place' }, { name: 'menu', label: 'Menu', type: 'area' },
  { name: 'perPerson', label: 'Price per guest', type: 'number', min: 0, start: 0 }, { name: 'decoration', label: 'Decoration', type: 'number', min: 0, start: 0 }, { name: 'otherCharges', label: 'Other charges', type: 'number', min: 0, start: 0 }, { name: 'discount', label: 'Discount', type: 'number', min: 0, start: 0 }, { name: 'taxRate', label: 'GST %', type: 'number', min: 0, max: 100, start: 0 }, { name: 'note', label: 'Note for the team', wide: true }]
export function Parties() {
  const [status, setStatus] = useState('')
  const [open, setOpen] = useState('')
  const [form, setForm] = useState<Row | null>(null)
  const [paying, setPaying] = useState(false)
  const loaded = useLoad(open ? `/parties/details?id=${open}` : '')
  const { version, changed } = useVersion()
  const { busy, act } = useAct()
  const change = (path: string, body: Row, done = 'Saved') => act(async () => { await post(path, body); await loaded.refresh(); changed() }, done)
  const file = (id: string) => act(() => download(`/parties/document.pdf?id=${id}`))
  return (
    <Page title='Party bookings' actions={<button type='button' className='btn btn-primary' onClick={() => setForm({})}>New enquiry</button>}>
      <List path='/parties' version={version} params={{ status }} search='Name, phone or number' empty='No party bookings yet.' onOpen={(r) => setOpen(r.id)} filters={<Pick label='Status' value={status} onChange={setStatus} options={['Enquiry', 'Quoted', 'Confirmed', 'Completed', 'Cancelled']} />}
        columns={[{ label: 'Customer', show: (r) => <>{r.customerName}<small>{r.number}</small></> }, { label: 'Event', show: (r) => <span>{r.eventType}<small>{r.guests} guests</small></span> }, { label: 'Day', show: (r) => day(r.eventDate) }, { label: 'Status', show: (r) => <Badge value={r.status} /> }, { label: 'Total', right: true, show: (r) => <span>{money(r.total)}<small>{money(Math.round((r.total - r.paid) * 100) / 100)} to pay</small></span> }]} />
      {open && (
        <Dialog wide title={loaded.data ? `${loaded.data.party.number}: ${loaded.data.party.customerName}` : 'Event'} onClose={() => setOpen('')}>
          <Loaded from={loaded}>
            {({ party: p, payments }) => {
              const paid = payments.reduce((s: number, x: Row) => s + x.amount, 0)
              const due = Math.round((p.total - paid) * 100) / 100
              const live = !['Completed', 'Cancelled'].includes(p.status)
              return (
                <>
                  <Facts rows={[['Status', <Badge key='s' value={p.status} />], ['Event', p.eventType], ['Day', `${day(p.eventDate)}${p.startTime ? `, ${p.startTime.slice(0, 5)}` : ''}`], ['Guests', p.guests], ['Phone', p.phone && <a href={`tel:${p.phone}`}>{p.phone}</a>], ['Place', p.venue], ['Menu', p.menu], ['Per guest', money(p.perPerson)], ['Decoration', p.decoration > 0 && money(p.decoration)], ['Other', p.otherCharges > 0 && money(p.otherCharges)], ['Discount', p.discount > 0 && money(-p.discount)], ['GST', p.taxRate > 0 && `${num(p.taxRate)}%`], ['Total', <b key='t'>{money(p.total)}</b>], ['To pay', <b key='d'>{money(due)}</b>], ['Invoice', p.invoiceNumber], ['Note', p.note]]} />
                  {payments.length > 0 && <><h3>Payments</h3><Table rows={payments} columns={[{ label: 'When', show: (x) => <b>{when(x.createdAt)}</b> }, { label: 'By', show: (x) => <span>{words(x.method)}<small>{x.reference}</small></span> }, { label: 'Amount', right: true, show: (x) => money(x.amount) }]} /></>}
                  <footer>
                    {live && <button type='button' className='btn btn-secondary' disabled={busy} onClick={async () => { if (await ask({ title: 'Cancel this event?', text: paid > 0 ? `${money(paid)} is already paid.` : undefined, yes: 'Cancel it', danger: true })) change('/parties/status', { id: p.id, status: 'Cancelled' }) }}>Cancel event</button>}
                    {live && !p.invoiceNumber && <button type='button' className='btn btn-secondary' onClick={() => setForm(p)}>Edit</button>}
                    <button type='button' className='btn btn-secondary' disabled={busy} onClick={() => file(p.id)}>{p.invoiceNumber ? 'Invoice (PDF)' : 'Quotation (PDF)'}</button>
                    {p.status === 'Enquiry' && <button type='button' className='btn btn-secondary' disabled={busy} onClick={() => change('/parties/status', { id: p.id, status: 'Quoted' })}>Quotation given</button>}
                    {['Enquiry', 'Quoted'].includes(p.status) && <button type='button' className='btn btn-primary' disabled={busy} onClick={() => change('/parties/status', { id: p.id, status: 'Confirmed' })}>Confirm</button>}
                    {['Confirmed', 'Completed'].includes(p.status) && !p.invoiceNumber && <button type='button' className='btn btn-secondary' disabled={busy} onClick={async () => { if (await ask({ title: 'Make the invoice?', text: 'After this the event can no longer be changed.', yes: 'Make the invoice' })) change('/parties/invoice', { id: p.id }) }}>Make invoice</button>}
                    {p.status === 'Confirmed' && <button type='button' className='btn btn-secondary' disabled={busy} onClick={() => change('/parties/status', { id: p.id, status: 'Completed' })}>Event is over</button>}
                    {due > 0 && p.phone && p.status !== 'Cancelled' && <button type='button' className='btn btn-secondary' disabled={busy} onClick={() => change('/parties/remind', { id: p.id }, 'Reminder is on its way')}>Send payment reminder</button>}
                    {due > 0 && p.status !== 'Cancelled' && <button type='button' className='btn btn-primary' onClick={() => setPaying(true)}>Take payment</button>}
                  </footer>
                  {paying && <FormDialog title='Take payment' value={{ amount: due }} onClose={() => setPaying(false)} onSave={async (v) => { await post('/parties/pay', { ...v, id: p.id }); await loaded.refresh(); changed() }} fields={[{ name: 'amount', label: 'Amount', type: 'number', min: 0.01, max: due, step: '0.01', required: true }, { name: 'method', label: 'Paid by', type: 'select', required: true, options: [['cash', 'Cash'], ['upi', 'UPI'], ['card', 'Card'], ['bank', 'Bank transfer']] }, { name: 'reference', label: 'Reference' }]} />}
                </>
              )
            }}
          </Loaded>
        </Dialog>
      )}
      {form && <FormDialog wide title={form.id ? 'Edit event' : 'New enquiry'} value={form} fields={partyFields} onClose={() => setForm(null)} onSave={async (v) => { const { id } = await post('/parties', v); loaded.refresh(); changed(); setOpen(id) }} />}
    </Page>
  )
}
