'use client';

import { useCallback, useEffect, useState } from 'react'
import axios from 'axios'
import QRCode from 'qrcode'
import { toast } from 'react-toastify'
import './QrCodes.css'
import { ask, Empty, Skeleton } from '../../erp/ui'
import { API_URL, STORE_URL, onlyThisComputer } from '../../config'

const KEY = 'qr-store-url'

const QrCodes = () => {
  const [tables, setTables] = useState(null)
  const [codes, setCodes] = useState({})
  const [address, setAddress] = useState(() => {
    const saved = localStorage.getItem(KEY)
    return saved && !onlyThisComputer(saved) ? saved : STORE_URL
  })

  const base = address.trim().replace(/\/+$/, '')
  const unreachable = onlyThisComputer(base)
  const valid = /^https?:\/\/[^\s/]+/.test(base) && !unreachable
  const local = /^https?:\/\/(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(base)

  const load = useCallback(async () => {
    try {
      const { data } = await axios.get(`${API_URL}/api/dine/qr`)
      if (data.success) setTables(data.tables)
      else toast.error(data.message)
    } catch {
      toast.error('Could not load the tables')
    }
  }, [])

  useEffect(() => { load() }, [load])

  useEffect(() => {
    if (!tables || !valid) return setCodes({})
    localStorage.setItem(KEY, base)
    let current = true
    Promise.all(tables.map(async (table) => {
      const link = `${base}/t/${table.qrToken}`
      return [table._id, { link, image: await QRCode.toDataURL(link, { width: 600, margin: 2, errorCorrectionLevel: 'M' }) }]
    })).then((entries) => current && setCodes(Object.fromEntries(entries)))
    return () => { current = false }
  }, [tables, base, valid])

  const reset = async (table) => {
    if (!(await ask({ title: `Make a new QR for Table ${table.tableNumber}?`, text: 'The printed one stops working at once.', yes: 'Make a new one', danger: true }))) return
    try {
      const { data } = await axios.post(`${API_URL}/api/dine/qr/reset`, { tableId: table._id })
      if (data.success) toast.success(`Print the new QR for Table ${table.tableNumber}`)
      else toast.error(data.message)
    } catch {
      toast.error('Could not make a new QR')
    }
    load()
  }

  /** Sends the picture through the phone's own share menu. Where there is none, the link is copied. */
  const share = async (table, code) => {
    const title = `Table ${table.tableNumber}`
    try {
      const file = new File([await (await fetch(code.image)).blob()], `table-${table.tableNumber}.png`, { type: 'image/png' })
      if (navigator.canShare?.({ files: [file] })) return await navigator.share({ title, files: [file] })
      if (navigator.share) return await navigator.share({ title, url: code.link })
      await navigator.clipboard.writeText(code.link)
      toast.success(`Link of Table ${table.tableNumber} copied`)
    } catch (error) {
      if (error.name !== 'AbortError') toast.error('Sharing did not work here. Use Download.')
    }
  }

  return (
    <div className='qr-page'>
      <div className='qr-controls'>
        <h1>Table QR codes</h1>
        <label>Address of your customer website
          <input type='url' value={address} onChange={(e) => setAddress(e.target.value)} />
        </label>
        {!valid && <p role='alert'>{unreachable ? 'A phone cannot open this address, it only works on this computer. Enter the live website address.' : 'Enter a full address starting with https://'}</p>}
        {valid && local && (
          <p role='alert'>This is a test address. It only works on phones on the same Wi-Fi. Enter the live website address before printing.</p>
        )}
        <button type='button' className='btn btn-primary' disabled={!valid || !tables?.length} onClick={() => window.print()}>Print all</button>
      </div>

      {!tables && <Skeleton />}
      {tables?.length === 0 && <Empty>Add your tables in Manage tables first.</Empty>}
      <div className='qr-grid'>
        {tables?.map((table) => {
          const code = codes[table._id]
          return (
            <article key={table._id}>
              <h2>Table {table.tableNumber}</h2>
              {code && <img src={code.image} alt={`QR code for table ${table.tableNumber}`} width='600' height='600' />}
              <p>Scan to see the menu, order and pay</p>
              <div className='qr-actions'>
                {code && <a href={code.link} target='_blank' rel='noreferrer'>Open</a>}
                {code && <a href={code.image} download={`table-${table.tableNumber}.png`}>Download</a>}
                {code && <button type='button' onClick={() => share(table, code)}>Share</button>}
                <button type='button' className='qr-new' onClick={() => reset(table)}>New QR</button>
              </div>
            </article>
          )
        })}
      </div>
    </div>
  )
}

export default QrCodes
