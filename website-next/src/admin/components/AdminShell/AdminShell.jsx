'use client'

import { useEffect, useState } from 'react'
import { usePathname } from 'next/navigation'
import { ToastContainer } from 'react-toastify'
import Navbar from '../Navbar/Navbar'
import Sidebar from '../Sidebar/Sidebar'
import Login from '../Login/Login'
import { getToken, saveToken, watchSession } from '../../auth'

/** Asks staff to sign in, then shows the page with the admin menu around it. */
const AdminShell = ({ children }) => {
  const [token, setToken] = useState(null) // null until the browser has been checked
  const pathname = usePathname()

  useEffect(() => {
    setToken(getToken())
    return watchSession(() => setToken(''))
  }, [])

  const signOut = () => {
    saveToken('')
    setToken('')
  }

  if (token === null) return null
  if (!token) return <Login onSignedIn={setToken} />

  // The kitchen screen fills the whole display
  if (pathname === '/admin/kitchen') {
    return (
      <>
        <ToastContainer position='top-center' autoClose={3000} />
        {children}
      </>
    )
  }

  return (
    <div className='app-container'>
      <ToastContainer position='top-right' autoClose={3000} newestOnTop />
      <Navbar onSignOut={signOut} />
      <div className='app-content'>
        <Sidebar />
        <main className='main-content'>{children}</main>
      </div>
    </div>
  )
}

export default AdminShell
