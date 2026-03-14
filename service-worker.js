const CACHE_VERSION = 'v3'
const CACHE_NAME = `golf-dashboard-cache-${CACHE_VERSION}`
const ASSETS = [
  '.',
  'index.html',
  'styles.css',
  'renderer.js',
  'manifest.json',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'https://cdn.jsdelivr.net/npm/chart.js'
]

self.addEventListener('install', event => {
  self.skipWaiting()
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(ASSETS)))
})

self.addEventListener('activate', event => {
  event.waitUntil(Promise.all([
    caches.keys().then(keys => Promise.all(
      keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k))
    )),
    self.clients.claim()
  ]))
})

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return
  event.respondWith(
    fetch(event.request)
      .then(response => {
        if (!response || response.status !== 200) return response
        const responseClone = response.clone()
        caches.open(CACHE_NAME).then(cache => cache.put(event.request, responseClone))
        return response
      })
      .catch(() => caches.match(event.request).then(cached => cached || caches.match('index.html')))
  )
})

self.addEventListener('message', event => {
  if (!event.data) return
  if (event.data.type === 'SKIP_WAITING') {
    self.skipWaiting()
  }
})
