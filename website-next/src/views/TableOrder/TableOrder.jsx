'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter, useParams } from 'next/navigation';
import axios from 'axios';
import { toast } from 'react-toastify';
import './TableOrder.css';
import { API_URL } from '../../utils/api';
import { categoryLabel, isSameCategory, uniqueCategories } from '../../utils/category';
import { optimizedImage } from '../../utils/image';
import { loadRazorpay } from '../../utils/razorpay';
import BillLines from '../../components/BillLines';

const REFRESH_MS = 8000;
const SPICE = { none: 'Not spicy', mild: '🌶 Mild', medium: '🌶🌶 Medium', hot: '🌶🌶🌶 Hot' };
const STATUS = {
  New: 'Sent to kitchen',
  Accepted: 'Accepted by the kitchen',
  Cooking: 'Being cooked',
  Ready: 'Ready, coming to you',
  Served: 'Served',
  Cancelled: 'Cancelled',
};
const TIPS = [0, 20, 50, 100];

// randomUUID is missing on plain http pages, which is how phones open a local test site
const newRequestId = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');

const errorText = (error) =>
  error.response?.data?.message || (error.isAxiosError ? 'No connection. Please try again.' : error.message);

const post = async (path, body) => {
  const { data } = await axios.post(`${API_URL}/api/dine${path}`, body);
  if (!data.success) throw new Error(data.message);
  return data;
};

/** Native dialog: traps focus and closes with Escape or a tap outside. */
const Sheet = ({ title, problem, onClose, children }) => {
  const ref = useRef(null);
  useEffect(() => {
    ref.current.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      className='sheet'
      aria-label={title}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && ref.current.close()}
    >
      <div className='sheet-body'>
        <div className='sheet-head'>
          <h2>{title}</h2>
          <button type='button' className='sheet-close' aria-label='Close' onClick={() => ref.current.close()}>✕</button>
        </div>
        {children}
        {problem && <p className='sheet-problem' role='alert'>{problem}</p>}
      </div>
    </dialog>
  );
};

const Stepper = ({ name, count, onChange }) =>
  count ? (
    <div className='stepper'>
      <button type='button' aria-label={`Remove one ${name}`} onClick={() => onChange(count - 1)}>−</button>
      <span aria-live='polite'>{count}</span>
      <button type='button' aria-label={`Add one more ${name}`} onClick={() => onChange(count + 1)}>+</button>
    </div>
  ) : (
    <button type='button' className='add-btn' aria-label={`Add ${name}`} onClick={() => onChange(1)}>ADD</button>
  );

const money = (n) => `₹${Number(n).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
const lineKey = (food, options, note) => JSON.stringify([food._id, options, note]);
const priceOf = (food, options) => food.price + options.reduce((sum, { group, choice }) =>
  sum + (Number(food.options?.find((g) => g.name === group)?.choices.find((c) => c.name === choice)?.price) || 0), 0);

/** Sizes, extras and a wish for one dish. */
const DishSheet = ({ food, onAdd, onClose }) => {
  const [picked, setPicked] = useState({});
  const [note, setNote] = useState('');
  const missing = food.options.find((g) => g.required && !picked[g.name]?.length);
  const options = Object.entries(picked).flatMap(([group, names]) => names.map((choice) => ({ group, choice })));
  const choose = (g, name) => setPicked((all) => {
    const now = all[g.name] || [];
    if (g.max === 1) return { ...all, [g.name]: now.includes(name) && !g.required ? [] : [name] };
    return { ...all, [g.name]: now.includes(name) ? now.filter((n) => n !== name) : now.length < g.max ? [...now, name] : now };
  });
  return (
    <Sheet title={food.name} onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); if (!missing) onAdd(options, note.trim()); }}>
        {food.options.map((g) => (
          <fieldset key={g.name} className='to-options'>
            <legend>{g.name} <small>{g.required ? 'please choose' : g.max > 1 ? `up to ${g.max}` : 'optional'}</small></legend>
            {g.choices.map((c) => (
              <button type='button' key={c.name} aria-pressed={(picked[g.name] || []).includes(c.name)} onClick={() => choose(g, c.name)}>
                {c.name}{Number(c.price) > 0 && ` +${money(c.price)}`}
              </button>
            ))}
          </fieldset>
        ))}
        <label>Anything we should know?<input value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} placeholder='For example: less spicy' /></label>
        <button className='sheet-main' disabled={Boolean(missing)}>{missing ? `Choose ${missing.name}` : `Add · ${money(priceOf(food, options))}`}</button>
      </form>
    </Sheet>
  );
};

const TableOrder = () => {
  const { token } = useParams();
  const router = useRouter();
  const receiptKey = `receipt-${token}`;

  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [offline, setOffline] = useState(false);
  const [category, setCategory] = useState('All');
  const [cart, setCart] = useState([]); // [{ key, id, quantity, options, note }]
  const [choosing, setChoosing] = useState(null);
  const [search, setSearch] = useState('');
  const [vegOnly, setVegOnly] = useState(false);
  const cartKey = `cart-${token}`;
  const [note, setNote] = useState('');
  const [phone, setPhone] = useState('');
  const [sheet, setSheet] = useState(''); // '' | 'cart' | 'bill'
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const [ways, setWays] = useState(1);
  const [tip, setTip] = useState(0);
  const requestId = useRef(newRequestId());
  const loadedCart = useRef(false);

  const refresh = useCallback(async () => {
    try {
      const { data: result } = await axios.get(`${API_URL}/api/dine/table/${encodeURIComponent(token)}`);
      if (!result.success) return setError(result.message);
      setError('');
      setOffline(false);
      setData(result);

      if (result.bill) {
        sessionStorage.setItem(receiptKey, result.bill.receiptToken);
      } else if (sessionStorage.getItem(receiptKey)) {
        // The bill we were looking at has been closed: show its receipt if it was paid
        const receiptToken = sessionStorage.getItem(receiptKey);
        const { data: receipt } = await axios.get(`${API_URL}/api/dine/receipt/${receiptToken}`);
        sessionStorage.removeItem(receiptKey);
        if (receipt.receipt?.status === 'paid') {
          sessionStorage.setItem('receipt-table', token); // for the way back from the receipt
          router.push(`/receipt/${receiptToken}`);
        }
      }
    } catch {
      setOffline(true);
    }
  }, [token, receiptKey, router]);

  useEffect(() => {
    setPhone(localStorage.getItem('guest-phone') || '');
    try {
      const saved = JSON.parse(sessionStorage.getItem(cartKey));
      if (Array.isArray(saved?.cart)) {
        setCart(saved.cart);
        requestId.current = saved.requestId; // the same order sent again after a reload is not a second one
      }
    } catch { /* nothing was kept */ }
  }, [cartKey]);

  useEffect(() => {
    if (cart.length) sessionStorage.setItem(cartKey, JSON.stringify({ cart, requestId: requestId.current }));
    else if (loadedCart.current) sessionStorage.removeItem(cartKey);
    loadedCart.current = true;
  }, [cart, cartKey]);

  useEffect(() => {
    refresh();
    const timer = setInterval(() => !document.hidden && refresh(), REFRESH_MS);
    const onVisible = () => !document.hidden && refresh();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [refresh]);

  const menu = useMemo(() => data?.menu || [], [data]);
  const categories = useMemo(() => uniqueCategories(menu), [menu]);
  const wanted = search.trim().toLowerCase();
  const shown = menu.filter((food) => (category === 'All' || isSameCategory(food.category, category)) && (!vegOnly || food.isVeg === true)
    && (!wanted || `${food.name} ${food.description}`.toLowerCase().includes(wanted)));
  const lines = cart.flatMap((line) => {
    const food = menu.find((dish) => dish._id === line.id);
    return food ? [{ ...line, food, name: food.name, price: priceOf(food, line.options) }] : [];
  });
  const countOf = (food) => cart.filter((line) => line.id === food._id).reduce((sum, line) => sum + line.quantity, 0);
  const cartCount = lines.reduce((sum, line) => sum + line.quantity, 0);
  const cartTotal = lines.reduce((sum, line) => sum + line.quantity * line.price, 0);
  const soldOutInCart = cart.length - lines.length;

  const openSheet = (name) => {
    setProblem('');
    setSheet(name);
  };

  // Toasts would be hidden behind an open sheet, so problems are shown inside it
  const showProblem = (message) => (sheet ? setProblem(message) : toast.error(message));

  const setQuantity = (food, quantity, options = [], wish = '') => {
    const key = lineKey(food, options, wish);
    const now = cart.find((line) => line.key === key)?.quantity ?? 0;
    const limit = Math.min(food.stock ?? 20, 20);
    if (quantity > now && countOf(food) - now + quantity > limit) return showProblem(`Only ${limit} of ${food.name} can be ordered.`);
    setProblem('');
    requestId.current = newRequestId(); // a changed cart is a new order
    setCart((current) => {
      if (quantity <= 0) return current.filter((line) => line.key !== key);
      if (current.some((line) => line.key === key)) return current.map((line) => (line.key === key ? { ...line, quantity } : line));
      return [...current, { key, id: food._id, quantity, options, note: wish }];
    });
  };
  const wishFor = (line, wish) => {
    requestId.current = newRequestId();
    setCart((current) => current.map((x) => (x.key === line.key ? { ...x, note: wish } : x)));
  };

  // The wish may have been typed since the line was added, so lines are found by their key
  const changeLine = (line, quantity) => {
    const limit = Math.min(line.food.stock ?? 20, 20);
    if (quantity > line.quantity && countOf(line.food) + 1 > limit) return showProblem(`Only ${limit} of ${line.name} can be ordered.`);
    setProblem('');
    requestId.current = newRequestId();
    setCart((current) => current.map((x) => (x.key === line.key ? { ...x, quantity } : x)));
  };
  const removeLine = (line) => {
    requestId.current = newRequestId();
    setCart((current) => current.filter((x) => x.key !== line.key));
  };

  const run = async (action) => {
    setBusy(true);
    setProblem('');
    try {
      await action();
    } catch (err) {
      showProblem(errorText(err));
      refresh();
    } finally {
      setBusy(false);
    }
  };

  const placeOrder = (e) => {
    e.preventDefault();
    run(async () => {
      const { order } = await post('/order', {
        token,
        note,
        phone,
        requestId: requestId.current,
        items: lines.map(({ id, quantity, options, note: wish }) => ({ id, quantity, options, note: wish })),
      });
      localStorage.setItem('guest-phone', phone);
      requestId.current = newRequestId();
      setCart([]);
      sessionStorage.removeItem(cartKey);
      setNote('');
      setSheet('');
      toast.success(`Order sent! Ready in about ${order.readyInMinutes} minutes.`);
      await refresh();
      window.scrollTo({ top: 0 });
    });
  };

  const callWaiter = (reason) =>
    run(async () => {
      await post('/call-waiter', { token, reason });
      setSheet('');
      toast.success(reason === 'bill' ? 'We are bringing your bill.' : 'Our staff are on the way.');
      await refresh();
    });

  const pay = () =>
    run(async () => {
      await loadRazorpay();
      const { order, key, tableNumber } = await post('/pay', { token, ways, tip: Number(tip) || 0, phone });
      setSheet(''); // the open sheet would cover the payment window
      const checkout = new window.Razorpay({
        key,
        order_id: order.id,
        amount: order.amount,
        currency: order.currency,
        name: 'The Coterie House',
        description: `Table ${tableNumber}`,
        prefill: { contact: phone },
        theme: { color: '#861919' },
        handler: async (response) => {
          try {
            await post('/pay/verify', response);
            toast.success('Payment received. Thank you!');
            setWays(1);
            setTip(0);
          } catch (err) {
            toast.error(errorText(err), { autoClose: false });
          }
          refresh();
        },
      });
      checkout.on('payment.failed', () => toast.error('Payment failed. Please try again.'));
      checkout.open();
    });

  if (!data) {
    return (
      <div className='table-order-page message' role='status'>
        <h1>{error ? 'Table not found' : offline ? 'No connection' : 'Loading menu…'}</h1>
        {error && <p>{error}</p>}
        {offline && <p>Trying again. Our staff can also take your order.</p>}
      </div>
    );
  }

  const { table, bill, waiterCalled } = data;
  const share = bill ? (ways === 1 ? bill.remaining : Math.min(Math.ceil(bill.total / ways), bill.remaining)) : 0;
  const payable = share + (Number(tip) || 0);

  return (
    <div className='table-order-page'>
      <header className='to-header'>
        <div className='to-brand'>
          <img src='/logo.png' alt='The Coterie House' width='92' height='56' />
          <h1>Table {table.number}</h1>
        </div>
        <div className='to-actions'>
          <button type='button' onClick={() => callWaiter('help')} disabled={busy || waiterCalled}>
            {waiterCalled ? '✓ Waiter called' : '🔔 Call waiter'}
          </button>
          {bill && bill.remaining > 0 && (
            <button type='button' className='pay' onClick={() => openSheet('bill')}>Bill {money(bill.remaining)}</button>
          )}
        </div>
      </header>

      {(offline || error) && <p className='to-warning' role='status'>{error || 'No connection. Trying again…'}</p>}

      {bill && (
        <section className='to-orders' aria-label='Your orders'>
          {bill.orders.map((order) => (
            <div key={order._id} className={`to-order ${order.status.toLowerCase()}`}>
              <strong>{STATUS[order.status]}</strong>
              {['New', 'Accepted', 'Cooking'].includes(order.status) && <span> · about {order.readyInMinutes} min from order</span>}
              <p>{order.items.map((item) => `${item.quantity} × ${item.name}${item.options ? ` (${item.options})` : ''}`).join(', ')}</p>
            </div>
          ))}
        </section>
      )}

      <nav className='to-tabs' aria-label='Menu categories'>
        {['All', ...categories].map((name) => (
          <button type='button' key={name} aria-pressed={category === name} onClick={() => setCategory(name)}>
            {name === 'All' ? 'All' : categoryLabel(name)}
          </button>
        ))}
      </nav>

      <div className='to-find'>
        <input type='search' aria-label='Search the menu' placeholder='Search the menu' value={search} onChange={(e) => setSearch(e.target.value)} />
        <button type='button' aria-pressed={vegOnly} onClick={() => setVegOnly(!vegOnly)}>Veg only</button>
      </div>
      {menu.length > 0 && !shown.length && <p className='to-none'>No dish found.</p>}

      <ul className='to-menu'>
        {shown.map((food) => (
          <li key={food._id}>
            <div className='to-info'>
              <h2>{food.name}</h2>
              <p className='to-price'>{money(food.price)}</p>
              <p className='to-desc'>{food.description}</p>
              <p className='to-tags'>
                {food.spice && <span className={`spice-${food.spice}`}>{SPICE[food.spice]}</span>}
                {food.stock !== null && food.stock <= 5 && <span className='few'>Only {food.stock} left</span>}
              </p>
              <p className='to-allergens'>
                {food.allergens?.length
                  ? <>Contains: <strong>{food.allergens.join(', ')}</strong></>
                  : 'Allergens not listed. Ask our staff.'}
              </p>
            </div>
            <div className='to-photo'>
              <img src={optimizedImage(food.image, 300)} alt='' loading='lazy' decoding='async' />
              {food.options?.length > 0
                ? <button type='button' className='add-btn' aria-label={`Add ${food.name}`} onClick={() => setChoosing(food)}>ADD{countOf(food) > 0 && ` (${countOf(food)})`}</button>
                : <Stepper name={food.name} count={countOf(food)} onChange={(n) => { const line = lines.find((x) => x.id === food._id); if (!line) setQuantity(food, n); else if (n > 0) changeLine(line, n); else removeLine(line); }} />}
            </div>
          </li>
        ))}
      </ul>
      {menu.length === 0 && <p className='to-empty'>Nothing is available right now. Please ask our staff.</p>}

      {cartCount > 0 && (
        <button type='button' className='to-cartbar' onClick={() => openSheet('cart')}>
          <span>{cartCount} {cartCount === 1 ? 'dish' : 'dishes'} · {money(cartTotal)}</span>
          <strong>View order →</strong>
        </button>
      )}

      {choosing && (
        <DishSheet
          food={choosing}
          onClose={() => setChoosing(null)}
          onAdd={(options, wish) => {
            setQuantity(choosing, (cart.find((x) => x.key === lineKey(choosing, options, wish))?.quantity ?? 0) + 1, options, wish);
            setChoosing(null);
          }}
        />
      )}

      {sheet === 'cart' && (
        <Sheet title={`Order for Table ${table.number}`} problem={problem} onClose={() => setSheet('')}>
          <form onSubmit={placeOrder}>
            {soldOutInCart > 0 && <p className='to-warning'>A dish you picked just sold out and was removed.</p>}
            {lines.length === 0 && <p>Your order is empty.</p>}
            {lines.map((line) => (
              <div key={line.key} className='sheet-line'>
                <span>
                  {line.name}
                  <small>{[...line.options.map((o) => o.choice), money(line.price * line.quantity)].join(' · ')}</small>
                  <input className='line-note' aria-label={`Wish for ${line.name}`} placeholder='Wish for this dish' maxLength={200} value={line.note} onChange={(e) => wishFor(line, e.target.value)} />
                </span>
                <Stepper name={line.name} count={line.quantity} onChange={(n) => (n > 0 ? changeLine(line, n) : removeLine(line))} />
              </div>
            ))}
            <label>
              Note for the kitchen
              <textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} rows={2} placeholder='For example: no onions' />
            </label>
            <label>
              WhatsApp number (optional)
              <input type='tel' autoComplete='tel' value={phone} onChange={(e) => setPhone(e.target.value)} placeholder='98765 43210' />
              <small>Used for your order confirmation, receipt and one question about your meal.</small>
            </label>
            <button type='submit' className='sheet-main' disabled={busy || lines.length === 0}>
              {busy ? 'Sending…' : `Send to kitchen · ${money(cartTotal)}`}
            </button>
          </form>
        </Sheet>
      )}

      {sheet === 'bill' && bill && (
        <Sheet title={`Bill for Table ${table.number}`} problem={problem} onClose={() => setSheet('')}>
          {bill.orders.filter((o) => o.status !== 'Cancelled').flatMap((order) =>
            order.items.map((item, index) => (
              <div key={order._id + index} className='sheet-line'>
                <span>{item.quantity} × {item.name}{item.options && <small>{item.options}</small>}</span>
                <span>{money(item.price * item.quantity)}</span>
              </div>
            )))}
          <BillLines bill={bill} line='sheet-line' />
          <div className='sheet-line total'><span>Total</span><span>{money(bill.total)}</span></div>
          {bill.paid > 0 && (
            <>
              <div className='sheet-line'><span>Already paid</span><span>−{money(bill.paid)}</span></div>
              <div className='sheet-line total'><span>Left to pay</span><span>{money(bill.remaining)}</span></div>
            </>
          )}
          <div className='sheet-row'>
            <span>Split equally</span>
            <div className='stepper'>
              <button type='button' aria-label='Fewer people' disabled={ways <= 1} onClick={() => setWays(ways - 1)}>−</button>
              <span aria-live='polite'>{ways}</span>
              <button type='button' aria-label='More people' disabled={ways >= 20} onClick={() => setWays(ways + 1)}>+</button>
            </div>
          </div>
          <div className='sheet-row'>
            <span>Tip</span>
            <div className='tips'>
              {TIPS.map((value) => (
                <button type='button' key={value} aria-pressed={Number(tip) === value} onClick={() => setTip(value)}>
                  {value ? `₹${value}` : 'None'}
                </button>
              ))}
              <input type='number' min='0' inputMode='numeric' aria-label='Other tip amount' value={tip || ''} placeholder='Other' onChange={(e) => setTip(e.target.value)} />
            </div>
          </div>
          <button type='button' className='sheet-main' onClick={pay} disabled={busy || payable <= 0}>
            {busy ? 'Please wait…' : `Pay ${money(payable)}${ways > 1 ? ' (your share)' : ''}`}
          </button>
          <p className='sheet-hint'>UPI or card, on this phone.</p>
          <button type='button' className='sheet-second' onClick={() => callWaiter('bill')} disabled={busy || waiterCalled}>
            {waiterCalled ? '✓ Our staff are coming' : 'Pay in cash: ask for the bill'}
          </button>
        </Sheet>
      )}
    </div>
  );
};

export default TableOrder;
