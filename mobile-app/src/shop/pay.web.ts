import type { Checkout, Paid } from './pay'

/** Only for the browser preview of developers: the same payment window as on the website. */
const load = () => new Promise<void>((done, fail) => {
  if ((window as any).Razorpay) { done(); return }
  const script = document.createElement('script')
  script.src = 'https://checkout.razorpay.com/v1/checkout.js'
  script.onload = () => done()
  script.onerror = () => { script.remove(); fail(new Error('Payment could not load. Check your internet connection.')) }
  document.body.appendChild(script)
})
export const canPay = load
export async function openPayment(options: Checkout) {
  await load()
  return new Promise<Paid | null>((done) => { new (window as any).Razorpay({ ...options, handler: done, modal: { ondismiss: () => done(null) } }).open() })
}
export type { Checkout, Paid }
