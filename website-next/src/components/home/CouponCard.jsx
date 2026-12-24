'use client';

import { useEffect, useRef, useState } from 'react';
import { toast } from 'react-toastify';
import Icon from '../Icon/Icon';

/** navigator.clipboard is missing on plain http pages, for example when testing on a phone over Wi-Fi. */
const copyText = async (text) => {
  if (navigator.clipboard) return navigator.clipboard.writeText(text);
  const field = Object.assign(document.createElement('textarea'), { value: text });
  document.body.append(field);
  field.select();
  const copied = document.execCommand('copy');
  field.remove();
  if (!copied) throw new Error('copy failed');
};

const CouponCard = ({ code, title, text }) => {
  const [copied, setCopied] = useState(false);
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);

  const copy = async () => {
    try {
      await copyText(code);
      setCopied(true);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), 2500);
    } catch {
      toast.info(`Your code is ${code}. Enter it in your cart.`);
    }
  };

  return (
    <div className='h-coupon'>
      <h3>{title}</h3>
      <p>{text}</p>
      <button type='button' onClick={copy} aria-label={`Copy code ${code}`}>
        <b>{code}</b>
        <span role='status'><Icon name={copied ? 'check' : 'copy'} size={16} />{copied ? 'Copied' : 'Copy'}</span>
      </button>
    </div>
  );
};

export default CouponCard;
