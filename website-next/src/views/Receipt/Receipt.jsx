'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import axios from 'axios';
import { toast } from 'react-toastify';
import './Receipt.css';
import { API_URL } from '../../utils/api';
import BillLines from '../../components/BillLines';

const money = (n) => `₹${Number(n).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
const PAID_BY = { cash: 'in cash', upi: 'by UPI', card: 'by card', aggregator: 'by the delivery app' };

const Stars = ({ name, label, value, onChange, small }) => (
  <fieldset className={small ? 'small' : ''}>
    <legend>{label}</legend>
    <div className='stars'>
      {[1, 2, 3, 4, 5].map((n) => (
        <label key={n} className={n <= value ? 'on' : ''}>
          <input type='radio' name={name} value={n} checked={value === n} onChange={() => onChange(n)} />
          <span aria-hidden='true'>★</span>
          <span className='sr'>{n} of 5</span>
        </label>
      ))}
    </div>
  </fieldset>
);

const Receipt = () => {
  const { receiptToken } = useParams();
  const [table, setTable] = useState('');
  const [receipt, setReceipt] = useState(null);
  const [error, setError] = useState('');
  const [stars, setStars] = useState(0);
  const [food, setFood] = useState(0);
  const [service, setService] = useState(0);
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
      const { data } = await axios.post(`${API_URL}/api/dine/rate`, { receiptToken, rating: stars, comment, foodRating: food || undefined, serviceRating: service || undefined });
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
        <h1>{receipt.status === 'paid' ? 'Paid. Thank you!' : receipt.status === 'void' ? 'This order was cancelled' : receipt.tableNumber ? `Table ${receipt.tableNumber}` : `Order ${receipt.orderNumber}`}</h1>
        <p className='receipt-meta'>
          {receipt.tableNumber ? `Table ${receipt.tableNumber}` : `Order ${receipt.orderNumber}`}
          {receipt.paidAt && ` · ${new Date(receipt.paidAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}`}
        </p>
        {receipt.invoiceNumber && (
          <div className='receipt-shop'>
            <p><strong>{receipt.invoiceDetails.gstin ? 'Tax invoice' : 'Invoice'} {receipt.invoiceNumber}</strong></p>
            {[receipt.invoiceDetails.name, receipt.invoiceDetails.address, receipt.invoiceDetails.gstin && `GSTIN ${receipt.invoiceDetails.gstin}`, receipt.invoiceDetails.fssai && `FSSAI ${receipt.invoiceDetails.fssai}`]
              .filter(Boolean).map((text) => <p key={text}>{text}</p>)}
          </div>
        )}
        {receipt.orders.flatMap((order) =>
          order.items.map((item, index) => (
            <div className='receipt-line' key={order._id + index}>
              <span>{item.quantity} × {item.name}{item.options && ` (${item.options})`}</span>
              <span>{money(item.price * item.quantity)}</span>
            </div>
          )))}
        <BillLines bill={receipt} line='receipt-line small' />
        <div className='receipt-line total'><span>Total</span><span>{money(receipt.total)}</span></div>
        {receipt.payments.map((payment, index) => (
          <div className='receipt-line small' key={index}>
            <span>Paid {PAID_BY[payment.method] || 'online'}{payment.tip > 0 && ` (+ ${money(payment.tip)} tip)`}</span>
            <span>{money(payment.amount + payment.tip)}</span>
          </div>
        ))}
        {receipt.refunded > 0 && <div className='receipt-line small'><span>Given back</span><span>−{money(receipt.refunded)}</span></div>}
        {receipt.status === 'open' && receipt.remaining > 0 && (
          <div className='receipt-line total'><span>Left to pay</span><span>{money(receipt.remaining)}</span></div>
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
          <Stars name='stars' label='How was your visit?' value={stars} onChange={setStars} />
          {stars > 0 && (
            <>
              <Stars small name='food' label='Food' value={food} onChange={setFood} />
              <Stars small name='service' label='Service' value={service} onChange={setService} />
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
