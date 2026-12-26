'use client';

import { useState } from 'react'
import axios from 'axios'
import { toast } from 'react-toastify'
import './Messages.css'
import { API_URL } from '../../config'
import { usePolling } from '../../components/usePolling'
import { Counters, Empty, Skeleton, Tabs } from '../../erp/ui'
import { whatsappLink } from '../../erp/format'

const Messages = () => {
  const { data, offline, refresh } = usePolling(`${API_URL}/api/message/list`, 60000)
  const [showDone, setShowDone] = useState(false)
  const [kind, setKind] = useState('')

  const setStatus = async (id, status) => {
    try {
      const response = await axios.post(`${API_URL}/api/message/status`, { id, status })
      if (!response.data.success) toast.error(response.data.message)
    } catch {
      toast.error('Not saved. Check the connection.')
    }
    refresh()
  }

  if (!data) return offline ? <p role='alert'>Cannot reach the server. Trying again…</p> : <Skeleton />

  const ofKind = data.messages.filter((message) => !kind || (message.type === 'event') === (kind === 'event'))
  const done = ofKind.filter((message) => message.status === 'done')
  const waiting = ofKind.filter((message) => message.status !== 'done')
  const shown = showDone ? done : waiting

  return (
    <div className='messages-page'>
      <h1>Messages</h1>
      <p>From the Contact and Parties & Events pages of your website.</p>
      <Counters value={showDone ? 'done' : 'new'} onChange={(key) => setShowDone(key === 'done')} items={[['new', 'To answer', waiting.length, 'warn'], ['done', 'Answered', done.length, 'good']]} />
      <Tabs tabs={[['', 'All'], ['contact', 'Customer questions'], ['event', 'Events and parties']]} value={kind} onChange={setKind} />
      {offline && <p role='alert'>Not connected. New messages are not showing.</p>}
      {shown.length === 0 && <Empty>{showDone ? 'Nothing here yet.' : 'You have answered everything.'}</Empty>}
      {shown.map((message) => (
        <article key={message._id}>
          <div className='msg-top'>
            <i aria-hidden='true'>{message.name.slice(0, 1).toUpperCase()}</i>
            <h2>{message.name}</h2>
            <span className={message.type}>{message.type === 'event' ? 'Event' : 'Contact'}</span>
            <time dateTime={message.createdAt}>
              {new Date(message.createdAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}
            </time>
          </div>
          <p className='msg-subject'>
            {message.type === 'event'
              ? `${message.subject} on ${new Date(`${message.eventDate}T00:00`).toLocaleDateString('en-IN', { dateStyle: 'long' })} for ${message.guests} guests`
              : message.subject}
          </p>
          {message.message && <p className='msg-text'>{message.message}</p>}
          <p className='msg-contact'>{[message.phone, message.email].filter(Boolean).join(' · ')}</p>
          <div className='msg-actions'>
            {message.phone && <a href={`tel:${message.phone.replace(/[^\d+]/g, '')}`}>Call</a>}
            {whatsappLink(message.phone) && <a href={whatsappLink(message.phone)} target='_blank' rel='noreferrer'>WhatsApp</a>}
            {message.email && <a href={`mailto:${encodeURIComponent(message.email)}?subject=${encodeURIComponent(`Re: ${message.subject}`)}`}>Email</a>}
            <button type='button' onClick={() => setStatus(message._id, showDone ? 'new' : 'done')}>
              {showDone ? 'Move back' : 'Mark as done'}
            </button>
          </div>
        </article>
      ))}
    </div>
  )
}

export default Messages
