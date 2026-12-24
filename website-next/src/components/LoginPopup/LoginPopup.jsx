'use client';

import { useState, useContext, useEffect } from 'react';
import './LoginPopup.css';
import { assets } from '../../assets/assets';
import { StoreContext } from '../../context/storeContext.js';
import axios from 'axios';
import Link from 'next/link';

const LoginPopup = ({ setShowLogin }) => {
  const { url, signIn } = useContext(StoreContext);

  const [currState, setCurrState] = useState("Login");
  const [data, setData] = useState({
    name: "",
    email: "",
    password: "",
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setShowLogin(false);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [setShowLogin]);

  const switchTo = (state) => {
    setCurrState(state);
    setError('');
  };

  const onChangeHandler = (e) => {
    const { name, value } = e.target;
    setData((prevData) => ({ ...prevData, [name]: value }));
  };

  const onLogin = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    const endpoint = currState === "Sign Up" ? "register" : "login";
    const newUrl = `${url}/api/user/${endpoint}`;
    
    try {
      const payload =
        currState === "Sign Up"
          ? {
              name: data.name.trim(),
              email: data.email.trim(),
              password: data.password,
            }
          : { email: data.email.trim(), password: data.password };

      const response = await axios.post(newUrl, payload);
      if (response.data.success) {
        await signIn(response.data.token);
        setShowLogin(false);
      } else {
        setError(response.data.message || "Request failed");
      }
    } catch (error) {
      const msg =
        error.response?.data?.message ||
        error.message ||
        "Something went wrong. Please try again.";
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className='login-popup' role='dialog' aria-modal='true' aria-labelledby='login-popup-heading'>
      <form onSubmit={onLogin} className='login-popup-container'>
        <div className='login-popup-title'>
          <h2 id='login-popup-heading'>{currState}</h2>
          <button type="button" className="login-popup-close" aria-label="Close" onClick={() => setShowLogin(false)}>
            <img src={assets.cross_icon} alt="" />
          </button>
        </div>
        
        <div className='login-popup-inputs'>
          {currState === "Sign Up" && (
            <input
              name="name"
              onChange={onChangeHandler}
              value={data.name}
              type="text"
              placeholder='Your Name'
              aria-label='Name'
              autoComplete='name'
              required
            />
          )}
          <input
            name="email"
            onChange={onChangeHandler}
            value={data.email}
            type="email"
            placeholder='Your Email'
            aria-label='Email'
            autoComplete='email'
            required
          />
          <input
            name="password"
            onChange={onChangeHandler}
            value={data.password}
            type="password"
            aria-label="Password"
            autoComplete={currState === "Sign Up" ? "new-password" : "current-password"}
            placeholder={
              currState === "Sign Up"
                ? "Password (min 8 characters)"
                : "Your Password"
            }
            required
            minLength={currState === "Sign Up" ? 8 : undefined}
          />
        </div>
        
        {error && <p className="login-popup-error" role="alert">{error}</p>}

        <button type="submit" className="login-popup-submit" disabled={loading}>
          {loading ? "Processing..." : currState === "Sign Up" ? "Create Account" : "Login"}
        </button>
        
        <label className="login-popup-condition">
          <input type="checkbox" required />
          <span>
            I agree to the <Link href='/terms' target='_blank'>Terms & Conditions</Link> and{' '}
            <Link href='/privacy' target='_blank'>Privacy Policy</Link>
          </span>
        </label>
        
        <div className="login-popup-switch">
          {currState === "Sign Up" ? (
            <p>Already have an account? <button type="button" onClick={() => switchTo("Login")}>Login</button></p>
          ) : (
            <p>Don&apos;t have an account? <button type="button" onClick={() => switchTo("Sign Up")}>Sign Up</button></p>
          )}
        </div>
      </form>
    </div>
  );
};

export default LoginPopup;
