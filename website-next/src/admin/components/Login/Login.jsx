'use client';

import { useState } from 'react'
import axios from 'axios'
import './Login.css'
import { API_URL } from '../../config'
import { saveToken } from '../../auth'

const Login = ({ onSignedIn }) => {
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const signIn = async (e) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      const { data } = await axios.post(`${API_URL}/api/admin/login`, { password })
      if (data.success) {
        saveToken(data.token)
        return onSignedIn(data.token)
      }
      setError(data.message)
    } catch {
      setError('Cannot reach the server. Is the website running?')
    }
    setBusy(false)
  }

  return (
    <main className='login-page'>
      <form onSubmit={signIn}>
        <img src='/logo.png' alt='The Coterie House' />
        <h1>Staff sign in</h1>
        <label htmlFor='password'>Password</label>
        <input id='password' type='password' autoComplete='current-password' value={password}
          onChange={(e) => setPassword(e.target.value)} required autoFocus />
        {error && <p role='alert'>{error}</p>}
        <button className='btn btn-primary' disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
      </form>
    </main>
  )
}

export default Login
