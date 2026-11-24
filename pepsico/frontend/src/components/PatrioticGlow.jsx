import React from 'react'
import { useLocation } from 'react-router-dom'
import { motion } from 'framer-motion'

const glows = [
  { id: 1, color: 'var(--brand-saffron)', top: '15%', left: '-10%', size: 360, duration: 16 },
  { id: 2, color: 'var(--brand-green)', top: '65%', left: '-8%', size: 360, duration: 18 },
  { id: 3, color: 'var(--brand-amber)', top: '35%', left: '65%', size: 360, duration: 22 },
  { id: 4, color: 'var(--brand-navy)', top: '80%', left: '58%', size: 440, duration: 26 }
]

export default function PatrioticGlow() {
  const { pathname } = useLocation()
  const hideGlow = pathname === '/'
    || pathname === '/about'
    || pathname === '/contact'
    || pathname === '/login'
    || pathname === '/register'
    || pathname === '/reset-password'
    || pathname === '/delivery-login'
    || pathname === '/delivery-reset-password'
    || pathname === '/warehouse-login'
    || pathname === '/warehouse'
    || pathname === '/manager-login'
    || pathname === '/manager-password-reset'
    || pathname === '/terms'
    || pathname === '/terms-conditions'
    || pathname === '/privacy'
    || pathname === '/privacy-policy'
    || pathname === '/shipping'
    || pathname === '/shipping-policy'
    || pathname === '/refund-policy'
    || pathname === '/return-refund-policy'
    || pathname.startsWith('/admin')
    || pathname.startsWith('/dashboard')
    || pathname.startsWith('/manager-dashboard')
    || pathname.startsWith('/warehouse-dashboard')
    || pathname.startsWith('/delivery-dashboard')
    || pathname.startsWith('/support')
    || pathname.startsWith('/verify')
    || pathname === '/ai-information'

  if (hideGlow) return null

  return (
    <div className="patriotic-glow no-print" aria-hidden="true" style={{ position: 'fixed', inset: 0, pointerEvents: 'none', zIndex: 0, overflow: 'hidden' }}>
      {glows.map((glow) => (
        <motion.div
          key={glow.id}
          initial={{ opacity: 0.45, scale: 0.9 }}
          animate={{ opacity: [0.32, 0.48, 0.36], scale: [0.92, 1.04, 0.98] }}
          transition={{ duration: glow.duration, repeat: Infinity, repeatType: 'mirror', ease: 'easeInOut', delay: glow.id * 0.4 }}
          style={{
            position: 'absolute',
            top: glow.top,
            left: glow.left,
            width: glow.size,
            height: glow.size,
            background: `radial-gradient(circle, ${glow.color} 0%, transparent 70%)`,
            filter: 'blur(120px)'
          }}
        />
      ))}
    </div>
  )
}
