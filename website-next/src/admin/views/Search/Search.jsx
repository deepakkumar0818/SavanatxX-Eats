'use client';

import './Search.css'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import axios from 'axios'
import { API_URL } from '../../config'
import { categoryLabel } from '../../../utils/category'
import { rupees } from '../../../utils/money'

const day = (date) => new Date(date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' })
const code = (id) => `#${id.slice(-8).toUpperCase()}`

const GROUPS = [
  { key: 'dishes', title: 'Dishes', show: (x) => [x.name, `${categoryLabel(x.category)} · ${rupees(x.price)}`, x.status.replaceAll('_', ' '), `/admin/list?search=${encodeURIComponent(x.name)}`] },
  { key: 'orders', title: 'Delivery orders', show: (x) => [`${code(x._id)} · ${x.name}`, `${day(x.date)} · ${rupees(x.amount)} · ${x.phone}`, x.status, `/admin/orders?find=${x._id}`] },
  // Finished table orders have no page of their own, so they are shown without a link
  { key: 'tableOrders', title: 'Table orders', show: (x) => [`${code(x._id)} · Table ${x.tableNumber}`, `${day(x.date)} · ${rupees(x.total)}`, x.status, ['New', 'Cooking', 'Ready'].includes(x.status) && '/admin/kitchen'] },
  { key: 'tables', title: 'Tables', show: (x) => [`Table ${x.tableNumber}${x.tableName && ` · ${x.tableName}`}`, `${x.capacity} seats`, x.status, `/admin/tables?find=${x._id}`] },
  { key: 'bookings', title: 'Bookings', show: (x) => [x.name, `${day(x.date)}, ${x.time} · ${x.guests} guests${x.tableNumber && ` · Table ${x.tableNumber}`} · ${x.phone}`, x.status, `/admin/bookings?find=${x._id}`] },
]

const Search = ({ text }) => {
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')
  const router = useRouter()

  useEffect(() => {
    if (!text) return undefined
    const stop = new AbortController()
    axios.get(`${API_URL}/api/admin/search`, { params: { q: text }, signal: stop.signal })
      .then(({ data }) => (data.success ? setResult(data) : setError(data.message)))
      .catch((e) => !axios.isCancel(e) && setError('Search did not work. Check the connection and try again.'))
    return () => stop.abort()
  }, [text])

  const submit = (e) => {
    e.preventDefault()
    const next = new FormData(e.currentTarget).get('q').trim()
    if (next) router.push(`/admin/search?q=${encodeURIComponent(next)}`)
  }

  const found = result ? GROUPS.filter(({ key }) => result[key].length) : []

  return (
    <div className='search-page'>
      <h1>Search</h1>
      <form role='search' onSubmit={submit}>
        <input type='search' name='q' defaultValue={text} maxLength={60} aria-label='Search'
          placeholder='Dish, customer name, phone, order number or table' />
        <button className='btn btn-primary'>Search</button>
      </form>
      {error && <p role='alert'>{error}</p>}
      {text && !result && !error && <p role='status'>Searching…</p>}
      {result && found.length === 0 && <p role='status'>Nothing found for “{text}”.</p>}
      {found.map(({ key, title, show }) => (
        <section key={key}>
          <h2>{title}</h2>
          <ul>
            {result[key].map((item) => {
              const [name, details, status, href] = show(item)
              const row = <><b>{name}</b><span>{details}</span><em>{status}</em></>
              return <li key={item._id}>{href ? <Link href={href}>{row}</Link> : <div>{row}</div>}</li>
            })}
          </ul>
          {result[key].length === 10 && <small>Showing the first 10. Type more to narrow it down.</small>}
        </section>
      ))}
    </div>
  )
}

export default Search
