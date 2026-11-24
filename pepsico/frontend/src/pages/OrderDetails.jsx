import React from 'react'
import { useLocation, Link } from 'react-router-dom'
import { motion } from 'framer-motion'

export default function OrderDetails() {
  const location = useLocation()
  const data = location.state

  if (!data) {
    return (
      <div style={{ maxWidth: 640, margin: '40px auto', padding: '0 16px' }}>
        <div className="card" style={{ padding: '36px 28px', textAlign: 'center', borderRadius: 20 }}>
          <div style={{
            width: 60,
            height: 60,
            borderRadius: '50%',
            background: '#fff7ed',
            color: '#ea580c',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: 28,
            marginBottom: 16
          }}>
            📦
          </div>
          <h3 style={{ margin: '0 0 8px', fontSize: 20, fontWeight: 800, color: '#0f172a' }}>Order Information</h3>
          <p style={{ color: '#64748b', fontSize: 14, margin: '0 0 20px', lineHeight: 1.5 }}>
            No recent order details found in the current session. Please review your active orders from your account dashboard.
          </p>
          <div style={{ display: 'flex', gap: 12, justifyContent: 'center', flexWrap: 'wrap' }}>
            <Link to="/dashboard/orders" className="btn" style={{ padding: '10px 20px', borderRadius: 10, fontWeight: 700 }}>
              View All Orders
            </Link>
            <Link to="/dashboard" className="btn-secondary" style={{ padding: '10px 20px', borderRadius: 10, fontWeight: 700 }}>
              Go to Dashboard
            </Link>
          </div>
        </div>
      </div>
    )
  }

  const { items = [], address = {}, subtotal = 0, discount = 0, total = 0, payment = {}, orderId, id } = data
  const orderRef = orderId || id || ('ORD-' + Math.random().toString(36).substring(2, 8).toUpperCase())

  return (
    <div style={{ maxWidth: 760, margin: '24px auto 48px', padding: '0 16px' }}>
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35 }}
      >
        {/* Success Header */}
        <div style={{
          background: 'linear-gradient(135deg, #f0fdf4 0%, #ecfdf5 100%)',
          border: '1.5px solid #bbf7d0',
          borderRadius: 20,
          padding: '28px 24px',
          marginBottom: 20,
          display: 'flex',
          alignItems: 'center',
          gap: 18,
          flexWrap: 'wrap'
        }}>
          <div style={{
            width: 52,
            height: 52,
            borderRadius: '50%',
            background: '#16a34a',
            color: '#ffffff',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: 26,
            fontWeight: 900,
            boxShadow: '0 4px 12px rgba(22, 163, 74, 0.25)',
            flexShrink: 0
          }}>
            ✓
          </div>
          <div style={{ flex: 1, minWidth: 220 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <h2 style={{ margin: 0, fontSize: 22, fontWeight: 900, color: '#14532d' }}>Order Placed Successfully!</h2>
              <span style={{
                background: '#dcfce7',
                color: '#15803d',
                fontSize: 12,
                fontWeight: 800,
                padding: '3px 9px',
                borderRadius: 999,
                border: '1px solid #86efac'
              }}>
                Payment Confirmed
              </span>
            </div>
            <p style={{ color: '#166534', margin: '6px 0 0', fontSize: 13, lineHeight: 1.5 }}>
              Your wholesale order <strong style={{ fontFamily: 'monospace', letterSpacing: '0.4px' }}>#{orderRef}</strong> is scheduled for dispatch.
            </p>
          </div>
        </div>

        {/* Order Summary & Pricing */}
        <div className="card" style={{ padding: '24px', marginBottom: 18, borderRadius: 18 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16, borderBottom: '1px solid #f1f5f9', paddingBottom: 12 }}>
            <h3 style={{ margin: 0, fontSize: 16, fontWeight: 800, color: '#0f172a' }}>Payment & Order Summary</h3>
            <span style={{ fontSize: 12, color: '#64748b', fontWeight: 600 }}>{items.length} {items.length === 1 ? 'item' : 'items'}</span>
          </div>

          <div style={{ display: 'grid', gap: 10, fontSize: 14 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', color: '#475569' }}>
              <span>Catalog Subtotal</span>
              <span style={{ fontWeight: 600, color: '#0f172a' }}>₹{Number(subtotal).toFixed(2)}</span>
            </div>
            {discount > 0 && (
              <div style={{ display: 'flex', justifyContent: 'space-between', color: '#16a34a' }}>
                <span>Discounts & Slabs</span>
                <span style={{ fontWeight: 700 }}>− ₹{Number(discount).toFixed(2)}</span>
              </div>
            )}
            <div style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              fontWeight: 900,
              fontSize: 18,
              borderTop: '1.5px dashed #e2e8f0',
              paddingTop: 12,
              marginTop: 4
            }}>
              <span style={{ color: '#0f172a' }}>Total Amount</span>
              <span style={{ color: '#ff671f' }}>₹{Number(total).toFixed(2)}</span>
            </div>
          </div>
        </div>

        {/* Delivery Address */}
        <div className="card" style={{ padding: '24px', marginBottom: 18, borderRadius: 18 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
            <span style={{ fontSize: 18 }}>📍</span>
            <h3 style={{ margin: 0, fontSize: 16, fontWeight: 800, color: '#0f172a' }}>Delivery Address</h3>
          </div>
          <div style={{
            background: '#f8fafc',
            border: '1px solid #e2e8f0',
            borderRadius: 12,
            padding: '14px 16px',
            fontSize: 14,
            color: '#334155',
            lineHeight: 1.6
          }}>
            {address.address_line && <div>{address.address_line}</div>}
            {(address.district || address.state) && (
              <div>
                {address.district ? `${address.district}, ` : ''}{address.state || ''}
                {address.pincode ? ` - ${address.pincode}` : ''}
              </div>
            )}
            {address.phone && <div style={{ color: '#64748b', fontSize: 13, marginTop: 4 }}>Phone: {address.phone}</div>}
          </div>
        </div>

        {/* Ordered Items List */}
        <div className="card" style={{ padding: '24px', marginBottom: 24, borderRadius: 18 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
            <span style={{ fontSize: 18 }}>📦</span>
            <h3 style={{ margin: 0, fontSize: 16, fontWeight: 800, color: '#0f172a' }}>Ordered Items</h3>
          </div>
          <div style={{ display: 'grid', gap: 10 }}>
            {items.map((it, idx) => (
              <div
                key={idx}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: '10px 12px',
                  borderRadius: 10,
                  background: '#fcfcfc',
                  border: '1px solid #f1f5f9',
                  gap: 12
                }}
              >
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontWeight: 700, fontSize: 14, color: '#0f172a', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {it.name || it.product_name || `Item ${idx + 1}`}
                  </div>
                  <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>
                    ₹{Number(it.price || 0).toFixed(2)} × {it.qty || 1} {it.unit || 'cases'}
                    {it.mrp && <span style={{ marginLeft: 6, color: '#94a3b8' }}>(MRP ₹{it.mrp})</span>}
                  </div>
                </div>
                <div style={{ fontWeight: 800, fontSize: 15, color: '#0a1d53', flexShrink: 0 }}>
                  ₹{(Number(it.price || 0) * Number(it.qty || 1)).toFixed(2)}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Navigation CTAs */}
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
          <Link
            to="/track-order"
            className="btn"
            style={{
              padding: '12px 24px',
              borderRadius: 12,
              fontWeight: 800,
              fontSize: 14,
              textDecoration: 'none'
            }}
          >
            Track Order Live →
          </Link>
          <Link
            to="/dashboard"
            className="btn-secondary"
            style={{
              padding: '12px 24px',
              borderRadius: 12,
              fontWeight: 700,
              fontSize: 14,
              textDecoration: 'none'
            }}
          >
            Back to Dashboard
          </Link>
        </div>
      </motion.div>
    </div>
  )
}
