import { useContext, useEffect, useState } from 'react';
import axios from 'axios';
import { StoreContext } from '../context/storeContext.js';

/** What the cart costs, worked out by the server. `busy` is true while a newer total is on its way. */
export const useQuote = () => {
  const { url, token, authReady, cartItems, food_list, checkout } = useContext(StoreContext);
  const [result, setResult] = useState({ key: '', quote: null, error: '' });

  const items = food_list
    .filter(({ _id }) => cartItems[_id] > 0)
    .map(({ _id }) => ({ _id, quantity: cartItems[_id] }));
  const { couponCode, usePoints } = checkout;
  const request = JSON.stringify({ items, couponCode, usePoints });
  const key = `${token}${request}`;
  const ready = authReady && items.length > 0;

  useEffect(() => {
    if (!ready) return undefined;
    const abort = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const { data } = await axios.post(`${url}/api/order/quote`, JSON.parse(request), {
          headers: token ? { token } : {},
          signal: abort.signal,
        });
        setResult({ key, quote: data.quote ?? null, error: data.success ? '' : data.message });
      } catch {
        if (!abort.signal.aborted) {
          setResult({ key, quote: null, error: 'Could not work out the total. Please check your connection.' });
        }
      }
    }, 200);
    return () => {
      clearTimeout(timer);
      abort.abort();
    };
  }, [key, ready, request, token, url]);

  return { items, quote: result.quote, error: result.error, busy: ready && result.key !== key };
};
