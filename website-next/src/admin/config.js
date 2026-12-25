export { API_URL } from '../utils/api'

const LIVE_URL = 'https://the-coterie-house.vercel.app'

/** "localhost" means the phone itself once a guest scans it, so such a QR never opens. */
export const onlyThisComputer = (url) => /^https?:\/\/(localhost|127\.|\[::1\])/i.test(url)

const here = typeof window === 'undefined' ? '' : window.location.origin

/** Website address printed inside the table QR codes. Defaults to the address this page was opened with. */
export const STORE_URL =
  process.env.NEXT_PUBLIC_STORE_URL?.replace(/\/$/, '') || (onlyThisComputer(here) ? LIVE_URL : here)
