import React, { useState, useEffect, useRef } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { supabase } from '../../lib/supabaseClient'
import DeliveryJourneyModal from '../../components/DeliveryJourneyModal'

const API_BASE = import.meta.env.VITE_API_BASE ? import.meta.env.VITE_API_BASE.replace(/\/$/, '') : (import.meta.env.PROD ? '' : 'http://localhost:5001')

// Delivery stages sequence
const STAGES = [
  { key: 'pending', label: 'Placed', icon: '📝', color: '#64748b' },
  { key: 'assigned', label: 'Assigned', icon: '👤', color: '#2563eb' },
  { key: 'packed', label: 'Packed', icon: '📦', color: '#d97706' },
  { key: 'dispatched', label: 'Dispatched', icon: '🚚', color: '#0284c7' },
  { key: 'out_for_delivery', label: 'Out for Delivery', icon: '🛵', color: '#7c3aed' },
  { key: 'delivered', label: 'Delivered', icon: '🎉', color: '#16a34a' }
]

const statusStyles = {
  pending: { bg: '#f1f5f9', color: '#64748b', label: 'Order Placed' },
  assigned: { bg: '#dbeafe', color: '#1e40af', label: 'Driver Assigned' },
  packed: { bg: '#fef3c7', color: '#92400e', label: 'Packed & Loaded' },
  dispatched: { bg: '#e0f2fe', color: '#0369a1', label: 'Dispatched' },
  out_for_delivery: { bg: '#f3e8ff', color: '#6b21a8', label: 'Out for Delivery' },
  delivered: { bg: '#dcfce7', color: '#166534', label: 'Delivered' },
  cancelled: { bg: '#fee2e2', color: '#991b1b', label: 'Cancelled' }
}

export default function ShipmentTrackingTab({ adminKey }) {
  const [orders, setOrders] = useState([])
  const [partners, setPartners] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  
  // Filtering & Search states
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedStatus, setSelectedStatus] = useState('All')
  const [selectedMethod, setSelectedMethod] = useState('All')
  
  // Detailed tracking modal state
  const [trackedOrder, setTrackedOrder] = useState(null)
  
  // Auto-refresh state
  const [isAutoRefresh, setIsAutoRefresh] = useState(true)
  const timerRef = useRef(null)

  const authHeaders = {
    'x-admin-api-key': adminKey,
    'x-admin-key': adminKey
  }

  // Fetch orders and delivery partners
  const fetchData = async (silent = false) => {
    if (!silent) {
      setLoading(true)
      setError(null)
    }
    try {
      // 1. Fetch admin orders from API
      const ordersRes = await fetch(`${API_BASE}/api/admin/orders`, { headers: authHeaders })
      if (!ordersRes.ok) throw new Error('Failed to fetch shipments')
      const ordersData = await ordersRes.json()
      
      // Filter out non-shipments (or keep all but normalize their progress state)
      const normalizedOrders = (Array.isArray(ordersData) ? ordersData : []).map(order => {
        // Safe mapping of delivery status
        let devStatus = (order.delivery_status || order.status || 'pending').toLowerCase().replace(/[-\s]+/g, '_')
        if (order.status === 'Cancelled') {
          devStatus = 'cancelled'
        }
        return {
          ...order,
          normalized_delivery_status: devStatus
        }
      })
      
      setOrders(normalizedOrders)

      // 2. Fetch delivery partners for quick lookup/assignment check
      const partnersRes = await fetch(`${API_BASE}/api/admin/delivery-partners`, { headers: authHeaders })
      if (partnersRes.ok) {
        const partnersData = await partnersRes.json()
        setPartners(Array.isArray(partnersData) ? partnersData : [])
      }
    } catch (err) {
      console.error('Shipment tracking fetch error:', err)
      if (!silent) {
        setError(err.message || 'An error occurred while loading shipments')
      }
    } finally {
      if (!silent) setLoading(false)
    }
  }

  // Initial load
  useEffect(() => {
    if (adminKey) {
      fetchData()
    }
  }, [adminKey])

  // Polling for real-time updates
  useEffect(() => {
    if (isAutoRefresh) {
      timerRef.current = setInterval(() => {
        fetchData(true)
      }, 8000)
    } else {
      if (timerRef.current) clearInterval(timerRef.current)
    }
    return () => {
      if (timerRef.current) clearInterval(timerRef.current)
    }
  }, [isAutoRefresh, adminKey])

  // Helpers to compute progress indices
  const getStageIndex = (status) => {
    return STAGES.findIndex(s => s.key === status)
  }

  // Filtered shipments logic
  const filteredOrders = orders.filter(order => {
    // 1. Search Query Match (Order ID, User Name, User Email)
    const query = searchQuery.trim().toLowerCase()
    const matchesQuery = !query || 
      order.id.toLowerCase().includes(query) ||
      (order.users?.full_name || '').toLowerCase().includes(query) ||
      (order.users?.email || '').toLowerCase().includes(query)

    // 2. Status Match
    const matchesStatus = selectedStatus === 'All' || 
      (selectedStatus === 'Pending Assignment' && !order.delivery_partner_id && order.normalized_delivery_status !== 'cancelled' && order.normalized_delivery_status !== 'delivered') ||
      (selectedStatus === 'In Transit' && ['assigned', 'packed', 'dispatched', 'out_for_delivery'].includes(order.normalized_delivery_status)) ||
      (selectedStatus === 'Concluded' && ['delivered', 'cancelled'].includes(order.normalized_delivery_status)) ||
      order.normalized_delivery_status === selectedStatus.toLowerCase().replace(/[-\s]+/g, '_')

    // 3. Shipping Method Match
    const isPickup = Boolean(order.pickup_order) || String(order.shipping_method).toLowerCase() === 'pickup_drive'
    const methodStr = isPickup ? 'pickup' : (Number(order.shipping_fee) > 0 ? 'express' : 'standard')
    const matchesMethod = selectedMethod === 'All' || selectedMethod.toLowerCase() === methodStr

    return matchesQuery && matchesStatus && matchesMethod
  })

  // Summary Metrics calculation
  const totalCount = orders.length
  const pendingAssignCount = orders.filter(o => !o.delivery_partner_id && o.normalized_delivery_status !== 'cancelled' && o.normalized_delivery_status !== 'delivered').length
  const inTransitCount = orders.filter(o => ['assigned', 'packed', 'dispatched', 'out_for_delivery'].includes(o.normalized_delivery_status)).length
  const deliveredCount = orders.filter(o => o.normalized_delivery_status === 'delivered').length

  const getAvatarInitials = (name) => {
    if (!name) return '?'
    const parts = name.split(' ')
    return parts.map(p => p[0]).slice(0, 2).join('').toUpperCase()
  }

  return (
    <div style={{ padding: '8px 0', minHeight: '80vh', display: 'flex', flexDirection: 'column', gap: 28 }}>
      
      {/* 1. Metric Cards Grid */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 24 }}>
        {/* Metric 1: Total Shipments */}
        <div style={{
          background: 'linear-gradient(135deg, #ffffff 0%, #f8fafc 100%)',
          borderRadius: 24,
          padding: '24px 28px',
          boxShadow: '0 20px 40px -15px rgba(37, 99, 235, 0.06)',
          border: '1px solid #e2e8f0',
          borderTop: '5px solid #2563eb',
          display: 'flex',
          alignItems: 'center',
          gap: 20,
          position: 'relative',
          overflow: 'hidden'
        }}>
          <div style={{ position: 'absolute', right: -6, bottom: -12, fontSize: 80, opacity: 0.04, userSelect: 'none', pointerEvents: 'none' }}>📦</div>
          <div style={{
            width: 52,
            height: 52,
            borderRadius: 16,
            background: 'rgba(37, 99, 235, 0.08)',
            color: '#2563eb',
            display: 'grid',
            placeItems: 'center',
            fontSize: 22
          }}>
            📦
          </div>
          <div>
            <div style={{ fontSize: 11, fontWeight: 800, color: '#64748b', textTransform: 'uppercase', letterSpacing: 0.8 }}>Total Shipments</div>
            <div style={{ fontSize: 34, fontWeight: 900, color: '#0f172a', marginTop: 4 }}>{totalCount}</div>
          </div>
        </div>

        {/* Metric 2: Pending Assignment */}
        <div style={{
          background: 'linear-gradient(135deg, #ffffff 0%, #f8fafc 100%)',
          borderRadius: 24,
          padding: '24px 28px',
          boxShadow: '0 20px 40px -15px rgba(217, 119, 6, 0.06)',
          border: '1px solid #e2e8f0',
          borderTop: '5px solid #d97706',
          display: 'flex',
          alignItems: 'center',
          gap: 20,
          position: 'relative',
          overflow: 'hidden'
        }}>
          <div style={{ position: 'absolute', right: -6, bottom: -12, fontSize: 80, opacity: 0.04, userSelect: 'none', pointerEvents: 'none' }}>⚠️</div>
          <div style={{
            width: 52,
            height: 52,
            borderRadius: 16,
            background: 'rgba(217, 119, 6, 0.08)',
            color: '#d97706',
            display: 'grid',
            placeItems: 'center',
            fontSize: 22
          }}>
            ⚠️
          </div>
          <div>
            <div style={{ fontSize: 11, fontWeight: 800, color: '#64748b', textTransform: 'uppercase', letterSpacing: 0.8 }}>Pending Drivers</div>
            <div style={{ fontSize: 34, fontWeight: 900, color: '#d97706', marginTop: 4 }}>{pendingAssignCount}</div>
          </div>
        </div>

        {/* Metric 3: In Transit */}
        <div style={{
          background: 'linear-gradient(135deg, #ffffff 0%, #f8fafc 100%)',
          borderRadius: 24,
          padding: '24px 28px',
          boxShadow: '0 20px 40px -15px rgba(124, 58, 237, 0.06)',
          border: '1px solid #e2e8f0',
          borderTop: '5px solid #7c3aed',
          display: 'flex',
          alignItems: 'center',
          gap: 20,
          position: 'relative',
          overflow: 'hidden'
        }}>
          <div style={{ position: 'absolute', right: -6, bottom: -12, fontSize: 80, opacity: 0.04, userSelect: 'none', pointerEvents: 'none' }}>🚚</div>
          <div style={{
            width: 52,
            height: 52,
            borderRadius: 16,
            background: 'rgba(124, 58, 237, 0.08)',
            color: '#7c3aed',
            display: 'grid',
            placeItems: 'center',
            fontSize: 22
          }}>
            🚚
          </div>
          <div>
            <div style={{ fontSize: 11, fontWeight: 800, color: '#64748b', textTransform: 'uppercase', letterSpacing: 0.8 }}>In Transit</div>
            <div style={{ fontSize: 34, fontWeight: 900, color: '#7c3aed', marginTop: 4 }}>{inTransitCount}</div>
          </div>
        </div>

        {/* Metric 4: Delivered */}
        <div style={{
          background: 'linear-gradient(135deg, #ffffff 0%, #f8fafc 100%)',
          borderRadius: 24,
          padding: '24px 28px',
          boxShadow: '0 20px 40px -15px rgba(22, 163, 74, 0.06)',
          border: '1px solid #e2e8f0',
          borderTop: '5px solid #16a34a',
          display: 'flex',
          alignItems: 'center',
          gap: 20,
          position: 'relative',
          overflow: 'hidden'
        }}>
          <div style={{ position: 'absolute', right: -6, bottom: -12, fontSize: 80, opacity: 0.04, userSelect: 'none', pointerEvents: 'none' }}>🎉</div>
          <div style={{
            width: 52,
            height: 52,
            borderRadius: 16,
            background: 'rgba(22, 163, 74, 0.08)',
            color: '#16a34a',
            display: 'grid',
            placeItems: 'center',
            fontSize: 22
          }}>
            🎉
          </div>
          <div>
            <div style={{ fontSize: 11, fontWeight: 800, color: '#64748b', textTransform: 'uppercase', letterSpacing: 0.8 }}>Concluded</div>
            <div style={{ fontSize: 34, fontWeight: 900, color: '#16a34a', marginTop: 4 }}>{deliveredCount}</div>
          </div>
        </div>
      </div>

      {/* 2. Search, Status, and Controls Bar */}
      <div style={{
        background: '#ffffff',
        borderRadius: 24,
        padding: '24px 28px',
        boxShadow: '0 15px 35px -5px rgba(0,0,0,0.02)',
        border: '1px solid #e2e8f0',
        display: 'flex',
        flexDirection: 'column',
        gap: 20
      }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 20, alignItems: 'center', justifyContent: 'space-between' }}>
          {/* Search bar */}
          <div style={{ position: 'relative', flex: 1, minWidth: 280 }}>
            <span style={{ position: 'absolute', left: 18, top: '50%', transform: 'translateY(-50%)', fontSize: 18, pointerEvents: 'none' }}>🔍</span>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search order reference, client name..."
              style={{
                width: '100%',
                padding: '14px 16px 14px 52px',
                borderRadius: 16,
                border: '1px solid #cbd5e1',
                fontSize: 14,
                outline: 'none',
                transition: 'all 0.2s',
                color: '#1e293b',
                boxShadow: '0 2px 8px rgba(0, 0, 0, 0.02)'
              }}
              onFocus={(e) => e.target.style.borderColor = '#2563eb'}
              onBlur={(e) => e.target.style.borderColor = '#cbd5e1'}
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                style={{ position: 'absolute', right: 18, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', fontSize: 16, color: '#94a3b8' }}
              >
                ✕
              </button>
            )}
          </div>

          {/* Controls: Shipping Method & AutoRefresh */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 20, flexWrap: 'wrap' }}>
            {/* Method Select */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span style={{ fontSize: 13, fontWeight: 800, color: '#475569' }}>Type:</span>
              <select
                value={selectedMethod}
                onChange={(e) => setSelectedMethod(e.target.value)}
                style={{
                  padding: '12px 16px',
                  borderRadius: 14,
                  border: '1px solid #cbd5e1',
                  fontSize: 13,
                  background: '#ffffff',
                  outline: 'none',
                  color: '#1e293b',
                  fontWeight: 700,
                  cursor: 'pointer',
                  boxShadow: '0 2px 8px rgba(0, 0, 0, 0.02)'
                }}
              >
                <option value="All">All Methods</option>
                <option value="Standard">Standard Delivery</option>
                <option value="Express">Express Delivery</option>
                <option value="Pickup">Self Pickup</option>
              </select>
            </div>

            {/* Auto refresh toggle */}
            <label style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', userSelect: 'none', fontSize: 13, fontWeight: 800, color: '#475569' }}>
              <input
                type="checkbox"
                checked={isAutoRefresh}
                onChange={(e) => setIsAutoRefresh(e.target.checked)}
                style={{ width: 18, height: 18, accentColor: '#2563eb', cursor: 'pointer' }}
              />
              Live Tracking {isAutoRefresh && <span style={{ color: '#16a34a', display: 'inline-flex', alignItems: 'center', gap: 4 }}>🟢 <span style={{ fontSize: 10, fontWeight: 700 }}>Active</span></span>}
            </label>

            {/* Refresh Button */}
            <button
              onClick={() => fetchData()}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                padding: '12px 18px',
                borderRadius: 14,
                border: '1px solid #cbd5e1',
                background: '#ffffff',
                cursor: 'pointer',
                fontSize: 13,
                fontWeight: 700,
                color: '#475569',
                transition: 'all 0.2s',
                boxShadow: '0 2px 8px rgba(0, 0, 0, 0.02)'
              }}
              onMouseEnter={(e) => e.currentTarget.style.background = '#f8fafc'}
              onMouseLeave={(e) => e.currentTarget.style.background = '#ffffff'}
            >
              🔄 Refresh
            </button>
          </div>
        </div>

        {/* Filter Pills */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, borderTop: '1px solid #f1f5f9', paddingTop: 20 }}>
          {['All', 'Pending', 'Pending Assignment', 'In Transit', 'Concluded'].map((statusOption) => {
            const isActive = selectedStatus === statusOption
            return (
              <button
                key={statusOption}
                onClick={() => setSelectedStatus(statusOption)}
                style={{
                  padding: '10px 20px',
                  borderRadius: 24,
                  border: 'none',
                  background: isActive ? '#2563eb' : '#f1f5f9',
                  color: isActive ? '#ffffff' : '#475569',
                  fontSize: 13,
                  fontWeight: 700,
                  cursor: 'pointer',
                  transition: 'all 0.2s cubic-bezier(0.4, 0, 0.2, 1)',
                  boxShadow: isActive ? '0 8px 20px -6px rgba(37, 99, 235, 0.35)' : 'none'
                }}
              >
                {statusOption}
              </button>
            )
          })}
        </div>
      </div>

      {/* 3. Shipment List Grid */}
      {loading ? (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '40vh', gap: 16 }}>
          <div style={{ fontSize: 36 }} className="animate-spin">⏳</div>
          <div style={{ color: '#64748b', fontWeight: 700, letterSpacing: 0.5 }}>Synchronizing active delivery routes...</div>
        </div>
      ) : error ? (
        <div style={{ background: '#fef2f2', border: '1px solid #fee2e2', borderRadius: 24, padding: 32, textAlign: 'center', color: '#991b1b', boxShadow: '0 10px 30px rgba(239, 68, 68, 0.05)' }}>
          <div style={{ fontSize: 36, marginBottom: 12 }}>❌</div>
          <h4 style={{ margin: 0, fontWeight: 800, fontSize: 16 }}>Failed to Sync Shipments</h4>
          <p style={{ marginTop: 6, fontSize: 13, color: '#b91c1c' }}>{error}</p>
          <button onClick={() => fetchData()} style={{ marginTop: 16, padding: '10px 20px', borderRadius: 12, border: 'none', background: '#dc2626', color: '#fff', fontWeight: 700, cursor: 'pointer', boxShadow: '0 4px 12px rgba(220, 38, 38, 0.2)' }}>
            Reconnect Server
          </button>
        </div>
      ) : filteredOrders.length === 0 ? (
        <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 24, padding: '72px 24px', textAlign: 'center', boxShadow: '0 15px 35px -5px rgba(0,0,0,0.01)' }}>
          <div style={{ fontSize: 52, marginBottom: 16 }}>🔍</div>
          <h3 style={{ margin: 0, fontSize: 20, color: '#0f172a', fontWeight: 900 }}>No Trackable Shipments</h3>
          <p style={{ color: '#64748b', fontSize: 14, marginTop: 8, maxWidth: 380, marginInline: 'auto', lineHeight: 1.6 }}>
            There are currently no shipments match your queries. Modify your filter parameters or search terms.
          </p>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          {filteredOrders.map(order => {
            const isPickup = Boolean(order.pickup_order) || String(order.shipping_method).toLowerCase() === 'pickup_drive'
            const currentStage = order.normalized_delivery_status
            const currentStageIdx = getStageIndex(currentStage)
            const isCancelled = currentStage === 'cancelled'
            
            const badge = statusStyles[currentStage] || { bg: '#f1f5f9', color: '#64748b', label: currentStage }
            
            // Calculate step progress percentage
            const progressPercent = currentStageIdx >= 0 ? (currentStageIdx / (STAGES.length - 1)) * 100 : 0

            return (
              <motion.div
                key={order.id}
                layout
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                style={{
                  background: '#ffffff',
                  border: '1px solid #e2e8f0',
                  borderRadius: 24,
                  padding: 28,
                  boxShadow: '0 15px 35px -5px rgba(15, 23, 42, 0.03)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 24,
                  transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
                  position: 'relative',
                  overflow: 'hidden'
                }}
                whileHover={{
                  y: -4,
                  borderColor: isCancelled ? '#fca5a5' : (isPickup ? '#fcd34d' : '#93c5fd'),
                  boxShadow: '0 25px 50px -12px rgba(15, 23, 42, 0.08)'
                }}
              >
                {/* Visual side accent border */}
                <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 6, background: isCancelled ? '#ef4444' : (isPickup ? '#f59e0b' : '#2563eb') }} />

                {/* Card Top: Order info & Status */}
                <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 16 }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <span style={{
                        fontSize: 16,
                        fontWeight: 900,
                        color: '#0f172a',
                        fontFamily: 'monospace, Courier New',
                        background: '#f8fafc',
                        padding: '4px 10px',
                        borderRadius: 8,
                        border: '1px solid #e2e8f0'
                      }}>
                        #{order.id.slice(0, 8).toUpperCase()}
                      </span>
                      <button
                        onClick={() => {
                          navigator.clipboard.writeText(order.id)
                          alert('Copied Order ID to clipboard!')
                        }}
                        title="Copy Full ID"
                        style={{
                          background: '#f1f5f9',
                          border: 'none',
                          cursor: 'pointer',
                          fontSize: 12,
                          width: 28,
                          height: 28,
                          borderRadius: 8,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          transition: 'background 0.2s'
                        }}
                        onMouseEnter={(e) => e.currentTarget.style.background = '#e2e8f0'}
                        onMouseLeave={(e) => e.currentTarget.style.background = '#f1f5f9'}
                      >
                        📋
                      </button>
                    </div>
                    <div style={{ fontSize: 12, color: '#94a3b8', fontWeight: 600, marginTop: 6 }}>
                      🕒 {new Date(order.created_at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    {/* Method Badge */}
                    <span style={{
                      padding: '8px 16px',
                      borderRadius: 14,
                      fontSize: 11,
                      fontWeight: 800,
                      textTransform: 'uppercase',
                      letterSpacing: 0.5,
                      background: isPickup ? '#fff7ed' : (Number(order.shipping_fee) > 0 ? '#faf5ff' : '#eff6ff'),
                      color: isPickup ? '#c2410c' : (Number(order.shipping_fee) > 0 ? '#7e22ce' : '#1d4ed8')
                    }}>
                      {isPickup ? '🏬 Self Pickup' : (Number(order.shipping_fee) > 0 ? '⚡ Express' : '🚛 Standard')}
                    </span>
                    
                    {/* Status Badge */}
                    <span style={{
                      padding: '8px 16px',
                      borderRadius: 14,
                      fontSize: 11,
                      fontWeight: 800,
                      background: badge.bg,
                      color: badge.color,
                      textTransform: 'uppercase',
                      letterSpacing: 0.5
                    }}>
                      {badge.label}
                    </span>
                  </div>
                </div>

                {/* Card Middle: Customer, Partner & Price Details */}
                <div style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                  gap: 24,
                  borderTop: '1px solid #f1f5f9',
                  borderBottom: '1px solid #f1f5f9',
                  padding: '20px 0'
                }}>
                  {/* Customer Info */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                    <div style={{
                      width: 48,
                      height: 48,
                      borderRadius: '50%',
                      background: 'linear-gradient(135deg, #6366f1 0%, #a855f7 100%)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: 14,
                      fontWeight: 800,
                      color: '#ffffff',
                      boxShadow: '0 4px 10px rgba(99, 102, 241, 0.2)'
                    }}>
                      {getAvatarInitials(order.users?.full_name)}
                    </div>
                    <div>
                      <div style={{ fontSize: 11, fontWeight: 800, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: 0.5 }}>Client</div>
                      <div style={{ fontSize: 14, fontWeight: 800, color: '#1e293b', marginTop: 2 }}>{order.users?.full_name || 'Guest Account'}</div>
                      <div style={{ fontSize: 12, color: '#64748b', marginTop: 1 }}>{order.users?.email || 'No email attached'}</div>
                    </div>
                  </div>

                  {/* Logistics / Warehouse Info */}
                  <div>
                    <div style={{ fontSize: 11, fontWeight: 800, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: 0.5 }}>
                      {isPickup ? 'Warehouse Location' : 'Logistics Partner'}
                    </div>
                    {isPickup ? (
                      <div style={{ marginTop: 4 }}>
                        <div style={{ fontSize: 14, fontWeight: 800, color: '#1e293b' }}>
                          🏬 {order.pickup_warehouse?.name || 'Unassigned Depot'}
                        </div>
                        <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>
                          {order.pickup_warehouse?.address || 'Location Details Pending'}
                        </div>
                      </div>
                    ) : (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 4 }}>
                        {order.delivery_partner ? (
                          <div>
                            <div style={{ fontSize: 14, fontWeight: 800, color: '#1e293b' }}>
                              👤 {order.delivery_partner.name}
                            </div>
                            <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>
                              📍 Route: {order.delivery_partner.assigned_area || 'Standard Area'}
                            </div>
                          </div>
                        ) : isCancelled ? (
                          <div style={{ fontSize: 13, color: '#ef4444', fontWeight: 700, marginTop: 4 }}>N/A (Voided)</div>
                        ) : (
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '6px 12px', borderRadius: 10, background: '#fffbeb', color: '#d97706', fontSize: 12, fontWeight: 800, marginTop: 4 }}>
                            ⚠️ Unassigned Route
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Financials */}
                  <div>
                    <div style={{ fontSize: 11, fontWeight: 800, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: 0.5 }}>Financial Invoice</div>
                    <div style={{ fontSize: 20, fontWeight: 900, color: '#0f172a', marginTop: 2 }}>
                      ₹{(Number(order.total_amount) || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                    </div>
                    <div style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>
                      Method: <span style={{ fontWeight: 800, color: '#475569' }}>{order.payment_method || 'COD'}</span>
                    </div>
                  </div>
                </div>

                {/* Card Bottom: Inline Step Timeline or Concluded Alert */}
                {currentStage === 'delivered' || isCancelled ? (
                  <div style={{
                    background: isCancelled ? 'rgba(239, 68, 68, 0.03)' : 'rgba(22, 163, 74, 0.03)',
                    border: `1px solid ${isCancelled ? 'rgba(239, 68, 68, 0.12)' : 'rgba(22, 163, 74, 0.12)'}`,
                    borderRadius: 16,
                    padding: '16px 20px',
                    display: 'flex',
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 16,
                    marginTop: 4
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                      <div style={{
                        width: 36,
                        height: 36,
                        borderRadius: 12,
                        background: isCancelled ? 'rgba(239, 68, 68, 0.08)' : 'rgba(22, 163, 74, 0.08)',
                        color: isCancelled ? '#ef4444' : '#16a34a',
                        display: 'grid',
                        placeItems: 'center',
                        fontSize: 16
                      }}>
                        {isCancelled ? '🚫' : '✓'}
                      </div>
                      <div>
                        <span style={{ fontSize: 14, color: isCancelled ? '#991b1b' : '#15803d', fontWeight: 800 }}>
                          {isCancelled ? 'Shipment Concluded (Cancelled)' : 'Shipment Concluded (Delivered)'}
                        </span>
                        <div style={{ fontSize: 12, color: isCancelled ? '#ef4444' : '#166534', marginTop: 2, fontWeight: 500 }}>
                          {isCancelled 
                            ? 'This shipping process was aborted and no further action is required.' 
                            : 'Order delivery confirmed and completed successfully.'
                          }
                        </div>
                      </div>
                    </div>
                    {currentStage === 'delivered' && order.delivered_at && (
                      <span style={{ fontSize: 12, color: '#166534', fontWeight: 700, background: 'rgba(22, 163, 74, 0.08)', padding: '6px 12px', borderRadius: 10 }}>
                        Completed: {new Date(order.delivered_at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}
                      </span>
                    )}
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 16, marginTop: 4 }}>
                    <div style={{ fontSize: 11, fontWeight: 800, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: 0.8 }}>
                      Shipment Journey Progress
                    </div>
                    
                    {/* Stepper Track */}
                    <div style={{ position: 'relative', height: 4, background: '#e2e8f0', borderRadius: 2, margin: '24px 20px 12px 20px' }}>
                      {/* Active progress fill */}
                      <div style={{
                        position: 'absolute',
                        left: 0,
                        top: 0,
                        height: '100%',
                        width: `${progressPercent}%`,
                        background: '#16a34a',
                        borderRadius: 2,
                        transition: 'width 0.4s cubic-bezier(0.4, 0, 0.2, 1)'
                      }} />

                      {/* Stepper Nodes */}
                      {STAGES.map((stage, idx) => {
                        const stageRank = getStageIndex(stage.key)
                        const isCompleted = stageRank <= currentStageIdx
                        const isActive = stage.key === currentStage
                        
                        return (
                          <div
                            key={stage.key}
                            style={{
                              position: 'absolute',
                              left: `${(idx / (STAGES.length - 1)) * 100}%`,
                              top: '50%',
                              transform: 'translate(-50%, -50%)',
                              display: 'flex',
                              flexDirection: 'column',
                              alignItems: 'center',
                              zIndex: 2
                            }}
                          >
                            {/* Circle Node */}
                            <div style={{
                              width: 32,
                              height: 32,
                              borderRadius: '50%',
                              background: isCompleted ? '#16a34a' : '#ffffff',
                              border: `2px solid ${isCompleted ? '#16a34a' : isActive ? '#2563eb' : '#cbd5e1'}`,
                              color: isCompleted ? '#ffffff' : '#64748b',
                              display: 'grid',
                              placeItems: 'center',
                              fontSize: 14,
                              fontWeight: 800,
                              boxShadow: isActive ? '0 0 0 6px rgba(37, 99, 235, 0.15)' : '0 4px 10px rgba(0,0,0,0.03)',
                              transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
                              cursor: 'default'
                            }}
                            title={stage.label}
                            >
                              {isCompleted ? '✓' : stage.icon}
                            </div>

                            {/* Label */}
                            <span style={{
                              fontSize: 11,
                              fontWeight: isActive || isCompleted ? 800 : 600,
                              color: isActive ? '#2563eb' : isCompleted ? '#15803d' : '#64748b',
                              marginTop: 10,
                              whiteSpace: 'nowrap',
                              textAlign: 'center'
                            }}>
                              {stage.label}
                            </span>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                )}

                {/* Action buttons */}
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 12, marginTop: 12 }}>
                  <button
                    onClick={() => setTrackedOrder(order)}
                    style={{
                      padding: '12px 20px',
                      borderRadius: 14,
                      border: currentStage === 'delivered' || isCancelled ? '1px solid #cbd5e1' : 'none',
                      background: currentStage === 'delivered' || isCancelled ? '#ffffff' : 'linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%)',
                      color: currentStage === 'delivered' || isCancelled ? '#475569' : '#ffffff',
                      fontSize: 13,
                      fontWeight: 800,
                      cursor: 'pointer',
                      boxShadow: currentStage === 'delivered' || isCancelled ? 'none' : '0 6px 20px -4px rgba(37, 99, 235, 0.3)',
                      transition: 'all 0.2s cubic-bezier(0.4, 0, 0.2, 1)'
                    }}
                    onMouseEnter={(e) => {
                      if (currentStage === 'delivered' || isCancelled) {
                        e.currentTarget.style.background = '#f8fafc'
                        e.currentTarget.style.color = '#0f172a'
                        e.currentTarget.style.borderColor = '#94a3b8'
                      } else {
                        e.currentTarget.style.transform = 'translateY(-1px)'
                      }
                    }}
                    onMouseLeave={(e) => {
                      if (currentStage === 'delivered' || isCancelled) {
                        e.currentTarget.style.background = '#ffffff'
                        e.currentTarget.style.color = '#475569'
                        e.currentTarget.style.borderColor = '#cbd5e1'
                      } else {
                        e.currentTarget.style.transform = 'none'
                      }
                    }}
                  >
                    🗺️ Detailed Journey Logs
                  </button>
                </div>
              </motion.div>
            )
          })}
        </div>
      )}

      {/* 4. Display Journey Modal if selected */}
      <AnimatePresence>
        {trackedOrder && (
          <DeliveryJourneyModal
            order={trackedOrder}
            onClose={() => setTrackedOrder(null)}
          />
        )}
      </AnimatePresence>
    </div>
  )
}
