import React from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Toaster } from 'react-hot-toast'
import App from './App'
import './index.css'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      retry: 1,
      // Cache query results for 5 minutes — reduces redundant API calls on navigation
      staleTime: 5 * 60 * 1000,
      // Keep unused data in cache for 10 minutes
      gcTime: 10 * 60 * 1000
    }
  }
})

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <App />
      <Toaster position="top-right" toastOptions={{ duration: 4000 }} />
    </QueryClientProvider>
  </React.StrictMode>
)

// Handle stale dynamic import chunk errors on deployment updates
window.addEventListener('vite:preloadError', (event) => {
  console.warn('[Vite] Preload error detected for chunk, refreshing page to fetch latest version...', event)
  window.location.reload()
})

// Register service worker for caching and push notifications
if ('serviceWorker' in navigator) {
  // Defer SW registration until after the page is interactive
  // This ensures SW registration never competes with critical page resources
  const registerSW = () => {
    navigator.serviceWorker.register('/sw.js', { scope: '/' })
      .then((registration) => {
        console.log('[SW] Registered, scope:', registration.scope)

        // Check for updates every 60 seconds in the background
        setInterval(() => registration.update(), 60 * 1000)
      })
      .catch((err) => {
        console.warn('[SW] Registration failed:', err)
      })

    // Listen for navigation commands sent from SW on notification click
    navigator.serviceWorker.addEventListener('message', (event) => {
      if (event.data && event.data.type === 'NAVIGATE') {
        window.location.href = event.data.url
      }
    })
  }

  // Wait for page load event so SW registration doesn't block critical rendering
  if (document.readyState === 'complete') {
    registerSW()
  } else {
    window.addEventListener('load', registerSW, { once: true })
  }
}
