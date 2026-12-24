'use client';

import { useContext, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import axios from 'axios';
import { toast } from 'react-toastify';
import './Account.css';
import { StoreContext } from '../../context/storeContext.js';
import { localToday } from '../../utils/timeSlots';
import Icon from '../../components/Icon/Icon';
import LoyaltyLevels from '../../components/home/LoyaltyLevels';

const LINKS = [
  { to: '/myorders', icon: 'bag', title: 'My Orders', text: 'Track, reorder or print an invoice' },
  { to: '/my-bookings', icon: 'calendar', title: 'My Bookings', text: 'Your table reservations' },
  { to: '/favourites', icon: 'heart', title: 'Favourites', text: 'Dishes you saved for later' },
  { to: '/offers', icon: 'percent', title: 'Offers & Rewards', text: 'Coupons and how points work' },
];

const ProfileForm = ({ user }) => {
  const { url, token, setUserInfo } = useContext(StoreContext);
  const [name, setName] = useState(user.name);
  const [birthday, setBirthday] = useState(user.birthday ?? '');
  const [saving, setSaving] = useState(false);

  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const { data } = await axios.post(`${url}/api/user/profile`, { name, birthday }, { headers: { token } });
      if (data.success) {
        setUserInfo(data.data);
        toast.success('Saved');
      } else {
        toast.error(data.message);
      }
    } catch {
      toast.error('Could not save. Please try again.');
    }
    setSaving(false);
  };

  return (
    <form className='account-form' onSubmit={save}>
      <label>Name<input value={name} onChange={(e) => setName(e.target.value)} autoComplete='name' maxLength={100} required /></label>
      <label>Email<input value={user.email} disabled /></label>
      <label>Birthday
        <input type='date' value={birthday} max={localToday()} disabled={Boolean(user.birthday)} onChange={(e) => setBirthday(e.target.value)} />
        <small>{user.birthday ? 'To correct your birthday, please contact us.' : 'For your birthday reward. It can be set once.'}</small>
      </label>
      <button className='ui-btn' disabled={saving}>{saving ? 'Saving…' : 'Save'}</button>
    </form>
  );
};

const Account = () => {
  const { url, token, authReady, userInfo, signOut, setShowLogin, offers } = useContext(StoreContext);
  const [loyalty, setLoyalty] = useState(null);
  const router = useRouter();

  useEffect(() => {
    if (!token) return;
    axios.get(`${url}/api/user/loyalty`, { headers: { token } })
      .then(({ data }) => data.success && setLoyalty(data.loyalty))
      .catch(() => {});
  }, [url, token]);

  if (!authReady) return <div className='page-loading' aria-busy='true' />;
  if (!token || !userInfo) {
    return (
      <div className='account-page'>
        <h1>My Account</h1>
        <div className='empty-note'>
          <p>{token ? 'We could not load your account. Please refresh the page.' : 'Sign in to see your orders, bookings and points.'}</p>
          {!token && <button type='button' className='ui-btn' onClick={() => setShowLogin(true)}>Sign In</button>}
        </div>
      </div>
    );
  }

  return (
    <div className='account-page'>
      <div className='section-top'>
        <h1>Hello, {userInfo.name.split(' ')[0]}</h1>
        <button type='button' className='ui-btn outline' onClick={() => { signOut(); router.push('/'); }}><Icon name='logout' size={18} />Logout</button>
      </div>
      <div className='account-links'>
        {LINKS.map(({ to, icon, title, text }) => (
          <Link key={to} href={to}><Icon name={icon} size={26} /><b>{title}</b><span>{text}</span></Link>
        ))}
      </div>
      <div className='account-columns'>
        <section>
          <h2>My details</h2>
          <ProfileForm user={userInfo} />
        </section>
        <section>
          <h2>My points</h2>
          {loyalty ? (
            <>
              <p className='account-points'><b>{loyalty.points.toLocaleString('en-IN')}</b> points to use</p>
              <p>{loyalty.next
                ? `Earn ${(loyalty.next.from - loyalty.earned).toLocaleString('en-IN')} more to reach ${loyalty.next.name}.`
                : 'You are at the highest level. Thank you!'} Points are added when an order is delivered.</p>
              {offers && <LoyaltyLevels loyalty={offers.loyalty} current={loyalty.level.name} />}
            </>
          ) : <p>Your points will show here.</p>}
        </section>
      </div>
    </div>
  );
};

export default Account;
