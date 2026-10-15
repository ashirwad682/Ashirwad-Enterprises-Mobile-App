// ============================================================
// Service Worker — Ashirwad Enterprises PepsiCo Distributor
// Handles: Push Notifications + Asset Caching for fast loads
// ============================================================

const CACHE_VERSION = 'v7'
const STATIC_CACHE = `static-${CACHE_VERSION}`
const DYNAMIC_CACHE = `dynamic-${CACHE_VERSION}`

// Assets to cache on install (critical for offline/fast repeat visits)
const PRECACHE_ASSETS = [
  '/',
  '/ashirwad_logo_icon.png'
]

// ── Install: precache critical shell assets ──────────────────
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(STATIC_CACHE).then((cache) => cache.addAll(PRECACHE_ASSETS))
  )
  // Activate new SW immediately without waiting for old tabs to close
  self.skipWaiting()
})

// ── Activate: clean up stale caches ──────────────────────────
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) =>
      Promise.all(
        cacheNames
          .filter((name) => name !== STATIC_CACHE && name !== DYNAMIC_CACHE)
          .map((name) => caches.delete(name))
      )
    ).then(() => self.clients.claim())
  )
})

// ── Fetch: caching strategies ─────────────────────────────────
self.addEventListener('fetch', (event) => {
  const { request } = event
  const url = new URL(request.url)

  // 1. Skip non-GET requests and non-HTTP protocols (e.g. chrome-extension://)
  if (request.method !== 'GET') return
  if (!url.origin.startsWith('http')) return

  // 2. Bypass Service Worker completely for Supabase requests (REST, Auth, Realtime, Storage)
  // Let browser network handle all Supabase traffic natively without SW promise wrapping
  if (url.hostname.includes('supabase')) {
    return
  }

  // 3. Bypass Service Worker for Backend API calls (/api/...)
  // API calls must always be fresh and handled natively by the browser network stack
  if (url.pathname.startsWith('/api/')) {
    return
  }

  // 4. Bypass media streams entirely — let browser native streaming handle video/audio range requests
  if (url.pathname.match(/\.(mp4|webm|ogg|mp3|wav)$/i) || request.headers.get('range')) {
    return
  }

  // 5. Bypass Vite development server internal modules, HMR, and unbundled sources
  if (url.pathname.startsWith('/@') || url.pathname.startsWith('/src/') || url.pathname.startsWith('/node_modules/')) {
    return
  }

  // 6. Strategy: Hashed static assets (JS/CSS/fonts from Vite build) → Cache First
  // Vite content-hashes all build artifacts; they are immutable once cached
  const isHashedAsset = url.pathname.startsWith('/assets/') ||
    url.pathname.match(/\.[a-f0-9]{8,}\.(js|css|woff2?|ttf)$/)

  if (isHashedAsset) {
    event.respondWith(
      caches.open(DYNAMIC_CACHE).then(async (cache) => {
        const cached = await cache.match(request)
        if (cached) return cached
        try {
          const response = await fetch(request)
          if (response.status === 200) {
            try { cache.put(request, response.clone()) } catch (e) {}
          }
          return response
        } catch (err) {
          return cached || new Response('', { status: 503, statusText: 'Service Unavailable' })
        }
      })
    )
    return
  }

  // 7. Strategy: face-api model files (.bin / manifest.json) → Cache First (large, rarely change)
  if (url.pathname.startsWith('/models/')) {
    event.respondWith(
      caches.open(DYNAMIC_CACHE).then(async (cache) => {
        const cached = await cache.match(request)
        if (cached) return cached
        try {
          const response = await fetch(request)
          if (response.status === 200) {
            try { cache.put(request, response.clone()) } catch (e) {}
          }
          return response
        } catch (err) {
          return cached || new Response('', { status: 503, statusText: 'Service Unavailable' })
        }
      })
    )
    return
  }

  // 8. Strategy: Images and static media → Stale-While-Revalidate
  if (url.pathname.match(/\.(webp|png|jpg|jpeg|gif|svg|ico)$/i)) {
    event.respondWith(
      caches.open(DYNAMIC_CACHE).then(async (cache) => {
        const cached = await cache.match(request)
        const networkFetch = fetch(request)
          .then((response) => {
            if (response.status === 200) {
              try { cache.put(request, response.clone()) } catch (e) {}
            }
            return response
          })
          .catch(() => cached || new Response('', { status: 404 }))
        return cached || networkFetch
      })
    )
    return
  }

  // 9. Strategy: HTML navigation requests → Network First with cache fallback
  if (request.mode === 'navigate' || request.headers.get('accept')?.includes('text/html')) {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.status === 200) {
            try {
              const clone = response.clone()
              caches.open(DYNAMIC_CACHE).then((cache) => {
                try { cache.put(request, clone) } catch (e) {}
              })
            } catch (e) {}
          }
          return response
        })
        .catch(async () => {
          const cached = await caches.match('/')
          return cached || new Response('<h1>Offline</h1><p>Please check your internet connection.</p>', {
            headers: { 'Content-Type': 'text/html' }
          })
        })
    )
    return
  }

  // For any other requests, do not call event.respondWith().
  // The browser will handle them natively via its standard network stack.
})

// ── Push Notifications ────────────────────────────────────────
self.addEventListener('push', function (event) {
  let data = {}
  if (event.data) {
    try {
      data = event.data.json()
    } catch (e) {
      data = {
        title: 'New Notification',
        body: event.data.text()
      }
    }
  }

  const title = data.title || 'New Notification'
  const options = {
    body: data.body || 'You have a new update.',
    icon: '/ashirwad_logo.png',
    badge: '/ashirwad_logo.png',
    vibrate: [100, 50, 100],
    data: data.data || {}
  }

  event.waitUntil(
    self.registration.showNotification(title, options)
  )
})

// ── Notification Click ────────────────────────────────────────
self.addEventListener('notificationclick', function (event) {
  event.notification.close()

  const data = event.notification.data || {}
  const clickAction = data.clickAction || '/dashboard/notifications'
  const notificationId = data.notificationId

  const promises = []

  // Mark notification as read in background
  if (notificationId) {
    const markReadPromise = fetch(`/api/notifications/${encodeURIComponent(notificationId)}/read`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ is_read: true })
    })
      .then(res => { if (!res.ok) console.warn('[SW] Failed to mark read:', res.status) })
      .catch(err => { console.error('[SW] Error marking notification read:', err) })
    promises.push(markReadPromise)
  }

  // Focus existing window or open new one
  const focusPromise = clients.matchAll({ type: 'window', includeUncontrolled: true })
    .then(function (clientList) {
      for (const client of clientList) {
        if ('focus' in client) {
          client.postMessage({ type: 'NAVIGATE', url: clickAction })
          return client.focus()
        }
      }
      if (clients.openWindow) {
        return clients.openWindow(clickAction)
      }
    })
  promises.push(focusPromise)

  event.waitUntil(Promise.all(promises))
})
