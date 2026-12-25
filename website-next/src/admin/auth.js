import axios from 'axios'

const KEY = 'admin-token'
const BRANCH = 'admin-branch'

const setHeader = (name, value) => {
  if (value) axios.defaults.headers.common[name] = value
  else delete axios.defaults.headers.common[name]
}

export const getToken = () => localStorage.getItem(KEY) || ''

export const saveToken = (token) => {
  if (token) localStorage.setItem(KEY, token)
  else localStorage.removeItem(KEY)
  setHeader('token', token)
}

/** The branch an owner is looking at. The server ignores it for everyone who belongs to one branch. */
export const saveBranch = (id) => {
  if (id) localStorage.setItem(BRANCH, id)
  else localStorage.removeItem(BRANCH)
  setHeader('branch', id)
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

if (typeof window !== 'undefined') {
  setHeader('token', getToken())
  setHeader('branch', localStorage.getItem(BRANCH))
}
