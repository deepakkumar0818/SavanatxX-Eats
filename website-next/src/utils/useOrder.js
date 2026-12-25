import { useContext, useEffect, useState } from 'react';
import axios from 'axios';
import { StoreContext } from '../context/storeContext.js';

const FINISHED = ['Delivered', 'Payment Failed', 'Cancelled'];

/** One of the customer's own orders, refreshed every 20 seconds until it is delivered. */
export const useOrder = (orderId) => {
  const { url, token, authReady } = useContext(StoreContext);
  const [state, setState] = useState({ order: null, error: '' });
  const finished = FINISHED.includes(state.order?.status);

  useEffect(() => {
    if (!token || finished) return undefined;
    let current = true;
    const load = async () => {
      try {
        const { data } = await axios.get(`${url}/api/order/mine/${orderId}`, { headers: { token } });
        if (current) setState((old) => (data.success ? { order: data.order, error: '' } : { ...old, error: data.message }));
      } catch {
        if (current) setState((old) => ({ ...old, error: 'Could not reach the kitchen. Trying again…' }));
      }
    };
    load();
    const timer = setInterval(load, 20000);
    return () => {
      current = false;
      clearInterval(timer);
    };
  }, [url, token, orderId, finished]);

  return { ...state, signedOut: authReady && !token };
};
