import React, { createContext, useContext, useState, useEffect, useRef, useCallback } from 'react'

const LoadingContext = createContext(null)

// Max safety timeout for any loading operation (guarantees loader is never stuck)
const MAX_REQUEST_TIMEOUT_MS = 8000 
const MUTATION_DEBOUNCE_MS = 300 // Only show loader for heavy mutations taking >300ms

export function LoadingProvider({ children }) {
  const [activeRequests, setActiveRequests] = useState(new Map())
  const [showLoader, setShowLoader] = useState(false)
  const [loadingMessage, setLoadingMessage] = useState('Loading…')
  const [globalError, setGlobalError] = useState(null)
  const [isOnline, setIsOnline] = useState(() => typeof navigator !== 'undefined' ? navigator.onLine : true)

  const requestsRef = useRef(new Map())
  const debounceTimerRef = useRef(null)
  const safetyTimersRef = useRef(new Map())

  // Online / Offline monitor
  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true)
      setGlobalError(null)
    }
    const handleOffline = () => {
      setIsOnline(false)
      setGlobalError({
        title: 'Network Offline',
        message: 'You are currently offline. Please check your internet connection.',
        isOffline: true
      })
    }

    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)
    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
    }
  }, [])

  // Evaluate active blocking requests
  const updateLoadingState = useCallback(() => {
    const map = requestsRef.current
    setActiveRequests(new Map(map))

    // Filter only blocking requests
    const blockingRequests = Array.from(map.values()).filter(r => r.blocking)

    if (blockingRequests.length === 0) {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current)
        debounceTimerRef.current = null
      }
      setShowLoader(false)
      return
    }

    // Pick the most recent descriptive message
    const messages = blockingRequests.map(r => r.message).filter(Boolean)
    const activeMsg = messages[messages.length - 1] || 'Processing request…'
    setLoadingMessage(activeMsg)

    const now = Date.now()
    const hasSlowBlocking = blockingRequests.some(r => (now - r.startTime) >= (r.debounceMs ?? MUTATION_DEBOUNCE_MS))

    if (hasSlowBlocking) {
      setShowLoader(true)
    } else if (!debounceTimerRef.current) {
      const earliestStartTime = Math.min(...blockingRequests.map(r => r.startTime))
      const remainingMs = Math.max(0, MUTATION_DEBOUNCE_MS - (now - earliestStartTime))
      
      debounceTimerRef.current = setTimeout(() => {
        const currentBlocking = Array.from(requestsRef.current.values()).filter(r => r.blocking)
        if (currentBlocking.length > 0) {
          setShowLoader(true)
        }
        debounceTimerRef.current = null
      }, remainingMs)
    }
  }, [])

  const startLoading = useCallback((id, message = 'Processing…', options = {}) => {
    const { blocking = true, timeoutMs = MAX_REQUEST_TIMEOUT_MS, debounceMs = MUTATION_DEBOUNCE_MS } = typeof options === 'number' ? { timeoutMs: options } : options
    const reqId = id || `req_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`
    
    if (safetyTimersRef.current.has(reqId)) {
      clearTimeout(safetyTimersRef.current.get(reqId))
    }

    // Absolute fallback timer to dismiss loader
    const safetyTimer = setTimeout(() => {
      stopLoading(reqId)
    }, timeoutMs)

    safetyTimersRef.current.set(reqId, safetyTimer)

    requestsRef.current.set(reqId, {
      id: reqId,
      message,
      blocking,
      debounceMs,
      startTime: Date.now()
    })

    updateLoadingState()
    return reqId
  }, [updateLoadingState])

  const stopLoading = useCallback((id) => {
    if (!id) return
    if (safetyTimersRef.current.has(id)) {
      clearTimeout(safetyTimersRef.current.get(id))
      safetyTimersRef.current.delete(id)
    }

    requestsRef.current.delete(id)
    updateLoadingState()
  }, [updateLoadingState])

  const showError = useCallback((error, retryFn = null) => {
    const message = typeof error === 'string' 
      ? error 
      : (error?.message || 'A network or server error occurred. Please try again.')
    
    setGlobalError({
      title: 'Action Notice',
      message,
      retryFn,
      timestamp: Date.now()
    })
  }, [])

  const clearError = useCallback(() => {
    setGlobalError(null)
  }, [])

  // Helper to wrap any async operation with auto start/stop
  const trackPromise = useCallback(async (promise, message = 'Processing…', options = {}) => {
    const { retryFn = null, timeoutMs = MAX_REQUEST_TIMEOUT_MS, blocking = false, silent = false } = options
    if (silent) return promise

    const reqId = startLoading(null, message, { blocking, timeoutMs })
    try {
      const result = await promise
      stopLoading(reqId)
      return result
    } catch (err) {
      stopLoading(reqId)
      if (!options.suppressGlobalError) {
        showError(err, retryFn)
      }
      throw err
    }
  }, [startLoading, stopLoading, showError])

  // Global Fetch Interceptor (Tracks slow non-GET mutations only, NEVER blocks background GET data syncs)
  useEffect(() => {
    const originalFetch = window.fetch
    window.fetch = async function (input, init = {}) {
      const method = String(init?.method || 'GET').toUpperCase()
      const url = typeof input === 'string' ? input : (input?.url || '')

      // Do not block UI on background GET requests, health checks, or analytics
      const isGet = method === 'GET'
      const isExplicitBlocking = init?.headers?.['X-Blocking-Loader'] === 'true'
      let isExplicitSilent = Boolean(init?.silent)

      if (init?.headers) {
        if (typeof init.headers.get === 'function') {
          if (init.headers.get('X-Silent-Fetch') === 'true') {
            isExplicitSilent = true
            init.headers.delete('X-Silent-Fetch')
          }
        } else if (init.headers['X-Silent-Fetch'] || init.headers['x-silent-fetch']) {
          isExplicitSilent = true
          // Strip internal header so it is never sent across the network causing CORS preflight issues
          delete init.headers['X-Silent-Fetch']
          delete init.headers['x-silent-fetch']
        }
      }

      // Chatbot requests (Gemini API, AI endpoints, notifications) must never trigger global loader
      const isChatbotRequest = /generativelanguage\.googleapis\.com|\/api\/chat|\/api\/ai|\/api\/products\/.*\/notify/i.test(url)

      if ((isGet && !isExplicitBlocking) || isExplicitSilent || isChatbotRequest) {
        return originalFetch.apply(this, arguments)
      }

      // Generate action message for slow mutations (POST / PUT / DELETE)
      let msg = 'Processing update…'
      if (/\/api\/orders/i.test(url)) msg = 'Processing order…'
      else if (/\/api\/auth/i.test(url)) msg = 'Verifying authentication…'
      else if (/\/api\/user\/premium/i.test(url)) msg = 'Updating premium subscription…'
      else if (/\/api\/user\/profile-photo/i.test(url)) msg = 'Uploading profile photo…'

      const reqId = startLoading(null, msg, { blocking: true, debounceMs: 400 })

      try {
        const response = await originalFetch.apply(this, arguments)
        stopLoading(reqId)
        return response
      } catch (err) {
        stopLoading(reqId)
        if (err.name !== 'AbortError' && !navigator.onLine) {
          showError('Unable to connect to server. Please check your network connection.')
        }
        throw err
      }
    }

    return () => {
      window.fetch = originalFetch
    }
  }, [startLoading, stopLoading, showError])

  const value = {
    activeRequests,
    activeCount: activeRequests.size,
    showLoader,
    loadingMessage,
    globalError,
    isOnline,
    startLoading,
    stopLoading,
    trackPromise,
    showError,
    clearError
  }

  return (
    <LoadingContext.Provider value={value}>
      {children}
    </LoadingContext.Provider>
  )
}

export function useLoading() {
  const context = useContext(LoadingContext)
  if (!context) {
    throw new Error('useLoading must be used within a LoadingProvider')
  }
  return context
}
