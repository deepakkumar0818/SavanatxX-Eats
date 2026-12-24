export { API_URL } from '../utils/api'

/** Website address printed inside the table QR codes. Defaults to the address this page was opened with. */
export const STORE_URL =
  process.env.NEXT_PUBLIC_STORE_URL?.replace(/\/$/, '') ||
  (typeof window === 'undefined' ? '' : window.location.origin)
