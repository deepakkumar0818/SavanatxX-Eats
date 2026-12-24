const KEY = 'admin-orders-seen'
const CHANGED = 'admin-orders-seen'

/** Date of the newest delivery order already shown on this device. '' if the page was never opened. */
export const getOrdersSeen = () => localStorage.getItem(KEY) || ''

export const markOrdersSeen = (date) => {
  if (date <= getOrdersSeen()) return
  localStorage.setItem(KEY, date)
  window.dispatchEvent(new Event(CHANGED))
}

/** Calls back when orders were seen, in this tab or another one. Returns a function that stops it. */
export const watchOrdersSeen = (onChange) => {
  window.addEventListener(CHANGED, onChange)
  window.addEventListener('storage', onChange)
  return () => {
    window.removeEventListener(CHANGED, onChange)
    window.removeEventListener('storage', onChange)
  }
}
