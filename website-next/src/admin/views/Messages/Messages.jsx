'use client';

import { useState } from 'react'
import axios from 'axios'
import { toast } from 'react-toastify'
import './Messages.css'
import { API_URL } from '../../config'
import { usePolling } from '../../components/usePolling'

const Messages = () => {
  const { data, offline, refresh } = usePolling(`${API_URL}/api/message/list`, 60000)
  const [showDone, setShowDone] = useState(false)

  const setStatus = async (id, status) => {
    try {
      const response = await axios.post(`${API_URL}/api/message/status`, { id, status })
      if (!response.data.success) toast.error(response.data.message)
    } catch {
      toast.error('Not saved. Check the connection.')
    }
    refresh()
  }

  if (!data) return <p role='status'>{offline ? 'Cannot reach the server. Trying again…' : 'Loading messages…'}</p>

  const shown = data.messages.filter((message) => (message.status === 'done') === showDone)

  return (
    <div className='messages-page'>
      <h1>Messages</h1>
      <p>From the Contact and Parties & Events pages of your website.</p>
      <div className='msg-tabs'>
        <button type='button' aria-pressed={!showDone} onClick={() => setShowDone(false)}>To answer</button>
        <button type='button' aria-pressed={showDone} onClick={() => setShowDone(true)}>Done</button>
      </div>
      {offline && <p role='alert'>Not connected. New messages are not showing.</p>}
      {shown.length === 0 && <p>{showDone ? 'Nothing here yet.' : 'You have answered everything.'}</p>}
      {shown.map((message) => (
        <article key={message._id}>
          <div className='msg-top'>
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
          <div className='msg-actions'>
            {message.phone && <a href={`tel:${message.phone.replace(/[^\d+]/g, '')}`}>Call {message.phone}</a>}
            {message.email && <a href={`mailto:${encodeURIComponent(message.email)}`}>{message.email}</a>}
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
