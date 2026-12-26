'use client';

import { useState } from 'react'
import Link from 'next/link';
import axios from 'axios'
import { toast } from 'react-toastify'
import './Dashboard.css'
import { API_URL } from '../../config'
import { usePolling } from '../../components/usePolling'
import { ask } from '../../erp/ui'

const LOW_STOCK = 5
const rupees = (value) => `₹${Number(value || 0).toLocaleString('en-IN')}`
const time = (date) => new Date(date).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })
const isHidden = (food) => ['out_of_stock', 'unavailable'].includes(food.status)
const isLow = (food) => food.stock !== null && food.stock !== undefined && food.stock <= LOW_STOCK

const StockRow = ({ food, onSave }) => {
  const [stock, setStock] = useState('')
  const restock = (e) => {
    e.preventDefault()
    onSave('/api/food/update', { id: food._id, stock: Number(stock) }, `${food.name}: ${stock} in stock`)
    setStock('')
  }
  return (
    <li className={isHidden(food) ? 'hidden' : isLow(food) ? 'low' : ''}>
      <div>
        <strong>{food.name}</strong>
        <span>
          {isHidden(food) ? 'Hidden from menu' : isLow(food) ? 'Running low' : 'On the menu'}
          {' · '}{food.stock ?? 'not counted'}{food.stock !== null && food.stock !== undefined && ' left'}
        </span>
      </div>
      <form onSubmit={restock}>
        <input type='number' min='0' step='1' required placeholder='Stock' aria-label={`New stock for ${food.name}`}
          value={stock} onChange={(e) => setStock(e.target.value)} />
        <button>Set</button>
      </form>
      {isHidden(food) ? (
        <button type='button' onClick={() => onSave('/api/food/status', { id: food._id, status: 'available' }, `${food.name} is on the menu`)}>Show</button>
      ) : (
        <button type='button' className='hide' onClick={() => onSave('/api/food/status', { id: food._id, status: 'out_of_stock' }, `${food.name} is hidden`)}>Hide from menu</button>
      )}
    </li>
  )
}

const Dashboard = () => {
  const { data, offline, refresh } = usePolling(`${API_URL}/api/dine/dashboard`, 30000)
  const [showAll, setShowAll] = useState(false)

  const save = async (path, body, message) => {
    try {
      const response = await axios.post(`${API_URL}${path}`, body)
      if (response.data.success) toast.success(message)
      else toast.error(response.data.message)
    } catch {
      toast.error('Not saved. Check the connection.')
    }
    refresh()
  }

  const takeCash = async (table) => {
    if (await ask({ title: `Table ${table.tableNumber}: ${rupees(table.remaining)} paid in cash?`, yes: 'Yes, paid' })) {
      save('/api/dine/bill/cash', { billId: table.billId }, `Table ${table.tableNumber} is paid`)
    }
  }

  if (!data) return <p role='status'>{offline ? 'Cannot reach the server. Trying again…' : 'Loading dashboard…'}</p>

  const { liveTables, tableCount, calls, today, stock, lowRatings } = data
  const attention = stock.filter((food) => isHidden(food) || isLow(food))
  const shown = showAll ? stock : attention

  return (
    <div className='dashboard-page'>
      <div className='dash-head'>
        <div>
          <h1>Today</h1>
          <p>{offline ? 'Not connected. Showing older numbers.' : 'Updates by itself every 30 seconds'}</p>
        </div>
        <Link href='/admin/kitchen' className='btn btn-primary'>Open kitchen screen</Link>
      </div>

      {calls.length > 0 && (
        <p className='dash-calls' role='status'>Waiter needed: {calls.map((call) => `Table ${call.tableNumber}`).join(', ')}</p>
      )}

      <dl className='dash-stats'>
        <div><dt>Table sales received</dt><dd>{rupees(today.total)}</dd><small>+ {rupees(today.tips)} tips</small></div>
        <div><dt>Table orders</dt><dd>{today.orders}</dd></div>
        <div><dt>Tables in use</dt><dd>{liveTables.length} <small>of {tableCount}</small></dd></div>
        <div><dt>Delivery sales</dt><dd>{rupees(today.deliveryTotal)}</dd><small>{today.deliveryOrders} orders</small></div>
      </dl>

      <div className='dash-grid'>
        <section>
          <h2>Live tables</h2>
          {liveTables.length === 0 && <p className='dash-none'>No open tables right now.</p>}
          {liveTables.map((table) => (
            <article key={table.billId}>
              <div className='dash-row'>
                <h3>Table {table.tableNumber}</h3>
                <span>since {time(table.since)}</span>
                <strong>{rupees(table.remaining)}{table.paid > 0 && ` left of ${rupees(table.total)}`}</strong>
              </div>
              {table.orders.map((order) => (
                <p key={order._id} className={order.status === 'Cancelled' ? 'cancelled' : ''}>
                  <span className={`dash-status ${order.status.toLowerCase()}`}>{order.status}</span>{' '}
                  {order.items.map((item) => `${item.quantity} × ${item.name}`).join(', ')}
                  {order.note && <em> “{order.note}”</em>}
                </p>
              ))}
              <button type='button' onClick={() => takeCash(table)}>Paid in cash</button>
            </article>
          ))}
        </section>

        <section>
          <div className='dash-row'>
            <h2>Stock</h2>
            <button type='button' onClick={() => setShowAll(!showAll)}>{showAll ? 'Show low only' : `Show all ${stock.length}`}</button>
          </div>
          {shown.length === 0 && <p className='dash-none'>Nothing is running low.</p>}
          <ul className='dash-stock'>{shown.map((food) => <StockRow key={food._id} food={food} onSave={save} />)}</ul>

          <h2>Low ratings</h2>
          {lowRatings.length === 0 && <p className='dash-none'>No ratings of 1 to 3.</p>}
          {lowRatings.map((bill) => (
            <p key={bill._id} className='dash-rating'>
              <strong>{bill.rating}/5 · Table {bill.tableNumber}</strong>{' '}
              <span>{new Date(bill.ratedAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</span><br />
              {bill.comment || 'No comment'}
            </p>
          ))}
        </section>
      </div>
    </div>
  )
}

export default Dashboard
