const SCRIPT_URL = 'https://checkout.razorpay.com/v1/checkout.js';

/** Load Razorpay Checkout once, on first use. */
export const loadRazorpay = () =>
  new Promise((resolve, reject) => {
    if (window.Razorpay) return resolve();
    const script = document.createElement('script');
    script.src = SCRIPT_URL;
    script.onload = resolve;
    script.onerror = () => {
      script.remove();
      reject(new Error('Payment could not load. Check your internet connection.'));
    };
    document.body.appendChild(script);
  });
