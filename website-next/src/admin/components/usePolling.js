'use client';

import { useCallback, useEffect, useRef, useState } from 'react'
import axios from 'axios'

/** Load a URL now and then every few seconds. Keeps the last good data and reports when it is stale. */
export const usePolling = (url, everyMs) => {
  const [data, setData] = useState(null)
  const [offline, setOffline] = useState(false)
  const latest = useRef(0)

  const refresh = useCallback(async () => {
    const id = ++latest.current
    try {
      const response = await axios.get(url, { timeout: 15000 })
      if (id !== latest.current) return // a newer request is on its way
      setOffline(!response.data.success)
      if (response.data.success) setData(response.data)
    } catch {
      if (id === latest.current) setOffline(true)
    }
  }, [url])

  useEffect(() => {
    refresh()
    const timer = setInterval(refresh, everyMs)
    return () => clearInterval(timer)
  }, [refresh, everyMs])

  return { data, offline, refresh }
}
