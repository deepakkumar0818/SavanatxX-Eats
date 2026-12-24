'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import axios from 'axios';
import { toast } from 'react-toastify';
import './Receipt.css';
import { API_URL } from '../../utils/api';

const Receipt = () => {
  const { receiptToken } = useParams();
  const [table, setTable] = useState('');
  const [receipt, setReceipt] = useState(null);
  const [error, setError] = useState('');
  const [stars, setStars] = useState(0);
  const [comment, setComment] = useState('');
  const [sending, setSending] = useState(false);

  useEffect(() => {
    setTable(sessionStorage.getItem('receipt-table') || '');
    toast.dismiss(); // this page already says the bill is paid
    axios
      .get(`${API_URL}/api/dine/receipt/${encodeURIComponent(receiptToken)}`)
      .then(({ data }) => (data.success ? setReceipt(data.receipt) : setError(data.message)))
      .catch(() => setError('No connection. Please reload the page.'));
  }, [receiptToken]);

  const rate = async (e) => {
    e.preventDefault();
    setSending(true);
    try {
      const { data } = await axios.post(`${API_URL}/api/dine/rate`, { receiptToken, rating: stars, comment });
      if (data.success) setReceipt((r) => ({ ...r, rating: stars, googleReviewUrl: data.googleReviewUrl }));
      else toast.error(data.message);
    } catch {
      toast.error('Could not send. Please try again.');
    }
    setSending(false);
  };

  if (!receipt) return <div className='receipt-page' role='status'><p>{error || 'Loading receipt…'}</p></div>;

  return (
    <div className='receipt-page'>
      <div className='receipt-card'>
        <img className='receipt-brand' src='/logo.png' alt='The Coterie House' width='148' height='90' />
        <h1>{receipt.status === 'paid' ? 'Paid. Thank you!' : `Table ${receipt.tableNumber}`}</h1>
        <p className='receipt-meta'>
          Table {receipt.tableNumber}
          {receipt.paidAt && ` · ${new Date(receipt.paidAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}`}
        </p>
        {receipt.orders.flatMap((order) =>
          order.items.map((item) => (
            <div className='receipt-line' key={order._id + item.foodId}>
              <span>{item.quantity} × {item.name}</span>
              <span>₹{item.price * item.quantity}</span>
            </div>
          )))}
        <div className='receipt-line total'><span>Total</span><span>₹{receipt.total}</span></div>
        {receipt.payments.map((payment, index) => (
          <div className='receipt-line small' key={index}>
            <span>Paid {payment.method === 'cash' ? 'in cash' : 'online'}{payment.tip > 0 && ` (+ ₹${payment.tip} tip)`}</span>
            <span>₹{payment.amount + payment.tip}</span>
          </div>
        ))}
        {receipt.remaining > 0 && (
          <div className='receipt-line total'><span>Left to pay</span><span>₹{receipt.remaining}</span></div>
        )}
        <button type='button' className='receipt-print' onClick={() => window.print()}>Print or save as PDF</button>
      </div>

      {receipt.status === 'paid' && (receipt.rating ? (
        <div className='receipt-card rate' role='status'>
          <h2>Thank you for your rating!</h2>
          {receipt.rating <= 3 && <p>We are sorry it was not perfect. The owner has been told.</p>}
          {receipt.googleReviewUrl && (
            <a className='rate-send' href={receipt.googleReviewUrl} target='_blank' rel='noreferrer'>Share it on Google</a>
          )}
        </div>
      ) : (
        <form className='receipt-card rate' onSubmit={rate}>
          <fieldset>
            <legend>How was your meal?</legend>
            <div className='stars'>
              {[1, 2, 3, 4, 5].map((value) => (
                <label key={value} className={value <= stars ? 'on' : ''}>
                  <input type='radio' name='stars' value={value} checked={stars === value} onChange={() => setStars(value)} />
                  <span aria-hidden='true'>★</span>
                  <span className='sr'>{value} of 5</span>
                </label>
              ))}
            </div>
          </fieldset>
          {stars > 0 && (
            <>
              <textarea
                aria-label='Comment (optional)'
                placeholder={stars <= 3 ? 'What went wrong? Only the owner sees this.' : 'Anything to add? (optional)'}
                value={comment} maxLength={500} rows={3}
                onChange={(e) => setComment(e.target.value)}
              />
              <button className='rate-send' disabled={sending}>{sending ? 'Sending…' : 'Send'}</button>
            </>
          )}
        </form>
      ))}
      {table && <Link className='receipt-back' href={`/t/${table}`}>Order something else</Link>}
    </div>
  );
};

export default Receipt;
