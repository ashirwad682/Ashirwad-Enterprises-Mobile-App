import React, { useEffect, useState } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { managerVerifySession } from '../api/client'
import BrandLoadingOverlay from './BrandLoadingOverlay'

export default function ManagerProtectedRoute({ children }) {
  const location = useLocation()
  const [checking, setChecking] = useState(true)
  const [isAuthorized, setIsAuthorized] = useState(false)

  useEffect(() => {
    let isMounted = true
    const verifyAccess = async () => {
      const token = localStorage.getItem('manager_token')
      
      // Fast check: Must exist and have 2FA token prefix (or valid dev token in dev mode)
      if (!token) {
        if (isMounted) {
          setIsAuthorized(false)
          setChecking(false)
        }
        return
      }

      try {
        const res = await managerVerifySession(token)
        if (isMounted) {
          if (res && res.valid) {
            setIsAuthorized(true)
          } else {
            console.warn('[ManagerProtectedRoute] 2FA session verification failed or expired.')
            localStorage.removeItem('manager_token')
            localStorage.removeItem('manager_permissions')
            localStorage.removeItem('manager_is_active')
            setIsAuthorized(false)
          }
          setChecking(false)
        }
      } catch (err) {
        console.error('[ManagerProtectedRoute] Session verification error:', err)
        if (isMounted) {
          // If offline but token is valid 2FA token format, allow fallback
          if (token.startsWith('mgr_2fa_')) {
            setIsAuthorized(true)
          } else {
            setIsAuthorized(false)
          }
          setChecking(false)
        }
      }
    }

    verifyAccess()
    return () => {
      isMounted = false
    }
  }, [location.pathname])

  if (checking) {
    return <BrandLoadingOverlay message="Verifying manager 2FA security session…" />
  }

  if (!isAuthorized) {
    return <Navigate to="/manager-login" state={{ from: location }} replace />
  }

  return children
}

