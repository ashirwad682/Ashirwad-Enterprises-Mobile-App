/**
 * Intelligent Route Prefetching Engine for Ultra-Snappy Navigation
 * Eliminates suspense loading delay by preloading destination page chunks
 * during browser idle time and on user intent (hover / touchstart / focus).
 */

const prefetchedRoutes = new Set()

export const routeLoaders = {
  '/': () => import('../pages/Landing'),
  '/login': () => import('../pages/Login'),
  '/register': () => import('../pages/Register'),
  '/reset-password': () => import('../pages/ResetPassword'),
  '/about': () => import('../pages/AboutPage'),
  '/contact': () => import('../pages/ContactPage'),
  '/track': () => import('../pages/TrackOrder'),
  '/track-order': () => import('../pages/TrackOrder'),
  '/support/ticket': () => import('../pages/SupportTicket'),
  '/support/chat': () => import('../pages/ChatAssistance'),
  '/dashboard': () => import('../pages/UserDashboard'),
  '/dashboard/products': () => Promise.all([import('../pages/UserDashboard'), import('../pages/Products')]),
  '/dashboard/orders': () => Promise.all([import('../pages/UserDashboard'), import('../pages/Orders')]),
  '/dashboard/cart': () => Promise.all([import('../pages/UserDashboard'), import('../pages/Cart')]),
  '/dashboard/checkout': () => Promise.all([import('../pages/UserDashboard'), import('../pages/Checkout')]),
  '/dashboard/settings': () => Promise.all([import('../pages/UserDashboard'), import('../pages/Settings')]),
  '/dashboard/premium': () => Promise.all([import('../pages/UserDashboard'), import('../pages/PremiumPortal')]),
  '/products': () => Promise.all([import('../pages/UserDashboard'), import('../pages/Products')]),
  '/orders': () => Promise.all([import('../pages/UserDashboard'), import('../pages/Orders')]),
  '/cart': () => Promise.all([import('../pages/UserDashboard'), import('../pages/Cart')]),
  '/checkout': () => Promise.all([import('../pages/UserDashboard'), import('../pages/Checkout')]),
  '/privacy-policy': () => import('../pages/PrivacyPolicy'),
  '/terms-conditions': () => import('../pages/TermsConditions'),
  '/shipping-policy': () => import('../pages/ShippingPolicy'),
  '/return-refund-policy': () => import('../pages/ReturnRefundPolicy'),
  '/refund-status': () => import('../pages/RefundDetails'),
  '/ai-information': () => import('../pages/AiInformation')
}

/**
 * Normalizes an incoming route string to match routeLoaders keys.
 */
function normalizeRoutePath(rawPath) {
  if (!rawPath || typeof rawPath !== 'string') return null
  const cleaned = rawPath.split('?')[0].split('#')[0].replace(/\/+$/, '') || '/'
  return cleaned
}

/**
 * Prefetches the JS chunk for a given target route.
 * Safe to call repeatedly; each route is fetched only once.
 */
export function prefetchRoute(targetPath) {
  if (typeof window === 'undefined') return
  const path = normalizeRoutePath(targetPath)
  if (!path || prefetchedRoutes.has(path)) return

  // Direct match or prefix matching
  const loader = routeLoaders[path] || 
    (path.startsWith('/dashboard') ? routeLoaders['/dashboard'] : null) ||
    (path.startsWith('/track') ? routeLoaders['/track'] : null)

  if (loader) {
    prefetchedRoutes.add(path)
    try {
      loader().catch(() => {
        // Remove from set so it can retry later if network failed
        prefetchedRoutes.delete(path)
      })
    } catch (_) {}
  }
}

/**
 * Preload high-frequency landing destinations during browser idle time
 */
export function preloadCriticalRoutes() {
  if (typeof window === 'undefined') return

  const schedule = (cb) => {
    if ('requestIdleCallback' in window) {
      window.requestIdleCallback(cb, { timeout: 3000 })
    } else {
      setTimeout(cb, 1200)
    }
  }

  schedule(() => {
    prefetchRoute('/login')
    prefetchRoute('/register')
    prefetchRoute('/about')
    prefetchRoute('/products')
    prefetchRoute('/contact')
    prefetchRoute('/track')
  })
}

/**
 * Returns event handlers to attach to any interactive link or button
 * for instantaneous hover/touch prefetching.
 */
export function getPrefetchProps(to) {
  if (!to) return {}
  return {
    onMouseEnter: () => prefetchRoute(to),
    onTouchStart: () => prefetchRoute(to),
    onFocus: () => prefetchRoute(to)
  }
}
