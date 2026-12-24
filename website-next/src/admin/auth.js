import axios from 'axios'

const KEY = 'admin-token'

const applyToken = (token) => {
  if (token) axios.defaults.headers.common.token = token
  else delete axios.defaults.headers.common.token
}

export const getToken = () => localStorage.getItem(KEY) || ''

export const saveToken = (token) => {
  if (token) localStorage.setItem(KEY, token)
  else localStorage.removeItem(KEY)
  applyToken(token)
}

/** Send the staff token with every request; call onSignedOut when the server rejects it. */
export const watchSession = (onSignedOut) => {
  const id = axios.interceptors.response.use(undefined, (error) => {
    if (error.response?.status === 401) {
      saveToken('')
      onSignedOut()
    }
    return Promise.reject(error)
  })
  return () => axios.interceptors.response.eject(id)
}

if (typeof window !== 'undefined') applyToken(getToken())
