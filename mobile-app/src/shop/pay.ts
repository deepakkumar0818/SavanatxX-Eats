export type Checkout = { key: string; order_id: string; amount: number; currency: string; name: string; description: string; prefill: { name?: string; email?: string; contact?: string }; theme: { color: string } }
export type Paid = { razorpay_payment_id: string; razorpay_order_id: string; razorpay_signature: string }

/** Loaded only when it is needed: Expo Go does not have this part and would stop at the start of the app. */
function razorpay() {
  try { return require('react-native-razorpay').default as { open: (options: Checkout) => Promise<Paid> } } catch { throw new Error('Online payment works in the installed app, not in Expo Go. Please choose cash.') }
}
export const canPay = async () => { razorpay() }
/** Opens the payment window. Gives null when it was closed. What it says is never trusted: the server checks the signature. */
export async function openPayment(options: Checkout): Promise<Paid | null> {
  const { open } = razorpay()
  try { return await open(options) } catch (error) {
    const { code, description, message } = (error ?? {}) as { code?: number; description?: string; message?: string }
    const text = String(description ?? message ?? '')
    // 0 on Android and 2 on iPhones mean that the customer went back
    if (code === 0 || code === 2 || /cancel/i.test(text)) return null
    throw new Error('The payment did not work. Nothing was ordered twice. Please try again.')
  }
}
