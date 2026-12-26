'use client'

import { useEffect, useState } from 'react'
import axios from 'axios'
import { toast } from 'react-toastify'
import './Tables.css'
import FoundOne from '../../components/FoundOne'
import { ask, Badge, Counters, Empty, FormDialog, Page, Problem, Skeleton } from '../../erp/ui'

const STATUSES = [['available', 'Available', 'good'], ['occupied', 'Occupied', 'busy'], ['reserved', 'Reserved', 'info'], ['maintenance', 'Maintenance', 'warn']]
const LOCATIONS = [['indoor', 'Indoor'], ['outdoor', 'Outdoor'], ['balcony', 'Balcony'], ['private', 'Private room'], ['rooftop', 'Rooftop']]
const FEATURES = ['Window View', 'AC', 'Power Outlet', 'WiFi', 'Quiet Zone', 'Near Kitchen', 'Wheelchair Accessible', 'Baby Chair Available']
const FIELDS = [
  { name: 'tableNumber', label: 'Table number', required: true }, { name: 'tableName', label: 'Name' },
  { name: 'capacity', label: 'Seats', type: 'number', min: 1, max: 20, step: '1', required: true }, { name: 'location', label: 'Place', type: 'select', required: true, options: LOCATIONS },
  { name: 'description', label: 'Description', type: 'area' },
]

const Tables = ({ url, find }) => {
  const [tables, setTables] = useState(null)
  const [failed, setFailed] = useState(false)
  const [filter, setFilter] = useState('all')
  const [form, setForm] = useState(null)
  const [busy, setBusy] = useState('')

  const load = async () => {
    setFailed(false)
    try {
      const { data } = await axios.get(`${url}/api/table/list`)
      if (!data.success) throw new Error(data.message)
      setTables(data.data)
    } catch {
      setFailed(true)
    }
  }
  useEffect(() => { load() }, [])

  const send = async (path, body) => {
    const { data } = await axios.post(`${url}/api/table/${path}`, body).catch(() => { throw new Error('Not saved. Check the connection.') })
    if (!data.success) throw new Error(data.message)
    await load()
    return data.message
  }
  /** One change of one table. Its buttons wait until it is saved. */
  const change = async (table, path, body, done) => {
    setBusy(table._id)
    try { const message = await send(path, { tableId: table._id, ...body }); toast.success(done ?? message) } catch (error) { toast.error(error.message) }
    setBusy('')
  }
  const remove = async (table) => {
    if (await ask({ title: `Delete Table ${table.tableNumber}?`, text: 'Its QR code stops working. To close it for a while, use Switch off.', yes: 'Delete', danger: true })) change(table, 'delete', {}, 'Table deleted')
  }

  const count = (test) => tables?.filter(test).length
  const shown = (tables ?? []).filter((table) => {
    if (find) return table._id === find
    if (filter === 'all') return true
    if (filter === 'inactive') return !table.isActive
    return table.status === filter
  })

  return (
    <Page title='Manage tables' actions={<button type='button' className='btn btn-primary' onClick={() => setForm({ capacity: 2, location: 'indoor', features: [] })}>Add a table</button>}>
      {find ? <FoundOne href='/admin/tables' /> : (
        <Counters value={filter} onChange={setFilter} items={[
          ['all', 'All tables', tables?.length], ...STATUSES.map(([key, label, tone]) => [key, label, count((t) => t.status === key), tone]), ['inactive', 'Switched off', count((t) => !t.isActive)],
        ]} />
      )}
      {!tables ? (failed ? <Problem text='The tables could not be loaded. Check the connection.' retry={load} /> : <Skeleton />) : shown.length === 0 ? <Empty>{tables.length ? 'No table fits this filter.' : 'No tables yet. Add your first one.'}</Empty> : (
        <div className='tb-grid'>
          {shown.map((table) => (
            <article key={table._id} className={`tb ${table.status} ${table.isActive ? '' : 'off'}`}>
              <header>
                <div><h2>Table {table.tableNumber}</h2>{table.tableName && <span>{table.tableName}</span>}</div>
                <Badge value={table.isActive ? table.status : 'inactive'} />
              </header>
              <p>{table.capacity} seats · {LOCATIONS.find(([key]) => key === table.location)?.[1] ?? table.location}</p>
              {table.features?.length > 0 && <p className='tb-features'>{table.features.map((feature) => <span key={feature}>{feature}</span>)}</p>}
              {table.isCurrentlyBooked && <p className='tb-note'>In use right now</p>}
              {table.todayBookings?.length > 0 && (
                <div className='tb-note'><b>Booked today</b>{table.todayBookings.map((booking, i) => <span key={i}>{booking.time} · {booking.name}, {booking.guests} guests</span>)}</div>
              )}
              {table.upcomingBookingsCount > 0 && <p>{table.upcomingBookingsCount} upcoming booking{table.upcomingBookingsCount > 1 ? 's' : ''}</p>}
              <div className='tb-status' role='group' aria-label={`Status of table ${table.tableNumber}`}>
                {STATUSES.map(([key, label]) => <button type='button' key={key} className={key} disabled={busy === table._id} aria-pressed={table.status === key} onClick={() => table.status !== key && change(table, 'status', { status: key }, `Table ${table.tableNumber}: ${label}`)}>{label}</button>)}
              </div>
              <footer>
                <button type='button' className='btn btn-secondary' onClick={() => setForm({ ...table, features: table.features ?? [] })}>Edit</button>
                <button type='button' className='btn btn-secondary' disabled={busy === table._id} onClick={() => change(table, 'toggle', {})}>{table.isActive ? 'Switch off' : 'Switch on'}</button>
                <button type='button' className='btn btn-secondary tb-delete' disabled={busy === table._id} onClick={() => remove(table)}>Delete</button>
              </footer>
            </article>
          ))}
        </div>
      )}
      {form && (
        <FormDialog title={form._id ? `Edit Table ${form.tableNumber}` : 'Add a table'} fields={FIELDS} value={form} onClose={() => setForm(null)}
          onSave={async ({ tableNumber, tableName, capacity, location, description, features }) => {
            await send(form._id ? 'update' : 'add', { ...(form._id && { tableId: form._id }), tableNumber, tableName, capacity, location, description, features })
            toast.success(form._id ? 'Table saved' : 'Table added')
          }}>
          {(v, set) => (
            <fieldset className='tb-choose'><legend>Features</legend>
              {FEATURES.map((name) => <label key={name}><input type='checkbox' checked={v.features.includes(name)} onChange={() => set({ ...v, features: v.features.includes(name) ? v.features.filter((x) => x !== name) : [...v.features, name] })} />{name}</label>)}
            </fieldset>
          )}
        </FormDialog>
      )}
    </Page>
  )
}

export default Tables
