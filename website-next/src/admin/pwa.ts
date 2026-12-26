import { useSyncExternalStore } from 'react'

/* The staff screens as an installed app: the browser's own install question, kept until someone taps Install. */

type InstallEvent = Event & { prompt: () => Promise<void> }
let waiting: InstallEvent | null = null
const listeners = new Set<() => void>()
const changed = (event: InstallEvent | null) => { waiting = event; listeners.forEach((l) => l()) }

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); changed(e as InstallEvent) })
  window.addEventListener('appinstalled', () => changed(null))
}

const isInstalled = () => window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true
const isApple = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.userAgent.includes('Mac') && navigator.maxTouchPoints > 1)

/** 'ask': the browser can install it now. 'apple': the person has to use the Share menu. '': nothing to offer. */
export const useInstall = () => useSyncExternalStore(
  (listener) => { listeners.add(listener); return () => { listeners.delete(listener) } },
  () => (isInstalled() ? '' : waiting ? 'ask' : isApple() ? 'apple' : ''),
  () => '',
)
export async function install() {
  const event = waiting
  changed(null) // a browser's question can be used once
  await event?.prompt()
}

/** Only on the published website: while developing, saved files would hide changes. */
export function startWorker() {
  if (process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator)) return
  navigator.serviceWorker.register('/admin-sw.js', { scope: '/admin', updateViaCache: 'none' }).catch(() => { /* the screens work without it */ })
}

const online = (listener: () => void) => {
  window.addEventListener('online', listener)
  window.addEventListener('offline', listener)
  return () => { window.removeEventListener('online', listener); window.removeEventListener('offline', listener) }
}
export const useOnline = () => useSyncExternalStore(online, () => navigator.onLine, () => true)
