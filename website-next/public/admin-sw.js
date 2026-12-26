/* Service worker of the staff app. It only knows /admin.
   Saved on the device: program files, the logo and the offline page.
   Never saved: anything from /api and any page, so no order, customer or payment stays on a phone. */
const PAGES = 'staff-offline-1'
const FILES = 'staff-files-1'
const MOST_FILES = 160

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(PAGES).then((cache) => cache.addAll(['/admin-offline.html', '/app/icon-192.png'])).then(() => self.skipWaiting()))
})

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) if (name.startsWith('staff-') && name !== PAGES && name !== FILES) await caches.delete(name)
    await self.clients.claim()
  })())
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return
  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(async () => (await caches.match('/admin-offline.html')) ?? Response.error()))
  } else if (url.pathname.startsWith('/_next/static/')) {
    // These files get a new name with every new version, so a saved one is never out of date
    event.respondWith(saved(request))
  } else if (url.pathname === '/app/icon-192.png') {
    event.respondWith(caches.match(request).then((found) => found ?? fetch(request)))
  }
})

async function saved(request) {
  const cache = await caches.open(FILES)
  const found = await cache.match(request)
  if (found) return found
  const response = await fetch(request)
  if (response.ok) {
    cache.put(request, response.clone()).then(async () => {
      const all = await cache.keys()
      await Promise.all(all.slice(0, Math.max(0, all.length - MOST_FILES)).map((old) => cache.delete(old)))
    }).catch(() => { /* the device is full */ })
  }
  return response
}
