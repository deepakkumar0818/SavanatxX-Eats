'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { TIME_SLOTS, localToday } from '../../utils/timeSlots';
import { useHydrated } from '../../utils/useHydrated';

/** Starts a reservation. The booking page opens with these choices and shows the free tables. */
const ReserveBar = () => {
  const [form, setForm] = useState({ date: '', time: '', guests: '2' });
  const today = useHydrated() ? localToday() : undefined;
  const router = useRouter();

  const field = (name) => ({
    name,
    value: form[name],
    onChange: (e) => setForm((current) => ({ ...current, [name]: e.target.value })),
  });

  const submit = (e) => {
    e.preventDefault();
    router.push(`/book-table?${new URLSearchParams(form)}`);
  };

  return (
    <section className='section bleed on-dark h-reserve' aria-labelledby='reserve-title'>
      <div className='wrap'>
        <h2 id='reserve-title'>Reserve Your Table Today!</h2>
        <form onSubmit={submit}>
          <label>Date<input type='date' min={today} required {...field('date')} /></label>
          <label>Time
            <select required {...field('time')}>
              <option value=''>Choose a time</option>
              {TIME_SLOTS.map((slot) => <option key={slot}>{slot}</option>)}
            </select>
          </label>
          <label>Guests
            <select {...field('guests')}>
              {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => <option key={n} value={n}>{n} {n === 1 ? 'guest' : 'guests'}</option>)}
            </select>
          </label>
          <button type='submit' className='ui-btn gold'>Book a Table</button>
        </form>
      </div>
    </section>
  );
};

export default ReserveBar;
