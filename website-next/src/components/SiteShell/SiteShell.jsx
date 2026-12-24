'use client';

import { useContext } from 'react';
import { ToastContainer } from 'react-toastify';
import { StoreContext } from '../../context/storeContext.js';
import TopBar from '../TopBar/TopBar';
import Navbar from '../navbar/Navbar';
import Footer from '../Footer/Footer';
import LoginPopup from '../LoginPopup/LoginPopup';
import WhatsAppButton from '../WhatsAppButton/WhatsAppButton';

/** Header, footer and sign-in window around every page of the website. */
const SiteShell = ({ children }) => {
  const { showLogin, setShowLogin } = useContext(StoreContext);
  return (
    <>
      <a className='skip-link' href='#content'>Skip to content</a>
      <ToastContainer />
      {showLogin && <LoginPopup setShowLogin={setShowLogin} />}
      <TopBar />
      <Navbar />
      <main id='content' className='app'>{children}</main>
      <Footer />
      <WhatsAppButton />
    </>
  );
};

export default SiteShell;
