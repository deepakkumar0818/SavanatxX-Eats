import '../globals.css';
import { ToastContainer } from 'react-toastify';

// Private links: each table and each receipt has its own
export const metadata = { robots: { index: false } };

/** Guests who scan a table QR get a simple full-screen page without the website menu. */
export default function GuestLayout({ children }) {
  return (
    <>
      <ToastContainer className='guest-toasts' position='bottom-center' autoClose={3000} />
      {children}
    </>
  );
}
