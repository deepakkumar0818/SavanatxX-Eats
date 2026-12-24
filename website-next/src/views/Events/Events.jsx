'use client';

import { useState } from 'react';
import axios from 'axios';
import './Events.css';
import { EVENT_TYPES } from '../../content/events';
import EventCards from '../../components/home/EventCards';
import { localToday } from '../../utils/timeSlots';
import PageTop from '../Pages/PageTop';
import { useHydrated } from '../../utils/useHydrated';
import { API_URL } from '../../utils/api';
import { restaurant, telLink } from '../../config/restaurant';

const OCCASIONS = [...EVENT_TYPES.map(({ name }) => name), 'Other'];
const EMPTY = { name: '', phone: '', email: '', subject: OCCASIONS[0], eventDate: '', guests: '', message: '' };

/** `type` preselects the kind of event, see content/events.js. */
const Events = ({ type }) => {
  const today = useHydrated() ? localToday() : undefined;
  const [form, setForm] = useState({ ...EMPTY, subject: type });
  const [status, setStatus] = useState('idle'); // 'idle' | 'sending' | 'sent'
  const [error, setError] = useState('');

  const field = (name) => ({
    name,
    value: form[name],
    onChange: (e) => setForm((current) => ({ ...current, [name]: e.target.value })),
  });

  const send = async (e) => {
    e.preventDefault();
    setStatus('sending');
    setError('');
    try {
      const { data } = await axios.post(`${API_URL}/api/message/add`, { ...form, type: 'event' });
      if (data.success) return setStatus('sent');
      setError(data.message);
    } catch {
      setError('Could not send. Please try again or call us.');
    }
    setStatus('idle');
  };

  return (
    <div className='events-page'>
      <PageTop title='Events & Celebrations' text='Planning something special? Tell us the date and the number of guests, and we will help with the table and the menu.'>
        <a href='#enquiry' className='ui-btn gold'>Book Your Event</a>
      </PageTop>

      <section className='section'><EventCards /></section>

      <div id='enquiry' />
      {status === 'sent' ? (
        <section className='events-card' role='status'>
          <h2>Thank you, {form.name}!</h2>
          <p>We have your enquiry and will contact you to plan the details. Your date is not booked until we confirm it.</p>
          <button type='button' onClick={() => { setForm(EMPTY); setStatus('idle'); }}>Send another enquiry</button>
        </section>
      ) : (
        <form className='events-card' onSubmit={send}>
          <h2>Tell us about your event</h2>
          <div className='events-fields'>
            <label>Occasion
              <select {...field('subject')}>{OCCASIONS.map((name) => <option key={name}>{name}</option>)}</select>
            </label>
            <label>Date
              <input type='date' min={today} required {...field('eventDate')} />
            </label>
            <label>Number of guests
              <input type='number' min='1' max='1000' required {...field('guests')} />
            </label>
            <label>Your name
              <input autoComplete='name' required {...field('name')} />
            </label>
            <label>Phone
              <input type='tel' autoComplete='tel' required {...field('phone')} />
            </label>
            <label>Email (optional)
              <input type='email' autoComplete='email' {...field('email')} />
            </label>
            <label className='wide'>Anything else we should know? (optional)
              <textarea rows='4' maxLength='2000' placeholder='Time, favourite dishes, cake, decoration, allergies' {...field('message')} />
            </label>
          </div>
          {error && <p className='events-error' role='alert'>{error}</p>}
          <button disabled={status === 'sending'}>{status === 'sending' ? 'Sending…' : 'Send enquiry'}</button>
          {restaurant.phone && <p>Prefer to talk? Call <a href={telLink}>{restaurant.phone}</a>.</p>}
        </form>
      )}
    </div>
  );
};

export default Events;
