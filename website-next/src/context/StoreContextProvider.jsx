'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import { StoreContext } from './storeContext.js';
import { API_URL } from '../utils/api';

const url = API_URL;
const NO_CHECKOUT = { couponCode: '', usePoints: false, note: '' };

const isAuthRejectedMessage = (message) =>
  typeof message === 'string' &&
  /log in again|invalid token|session expired|not authorized|authentication failed/i.test(message);

/** Reads a saved value. Damaged or missing values give the fallback. */
const readSaved = (storage, key, fallback) => {
  try {
    return JSON.parse(storage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
};

const StoreContextProvider = ({ children, initialFoodList = [], offers }) => {
  const [cartItems, setCartItem] = useState({});
  const [token, setToken] = useState('');
  /** False until we know whether the visitor is signed in and what is in the cart. */
  const [authReady, setAuthReady] = useState(false);
  const [showLogin, setShowLogin] = useState(false);
  const [food_list, setFoodList] = useState(initialFoodList);
  const [foodStatus, setFoodStatus] = useState(initialFoodList.length ? 'ready' : 'loading'); // 'loading' | 'ready' | 'error'
  const [favourites, setFavourites] = useState([]);
  const [userInfo, setUserInfo] = useState(null);
  /** Coupon, points and note, kept from the cart to the checkout */
  const [checkout, setCheckoutState] = useState(NO_CHECKOUT);

  const signOut = useCallback(() => {
    localStorage.removeItem('token');
    localStorage.removeItem('guestCart');
    sessionStorage.removeItem('checkout');
    setToken('');
    setCartItem({});
    setUserInfo(null);
    setCheckoutState(NO_CHECKOUT);
  }, []);

  /** Dishes picked before signing in are added to the cart saved in the account. */
  const signIn = async (newToken) => {
    const picked = Object.fromEntries(Object.entries(cartItems).filter(([, quantity]) => quantity > 0));
    if (Object.keys(picked).length) {
      try {
        await axios.post(`${url}/api/cart/merge`, { items: picked }, { headers: { token: newToken } });
      } catch (error) {
        console.warn('Could not keep the cart:', error.message);
      }
    }
    localStorage.removeItem('guestCart');
    localStorage.setItem('token', newToken);
    setToken(newToken);
  };

  const setCheckout = useCallback((changes) => {
    setCheckoutState((current) => {
      const next = { ...current, ...changes };
      sessionStorage.setItem('checkout', JSON.stringify(next));
      return next;
    });
  }, []);

  /** After an order: the server has emptied the cart, so empty it here too. */
  const finishCheckout = useCallback(() => {
    sessionStorage.removeItem('checkout');
    setCheckoutState(NO_CHECKOUT);
    setCartItem({});
  }, []);

  const isFavourite = (itemId) => favourites.includes(itemId);

  const toggleFavourite = (itemId) => {
    const next = isFavourite(itemId) ? favourites.filter((id) => id !== itemId) : [...favourites, itemId];
    setFavourites(next);
    localStorage.setItem('favourites', JSON.stringify(next));
  };

  const clearFavourites = () => {
    setFavourites([]);
    localStorage.removeItem('favourites');
  };

  const saveCart = async (action, body) => {
    if (!token) return;
    try {
      await axios.post(`${url}/api/cart/${action}`, body, { headers: { token } });
    } catch (error) {
      console.warn('Could not save the cart:', error.message);
    }
  };

  const changeQuantity = (itemId, change) =>
    setCartItem((prev) => ({ ...prev, [itemId]: Math.max((prev?.[itemId] || 0) + change, 0) }));

  const addToCart = (itemId) => {
    changeQuantity(itemId, 1);
    return saveCart('add', { itemId });
  };

  const removeFromCart = (itemId) => {
    changeQuantity(itemId, -1);
    return saveCart('remove', { itemId });
  };

  const deleteFromCart = (itemId) => {
    setCartItem((prev) => ({ ...prev, [itemId]: 0 }));
    return saveCart('delete', { itemId });
  };

  /** Add several dishes at once: [{ id, quantity }] */
  const addManyToCart = (items) => {
    for (const { id, quantity } of items) changeQuantity(id, quantity);
    return saveCart('merge', { items: Object.fromEntries(items.map(({ id, quantity }) => [id, quantity])) });
  };

  const getTotalcartAmount = () =>
    food_list.reduce((sum, { _id, price }) => sum + price * Math.max(cartItems[_id] || 0, 0), 0);

  const cartCount = useMemo(
    () => Object.values(cartItems).reduce((sum, quantity) => sum + Math.max(quantity, 0), 0),
    [cartItems]
  );

  const fetchFoodList = async () => {
    // Keep showing the menu we already have while refreshing it
    if (food_list.length === 0) setFoodStatus('loading');
    try {
      const { data } = await axios.get(`${url}/api/food/list`);
      if (data.success === false) throw new Error(data.message);
      setFoodList(data.data || []);
      setFoodStatus('ready');
    } catch (error) {
      if (food_list.length === 0) setFoodStatus('error');
      console.warn(`[The Coterie House] Could not load the menu: ${error.message}`);
    }
  };

  // What this browser remembers from last time
  useEffect(() => {
    setFavourites(readSaved(localStorage, 'favourites', []));
    setCheckoutState({ ...NO_CHECKOUT, ...readSaved(sessionStorage, 'checkout', {}) });
    fetchFoodList();
    const savedToken = localStorage.getItem('token');
    if (savedToken) {
      setToken(savedToken);
    } else {
      setCartItem(readSaved(localStorage, 'guestCart', {}));
      setAuthReady(true);
    }
  }, []);

  useEffect(() => {
    if (authReady && !token) localStorage.setItem('guestCart', JSON.stringify(cartItems));
  }, [authReady, token, cartItems]);

  // The saved cart and profile of the signed-in customer
  useEffect(() => {
    if (!token) return undefined;
    let current = true;
    const load = async () => {
      try {
        const headers = { token };
        const [cart, profile] = await Promise.all([
          axios.get(`${url}/api/cart/list`, { headers }),
          axios.get(`${url}/api/user/profile`, { headers }),
        ]);
        if (!current) return;
        if ([cart, profile].some(({ data }) => !data.success && isAuthRejectedMessage(data.message))) {
          signOut();
        } else {
          if (cart.data.success) setCartItem(cart.data.cartData || {});
          if (profile.data.success) setUserInfo(profile.data.data);
        }
      } catch (error) {
        console.warn('Could not load your account:', error.message);
      }
      if (current) setAuthReady(true);
    };
    load();
    return () => { current = false; };
  }, [token, signOut]);

  return (
    <StoreContext.Provider
      value={{
        url, offers,
        token, authReady, signIn, signOut, userInfo, setUserInfo, showLogin, setShowLogin,
        food_list, foodStatus, fetchFoodList,
        cartItems, cartCount, addToCart, addManyToCart, removeFromCart, deleteFromCart, getTotalcartAmount,
        checkout, setCheckout, finishCheckout,
        favourites, isFavourite, toggleFavourite, clearFavourites,
      }}
    >
      {children}
    </StoreContext.Provider>
  );
};

export default StoreContextProvider;
