// Helper to convert base64 VAPID public key to Uint8Array for Web Push
function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4)
  const base64 = (base64String + padding)
    .replace(/-/g, '+')
    .replace(/_/g, '/')

  const rawData = window.atob(base64)
  const outputArray = new Uint8Array(rawData.length)

  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i)
  }
  return outputArray
}

const API_BASE = import.meta.env.VITE_API_BASE || (import.meta.env.PROD ? '' : 'http://localhost:5001')

function getApiUrl(path) {
  const cleanPath = path.startsWith('/') ? path : `/${path}`
  return `${API_BASE.replace(/\/$/, '')}${cleanPath}`
}

// 1) Register Service Worker
export async function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) {
    throw new Error('Service Workers are not supported in this browser.')
  }
  
  // Register sw.js at the origin root scope
  const registration = await navigator.serviceWorker.register('/sw.js', {
    scope: '/'
  })
  
  console.log('[PUSH] Service Worker registered successfully scope:', registration.scope)
  return registration
}

// 2) Get Subscription State
export async function getSubscriptionState() {
  const result = {
    supported: typeof navigator !== 'undefined' && 'serviceWorker' in navigator && typeof window !== 'undefined' && 'PushManager' in window,
    permission: 'default',
    subscribed: false,
    subscription: null
  }

  if (!result.supported) return result

  if (typeof Notification !== 'undefined') {
    result.permission = Notification.permission
  }

  try {
    const registration = await navigator.serviceWorker.getRegistration('/')
    if (registration) {
      const sub = await registration.pushManager.getSubscription()
      result.subscribed = !!sub
      result.subscription = sub
    }
  } catch (err) {
    console.error('[PUSH] Error getting subscription state:', err)
  }

  return result
}

// 3) Subscribe to Push Notifications
export async function subscribeToPush(userId) {
  if (!userId) throw new Error('User ID is required to subscribe to push.')

  const registration = await registerServiceWorker()
  
  // A) Fetch public key from backend
  const keyRes = await fetch(getApiUrl('/api/push/vapid-public-key'))
  if (!keyRes.ok) throw new Error('Failed to fetch VAPID public key from backend.')
  const { publicKey } = await keyRes.json()

  if (!publicKey) throw new Error('No VAPID public key received.')

  // B) Subscribe via PushManager
  const applicationServerKey = urlBase64ToUint8Array(publicKey)
  const subscription = await registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey
  })

  // C) Send subscription to backend
  const subRes = await fetch(getApiUrl('/api/push/subscribe'), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      userId,
      subscription
    })
  })

  if (!subRes.ok) {
    // If saving subscription to server fails, unsubscribe locally
    await subscription.unsubscribe().catch(() => {})
    const errBody = await subRes.json().catch(() => ({}))
    throw new Error(errBody.error || 'Failed to save push subscription on the server.')
  }

  console.log('[PUSH] Push subscription saved on backend.')
  return subscription
}

// 4) Unsubscribe from Push Notifications
export async function unsubscribeFromPush(userId) {
  const registration = await navigator.serviceWorker.getRegistration('/')
  if (!registration) return false

  const subscription = await registration.pushManager.getSubscription()
  if (!subscription) return false

  // A) Remove from server
  const endpoint = subscription.endpoint
  if (userId) {
    await fetch(getApiUrl('/api/push/unsubscribe'), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        userId,
        endpoint
      })
    }).catch(err => console.warn('[PUSH] Failed to unsubscribe from server:', err))
  }

  // B) Unsubscribe locally
  const unsubscribed = await subscription.unsubscribe()
  console.log('[PUSH] Unsubscribed locally:', unsubscribed)
  return unsubscribed
}
