import React, { useEffect, useRef, useState, useMemo } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { useNavigate } from 'react-router-dom'
import BrandVideoLogo from '../components/BrandVideoLogo'
import OrdersTab from './admin-sections/OrdersTab'
import ProductsTab from './admin-sections/ProductsTab'
import OffersTab from './admin-sections/OffersTab'
import UsersTab from './admin-sections/UsersTab'
import CouponsTab from './admin-sections/CouponsTab'
import TransactionsTab from './admin-sections/TransactionsTab'
import NotificationsTab from './admin-sections/NotificationsTab'
import DeliveryPartnersTab from './admin-sections/DeliveryPartnersTab'
import ManagerProfileTab from './admin-sections/ManagerProfileTab'
import GrowthSlabTab from './admin-sections/GrowthSlabTab'
import ManagerSupportTab from './admin-sections/ManagerSupportTab'
import SalaryManagementTab from './admin-sections/SalaryManagementTab'
import RefundManagementTab from './admin-sections/RefundManagementTab'
import PayoutRecordsTab from './admin-sections/PayoutRecordsTab'
import DeliveryAttendanceTab from './admin-sections/DeliveryAttendanceTab'
import ExpressLocationsTab from './admin-sections/ExpressLocationsTab'
import BankAccountsApprovalTab from './admin-sections/BankAccountsApprovalTab'
import ShipmentTrackingTab from './admin-sections/ShipmentTrackingTab'
import { ManagersTab, WarehouseTab } from './AdminDashboard'
import { useMediaQuery } from '../lib/useMediaQuery'

const API_BASE = import.meta.env.VITE_API_BASE ? import.meta.env.VITE_API_BASE.replace(/\/$/, '') : (import.meta.env.PROD ? '' : 'http://localhost:5001')

const DEFAULT_MANAGER_TABS = [
  'profile',
  'orders',
  'pending',
  'products',
  'offers',
  'users',
  'coupons',
  'slabs',
  'transactions-revenue',
  'transactions-settlement',
  'transactions-warehouse-settlement',
  'notifications',
  'delivery',
  'delivery-attendance',
  'managers',
  'warehouses',
  'express-locations',
  'bank-accounts',
  'salary-management',
  'refund-management',
  'payout-records',
  'shipment-tracking',
  'support'
]

const TAB_META = {
  profile: { label: 'Profile', icon: '👤' },
  orders: { label: 'Orders', icon: '🛒' },
  pending: { label: 'Pending Operations', icon: '⏳' },
  products: { label: 'Products', icon: '📦' },
  offers: { label: 'Offers', icon: '🎁' },
  users: { label: 'Users', icon: '👥' },
  coupons: { label: 'Coupons', icon: '🎟️' },
  slabs: { label: 'Product Slabs', icon: '📊' },
  'transactions-revenue': { label: 'Transaction and Revenue', icon: '💰' },
  'transactions-settlement': { label: 'Collection Settlement from Delivery Partner', icon: '🚚' },
  'transactions-warehouse-settlement': { label: 'Collection Settlement from Warehouse', icon: '🏬' },
  transactions: { label: 'Transaction and Revenue', icon: '💰' },
  notifications: { label: 'Notifications', icon: '🔔' },
  delivery: { label: 'Delivery Partners', icon: '🚚' },
  'delivery-attendance': { label: 'Delivery Attendance', icon: '📍' },
  managers: { label: 'Managers Config', icon: '👔' },
  warehouses: { label: 'Warehouses Config', icon: '🏬' },
  'express-locations': { label: 'Express Locations', icon: '⚡' },
  'bank-accounts': { label: 'Bank Accounts Approval', icon: '🏦' },
  'salary-management': { label: 'Salary Management', icon: '💸' },
  'refund-management': { label: 'Refund Management', icon: '🔄' },
  'payout-records': { label: 'Payout Records', icon: '📝' },
  'shipment-tracking': { label: 'Shipment Tracking', icon: '📦' },
  support: { label: 'Support Center', icon: '🎫' }
}

const PERMISSION_TO_TAB = {
  orders: 'orders',
  pending: 'pending',
  products: 'products',
  offers: 'offers',
  users: 'users',
  coupons: 'coupons',
  slabs: 'slabs',
  'transactions-revenue': 'transactions-revenue',
  transactions_revenue: 'transactions-revenue',
  'transactions-settlement': 'transactions-settlement',
  transactions_settlement: 'transactions-settlement',
  'transactions-warehouse-settlement': 'transactions-warehouse-settlement',
  transactions_warehouse_settlement: 'transactions-warehouse-settlement',
  transactions: 'transactions-revenue',
  notifications: 'notifications',
  delivery: 'delivery',
  'delivery-partners': 'delivery',
  delivery_partners: 'delivery',
  'delivery-attendance': 'delivery-attendance',
  delivery_attendance: 'delivery-attendance',
  managers: 'managers',
  warehouses: 'warehouses',
  'express-locations': 'express-locations',
  express_locations: 'express-locations',
  'bank-accounts': 'bank-accounts',
  bank_accounts: 'bank-accounts',
  'salary-management': 'salary-management',
  salary_management: 'salary-management',
  'refund-management': 'refund-management',
  refund_management: 'refund-management',
  'payout-records': 'payout-records',
  payout_records: 'payout-records',
  'shipment-tracking': 'shipment-tracking',
  shipment_tracking: 'shipment-tracking',
  support: 'support',
  support_center: 'support'
}

function getManagerActiveSafe() {
  const raw = localStorage.getItem('manager_is_active')
  if (raw === null) return true
  return raw === 'true'
}

function getManagerNameSafe() {
  return String(localStorage.getItem('manager_name') || '').trim()
}

function getManagerPermissionsSafe() {
  try {
    const raw = localStorage.getItem('manager_permissions') || '[]'
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed : []
  } catch (err) {
    console.warn('Invalid manager_permissions payload:', err)
    return []
  }
}

function getHeaderButtonStyle({ isActive, isOpen, isHovered }) {
  const isEmphasized = isActive || isOpen
  const isHighlighted = isEmphasized || isHovered

  return {
    display: 'flex',
    alignItems: 'center',
    gap: 7,
    padding: '9px 14px',
    borderRadius: 9,
    border: `1px solid ${isHighlighted ? '#efd5b0' : 'transparent'}`,
    background: isHighlighted ? '#f5ebdf' : 'transparent',
    color: isHighlighted ? '#ef4d00' : '#253547',
    fontSize: 13,
    fontWeight: 700,
    letterSpacing: '0.1px',
    cursor: 'pointer',
    transition: 'all 0.2s ease',
    boxShadow: isEmphasized
      ? '0 4px 10px rgba(199, 128, 53, 0.12)'
      : isHovered
        ? '0 2px 8px rgba(15, 23, 42, 0.06)'
        : 'none'
  }
}

export default function ManagerDashboard() {
  const navigate = useNavigate()
  const isTablet = useMediaQuery('(max-width: 1024px)')
  const isMobile = useMediaQuery('(max-width: 640px)')
  const permissions = getManagerPermissionsSafe()
  const managerIsActive = getManagerActiveSafe()
  const managerName = getManagerNameSafe()
  const managerToken = localStorage.getItem('manager_token')

  const mappedTabs = permissions
    .map((permission) => PERMISSION_TO_TAB[String(permission || '').trim().toLowerCase()])
    .filter((tab) => Boolean(tab))

  const baseAllowedTabs = mappedTabs.length > 0
    ? [...new Set(mappedTabs)]
    : DEFAULT_MANAGER_TABS.filter((tabKey) => tabKey !== 'profile')

  const allowedTabs = managerIsActive
    ? ['profile', 'support', ...baseAllowedTabs.filter((tabKey) => tabKey !== 'profile' && tabKey !== 'support')]
    : ['profile']

  const [tab, setTab] = useState(() => {
    const saved = localStorage.getItem('managerCurrentTab') || 'dashboard'
    if (saved === 'dashboard') return saved
    return allowedTabs.includes(saved) ? saved : allowedTabs[0]
  })

  const [openMenu, setOpenMenu] = useState(null)
  const [hoveredMenu, setHoveredMenu] = useState(null)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const headerNavRef = useRef(null)
  const [stats, setStats] = useState({ products: 0, newProducts: 0, users: 0, orders: 0, activeOrders: 0, pending: 0 })
  const [extraStats, setExtraStats] = useState({
    pendingBankAccounts: 0,
    openSupportTickets: 0,
    pendingRefunds: 0,
    pendingSalaries: 0,
    walletBalance: 0,
    todayRevenue: 0,
    notificationsCount: 0
  })
  const [collapsedGroups, setCollapsedGroups] = useState({
    operations: false,
    marketing: false,
    finance: false,
    collections: false,
    logistics: false
  })
  const [collectionsOpen, setCollectionsOpen] = useState(false)

  useEffect(() => {
    localStorage.setItem('managerCurrentTab', tab)
  }, [tab])

  useEffect(() => {
    if (tab === 'dashboard') return
    if (!allowedTabs.includes(tab)) {
      setTab(allowedTabs[0] || 'dashboard')
    }
  }, [allowedTabs, tab])

  useEffect(() => {
    if (!openMenu) return

    const handleClickOutside = (event) => {
      if (headerNavRef.current && !headerNavRef.current.contains(event.target)) {
        setOpenMenu(null)
      }
    }

    const handleEscape = (event) => {
      if (event.key === 'Escape') {
        setOpenMenu(null)
      }
    }

    document.addEventListener('mousedown', handleClickOutside)
    document.addEventListener('keydown', handleEscape)

    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
      document.removeEventListener('keydown', handleEscape)
    }
  }, [openMenu])

  useEffect(() => {
    if (!isMobile) {
      setMobileMenuOpen(false)
    }
  }, [isMobile])

  useEffect(() => {
    if (isMobile) {
      setMobileMenuOpen(false)
    }
  }, [tab, isMobile])

  async function loadStats() {
    if (!managerToken) return
    try {
      const headers = { 'x-admin-api-key': managerToken }
      const [productsRes, usersRes, ordersRes] = await Promise.all([
        fetch(`${API_BASE}/api/admin/products`, { headers }).catch(() => null),
        fetch(`${API_BASE}/api/admin/users`, { headers }).catch(() => null),
        fetch(`${API_BASE}/api/admin/orders`, { headers }).catch(() => null)
      ])
      
      let productList = []
      if (productsRes && productsRes.ok) {
        const p = await productsRes.json()
        productList = Array.isArray(p) ? p : []
      }
      
      let userList = []
      if (usersRes && usersRes.ok) {
        const u = await usersRes.json()
        userList = Array.isArray(u) ? u : []
      }
      
      let orderList = []
      if (ordersRes && ordersRes.ok) {
        const o = await ordersRes.json()
        orderList = Array.isArray(o) ? o : []
      }

      const sevenDaysAgo = Date.now() - (7 * 24 * 60 * 60 * 1000)
      const newProductCount = productList.filter((product) => {
        const rawCreatedAt = product?.created_at || product?.createdAt
        if (!rawCreatedAt) return false
        const createdTimestamp = new Date(rawCreatedAt).getTime()
        return Number.isFinite(createdTimestamp) && createdTimestamp >= sevenDaysAgo
      }).length

      const activeOrderCount = orderList.filter((o) => String(o?.status || '').toLowerCase() !== 'delivered').length
      
      const todayStr = new Date().toDateString()
      const todayRevenue = orderList
        .filter(o => o.status === 'Delivered' && new Date(o.delivered_at || o.updated_at).toDateString() === todayStr)
        .reduce((acc, o) => acc + parseFloat(o.total_amount || 0), 0)

      setStats({
        products: productList.length,
        newProducts: newProductCount,
        users: userList.length,
        orders: orderList.length,
        activeOrders: activeOrderCount,
        pending: orderList.filter((o) => String(o?.status || '').toLowerCase() === 'pending').length
      })
      
      setExtraStats(prev => ({
        ...prev,
        todayRevenue
      }))
    } catch (err) {
      console.error('Failed to load manager dashboard stats', err)
    }
  }

  async function loadExtraStats() {
    if (!managerToken) return
    try {
      const headers = { 'x-admin-api-key': managerToken }
      const managerHeaders = { 'x-manager-token': managerToken }
      const [bankRes, walletsRes, finRes, notifRes] = await Promise.all([
        fetch(`${API_BASE}/api/admin/bank-accounts`, { headers }).catch(() => null),
        fetch(`${API_BASE}/api/admin/wallets`, { headers }).catch(() => null),
        fetch(`${API_BASE}/api/admin/financials/records`, { headers }).catch(() => null),
        fetch(`${API_BASE}/api/manager/notifications/recent`, { headers: managerHeaders }).catch(() => null)
      ])

      let pendingBankAccounts = 0
      if (bankRes && bankRes.ok) {
        const banks = await bankRes.json()
        pendingBankAccounts = Array.isArray(banks) ? banks.filter(b => b.approval_status === 'pending').length : 0
      }

      let walletBalance = 0
      if (walletsRes && walletsRes.ok) {
        const wallets = await walletsRes.json()
        walletBalance = Array.isArray(wallets) ? wallets.reduce((acc, w) => acc + parseFloat(w.balance || 0), 0) : 0
      }

      let pendingRefunds = 0
      let pendingSalaries = 0
      if (finRes && finRes.ok) {
        const finRecords = await finRes.json()
        const records = Array.isArray(finRecords) ? finRecords : []
        pendingSalaries = records.filter(r => r.type === 'Salary' && r.status === 'pending').length
        pendingRefunds = records.filter(r => r.type === 'Refund' && (r.status === 'pending' || r.status === 'processing')).length
      }

      let notificationsCount = 0
      if (notifRes && notifRes.ok) {
        const notifs = await notifRes.json()
        notificationsCount = Array.isArray(notifs) ? notifs.filter(n => !n.is_read).length : 0
      }
      let openSupportTickets = 0
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i)
        if (key && key.startsWith('ticket_')) {
          try {
            const ticket = JSON.parse(localStorage.getItem(key))
            if (ticket) {
              const status = String(ticket.status || '').toLowerCase()
              if (status !== 'closed' && status !== 'resolved') {
                const tktMgr = String(ticket.assignedManagerName || '').toLowerCase()
                const curMgr = String(managerName || '').toLowerCase()
                if (!tktMgr || tktMgr === curMgr) {
                  openSupportTickets++
                }
              }
            }
          } catch (e) {}
        }
      }
      setExtraStats(prev => ({
        ...prev,
        pendingBankAccounts,
        openSupportTickets,
        pendingRefunds,
        pendingSalaries,
        walletBalance,
        notificationsCount
      }))
    } catch (err) {
      console.error('Failed to load manager extra dashboard stats', err)
    }
  }

  useEffect(() => {
    if (!managerToken) return
    loadStats()
    loadExtraStats()
    const interval = setInterval(() => {
      loadStats()
      loadExtraStats()
    }, 15000)
    return () => clearInterval(interval)
  }, [managerToken])

  const sectionComponents = {
    profile: <ManagerProfileTab />,
    orders: <OrdersTab managerMode={true} />,
    pending: <OrdersTab managerMode={true} filterStatus="Pending" />,
    products: <ProductsTab managerMode={true} />,
    offers: <OffersTab managerMode={true} />,
    users: <UsersTab managerMode={true} />,
    coupons: <CouponsTab managerMode={true} />,
    slabs: <GrowthSlabTab managerMode={true} adminKey={managerToken} />,
    'transactions-revenue': <TransactionsTab managerMode={true} initialSubTab="revenue" lockToInitialSubTab={true} />,
    'transactions-settlement': <TransactionsTab managerMode={true} initialSubTab="settlement" lockToInitialSubTab={true} />,
    'transactions-warehouse-settlement': <TransactionsTab managerMode={true} initialSubTab="warehouse-settlement" lockToInitialSubTab={true} />,
    transactions: <TransactionsTab managerMode={true} initialSubTab="revenue" lockToInitialSubTab={true} />,
    notifications: <NotificationsTab managerMode={true} />,
    delivery: <DeliveryPartnersTab managerMode={true} adminKey={managerToken} />,
    'delivery-attendance': <DeliveryAttendanceTab adminKey={managerToken} />,
    managers: <ManagersTab adminKey={managerToken} />,
    warehouses: <WarehouseTab adminKey={managerToken} />,
    'express-locations': <ExpressLocationsTab adminKey={managerToken} />,
    'bank-accounts': <BankAccountsApprovalTab adminKey={managerToken} />,
    'salary-management': <SalaryManagementTab adminKey={managerToken} />,
    'refund-management': <RefundManagementTab adminKey={managerToken} managerMode={true} />,
    'payout-records': <PayoutRecordsTab adminKey={managerToken} />,
    'shipment-tracking': <ShipmentTrackingTab adminKey={managerToken} />,
    support: <ManagerSupportTab />
  }

  const formatInr = (v) => {
    return '₹' + Number(v || 0).toLocaleString('en-IN', {
      maximumFractionDigits: 0
    })
  }

  const menuConfig = useMemo(() => {
    return [
      {
        group: 'operations',
        label: 'Operations',
        icon: '📦',
        items: [
          { tab: 'products', label: 'Products', icon: '📦', badge: stats.products },
          { tab: 'orders', label: 'Orders', icon: '🛒', badge: stats.orders },
          { tab: 'users', label: 'Customers / Users', icon: '👥', badge: stats.users },
          { tab: 'managers', label: 'Managers', icon: '👔' },
          { tab: 'delivery', label: 'Delivery Partners', icon: '🚚' },
          { tab: 'warehouses', label: 'Warehouses', icon: '🏬' },
          { tab: 'pending', label: 'Pending Approvals', icon: '⏳', badge: stats.pending },
          { tab: 'support', label: 'Support Center', icon: '🎫', badge: extraStats.openSupportTickets }
        ].filter(item => allowedTabs.includes(item.tab))
      },
      {
        group: 'marketing',
        label: 'Sales & Marketing',
        icon: '📈',
        items: [
          { tab: 'offers', label: 'Offers', icon: '🎁' },
          { tab: 'coupons', label: 'Coupons', icon: '🎟️' },
          { tab: 'slabs', label: 'Product Slabs', icon: '📊' }
        ].filter(item => allowedTabs.includes(item.tab))
      },
      {
        group: 'finance',
        label: 'Finance Center',
        icon: '💳',
        items: [
          { tab: 'transactions-revenue', label: 'Revenue Dashboard', icon: '💰', badge: formatInr(extraStats.todayRevenue) },
          { tab: 'wallet-management', label: 'Wallet Management', icon: '💼', badge: formatInr(extraStats.walletBalance) },
          { tab: 'refund-management', label: 'Refund Management', icon: '🔄', badge: extraStats.pendingRefunds || undefined },
          { tab: 'salary-management', label: 'Salary Management', icon: '💸', badge: extraStats.pendingSalaries || undefined },
          { tab: 'payout-records', label: 'Payment Records', icon: '📝' },
          { tab: 'bank-accounts', label: 'Bank Accounts', icon: '🏦', badge: extraStats.pendingBankAccounts || undefined },
          {
            isSubfolder: true,
            label: 'Collections',
            icon: '💵',
            subItems: [
              { tab: 'transactions-settlement', label: 'Delivery Partner Settlement', icon: '🚚' },
              { tab: 'transactions-warehouse-settlement', label: 'Warehouse Settlement', icon: '🏬' }
            ].filter(item => allowedTabs.includes(item.tab))
          }
        ].filter(item => item.isSubfolder ? item.subItems.length > 0 : allowedTabs.includes(item.tab))
      },
      {
        group: 'logistics',
        label: 'Logistics',
        icon: '🚚',
        items: [
          { tab: 'delivery', label: 'Delivery Partners', icon: '🚚' },
          { tab: 'delivery-attendance', label: 'Delivery Attendance', icon: '📍' },
          { tab: 'express-locations', label: 'Express Locations', icon: '⚡' },
          { tab: 'shipment-tracking', label: 'Shipment Tracking', icon: '📦' }
        ].filter(item => allowedTabs.includes(item.tab))
      }
    ].filter(group => group.items.length > 0)
  }, [allowedTabs, stats, extraStats])

  function handleManagerLogout() {
    localStorage.removeItem('manager_token')
    localStorage.removeItem('manager_permissions')
    localStorage.removeItem('managerCurrentTab')
    localStorage.removeItem('manager_is_active')
    localStorage.removeItem('manager_name')
    localStorage.removeItem('manager_profile_verification_status')
    navigate('/manager-login')
  }

  const quickTabs = ['profile', 'orders', 'products', 'users'].filter((tabKey) => allowedTabs.includes(tabKey))

  const iconTileStyle = {
    profile: { bg: '#e7efff', color: '#0f72d4' },
    orders: { bg: '#e8f1ff', color: '#5f8ec7' },
    products: { bg: '#f4ebdf', color: '#9a6b2a' },
    offers: { bg: '#ffeadd', color: '#ea5d1d' },
    users: { bg: '#eaf1ff', color: '#0b6cdb' },
    coupons: { bg: '#ffe6e6', color: '#d24646' },
    slabs: { bg: '#e8f5ef', color: '#1f8a63' },
    'transactions-revenue': { bg: '#fff4ce', color: '#b88600' },
    transactions: { bg: '#fff4ce', color: '#b88600' },
    'transactions-settlement': { bg: '#fff1e3', color: '#d47a12' },
    'transactions-warehouse-settlement': { bg: '#e8f7ff', color: '#0c7fb0' },
    notifications: { bg: '#fff4cc', color: '#b98a06' },
    delivery: { bg: '#f7f0e5', color: '#d24a1a' }
  }

  return (
    <div style={{ minHeight: '100vh', background: 'linear-gradient(180deg, #f6f2e9 0%, #f4efe4 100%)', display: 'flex', flexDirection: 'column' }}>
      
      {/* Top Header Navigation */}
      <div
        ref={headerNavRef}
        style={{
          background: 'rgba(255, 250, 242, 0.88)',
          borderBottom: '1px solid rgba(226, 195, 155, 0.6)',
          padding: isMobile ? '12px 14px' : isTablet ? '12px 18px' : '12px 24px',
          position: 'sticky',
          top: 0,
          zIndex: 200,
          backdropFilter: 'blur(18px)',
          WebkitBackdropFilter: 'blur(18px)',
          boxShadow: '0 8px 24px rgba(133, 89, 45, 0.06)',
          transition: 'all 0.2s ease'
        }}
      >
        <div style={{ display: 'flex', flexDirection: isMobile ? 'column' : 'row', alignItems: isMobile ? 'stretch' : 'center', justifyContent: 'space-between', gap: isMobile ? 12 : 20 }}>
          
          {/* Logo Brand area */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: isMobile ? '100%' : 'auto' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <BrandVideoLogo size={36} style={{ borderRadius: 8, boxShadow: '0 4px 12px rgba(255, 103, 31, 0.2)' }} />
              <div>
                <div style={{ fontWeight: 850, fontSize: 13, color: '#5c3217', letterSpacing: '0.3px' }}>ASHIRWAD ENTERPRISES</div>
                <div style={{ fontSize: 10, color: '#ba6a2d', fontWeight: 800, letterSpacing: '0.6px', textTransform: 'uppercase' }}>Manager Portal</div>
              </div>
            </div>

            {isTablet && (
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen((prev) => !prev)
                  setOpenMenu(null)
                }}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  width: 34,
                  height: 34,
                  borderRadius: 8,
                  border: '1px solid rgba(211, 153, 94, 0.45)',
                  background: 'rgba(255, 248, 236, 0.9)',
                  color: '#7e3d11',
                  cursor: 'pointer',
                  padding: 0
                }}
              >
                {mobileMenuOpen ? '✕' : '☰'}
              </button>
            )}
          </div>

          {/* Navigation Dropdowns (Desktop) */}
          {!isTablet && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              
              {/* Standalone Dashboard Trigger */}
              <button
                type="button"
                onClick={() => {
                  setTab('dashboard')
                  setOpenMenu(null)
                }}
                style={getHeaderButtonStyle({
                  isActive: tab === 'dashboard',
                  isOpen: false,
                  isHovered: hoveredMenu === 'dashboard'
                })}
                onMouseEnter={() => setHoveredMenu('dashboard')}
                onMouseLeave={() => setHoveredMenu(null)}
              >
                Dashboard
              </button>

              {/* Standalone Profile Trigger */}
              <button
                type="button"
                onClick={() => {
                  setTab('profile')
                  setOpenMenu(null)
                }}
                style={getHeaderButtonStyle({
                  isActive: tab === 'profile',
                  isOpen: false,
                  isHovered: hoveredMenu === 'profile'
                })}
                onMouseEnter={() => setHoveredMenu('profile')}
                onMouseLeave={() => setHoveredMenu(null)}
              >
                Profile
              </button>

              {/* Group Triggers */}
              {managerIsActive && menuConfig.map((group) => {
                const isActive = group.items.some(item => item.tab === tab)
                const isOpen = openMenu === group.group
                const isHovered = hoveredMenu === group.group

                return (
                  <div key={group.group} style={{ position: 'relative' }}>
                    <button
                      type="button"
                      onClick={() => setOpenMenu(isOpen ? null : group.group)}
                      onMouseEnter={() => setHoveredMenu(group.group)}
                      onMouseLeave={() => setHoveredMenu(null)}
                      style={getHeaderButtonStyle({ isActive, isOpen, isHovered })}
                    >
                      <span>{group.label}</span>
                      <span style={{ fontSize: 10, opacity: 0.6 }}>▼</span>
                    </button>

                    <AnimatePresence>
                      {isOpen && (
                        <motion.div
                          initial={{ opacity: 0, y: -8, scale: 0.98 }}
                          animate={{ opacity: 1, y: 0, scale: 1 }}
                          exit={{ opacity: 0, y: -8, scale: 0.98 }}
                          transition={{ duration: 0.15 }}
                          style={{
                            position: 'absolute',
                            top: 'calc(100% + 8px)',
                            left: 0,
                            width: 250,
                            background: 'rgba(255, 252, 246, 0.88)',
                            border: '1px solid rgba(226, 195, 155, 0.5)',
                            borderRadius: 12,
                            padding: 8,
                            boxShadow: '0 16px 36px rgba(133, 89, 45, 0.12)',
                            backdropFilter: 'blur(20px)',
                            WebkitBackdropFilter: 'blur(20px)',
                            zIndex: 210
                          }}
                        >
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                            {group.items.map((item) => {
                              if (item.isSubfolder) {
                                return (
                                  <div key={item.label} style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation()
                                        setCollectionsOpen(!collectionsOpen)
                                      }}
                                      style={{
                                        width: '100%',
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'space-between',
                                        gap: 8,
                                        padding: '9px 12px',
                                        borderRadius: 10,
                                        border: '1px solid transparent',
                                        background: collectionsOpen ? 'rgba(255, 242, 223, 0.4)' : 'transparent',
                                        color: '#5e381d',
                                        fontSize: 12.5,
                                        fontWeight: 700,
                                        cursor: 'pointer',
                                        textAlign: 'left',
                                        transition: 'all 0.15s ease'
                                      }}
                                      onMouseEnter={(e) => {
                                        if (!collectionsOpen) {
                                          e.currentTarget.style.background = 'rgba(255, 242, 223, 0.2)'
                                        }
                                      }}
                                      onMouseLeave={(e) => {
                                        if (!collectionsOpen) {
                                          e.currentTarget.style.background = 'transparent'
                                        }
                                      }}
                                    >
                                      <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                        <span>{item.icon}</span>
                                        <span>{item.label}</span>
                                      </span>
                                      <span style={{ fontSize: 10, opacity: 0.6 }}>{collectionsOpen ? '▲' : '▼'}</span>
                                    </button>

                                    {collectionsOpen && (
                                      <div style={{ display: 'flex', flexDirection: 'column', gap: 2, paddingLeft: 12 }}>
                                        {item.subItems.map((subItem) => {
                                          const isSubActive = tab === subItem.tab
                                          return (
                                            <button
                                              key={subItem.tab}
                                              type="button"
                                              onClick={() => {
                                                setTab(subItem.tab)
                                                setOpenMenu(null)
                                              }}
                                              style={{
                                                width: '100%',
                                                display: 'flex',
                                                alignItems: 'center',
                                                justifyContent: 'space-between',
                                                gap: 8,
                                                padding: '8px 12px',
                                                borderRadius: 8,
                                                border: `1px solid ${isSubActive ? 'rgba(217, 119, 6, 0.25)' : 'transparent'}`,
                                                background: isSubActive ? 'rgba(255, 236, 210, 0.6)' : 'transparent',
                                                color: isSubActive ? '#7e3d11' : '#5e381d',
                                                fontSize: 12,
                                                fontWeight: 700,
                                                cursor: 'pointer',
                                                textAlign: 'left',
                                                transition: 'all 0.15s ease'
                                              }}
                                              onMouseEnter={(e) => {
                                                if (!isSubActive) {
                                                  e.currentTarget.style.background = 'rgba(255, 242, 223, 0.5)'
                                                  e.currentTarget.style.borderColor = 'rgba(217, 119, 6, 0.15)'
                                                }
                                              }}
                                              onMouseLeave={(e) => {
                                                if (!isSubActive) {
                                                  e.currentTarget.style.background = 'transparent'
                                                  e.currentTarget.style.borderColor = 'transparent'
                                                }
                                              }}
                                            >
                                              <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                                <span>{subItem.icon}</span>
                                                <span>{subItem.label}</span>
                                              </span>
                                            </button>
                                          )
                                        })}
                                      </div>
                                    )}
                                  </div>
                                )
                              }

                              const isItemActive = tab === item.tab
                              return (
                                <button
                                  key={item.tab}
                                  type="button"
                                  onClick={() => {
                                    setTab(item.tab)
                                    setOpenMenu(null)
                                  }}
                                  style={{
                                    width: '100%',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    gap: 8,
                                    padding: '9px 12px',
                                    borderRadius: 10,
                                    border: `1px solid ${isItemActive ? 'rgba(217, 119, 6, 0.25)' : 'transparent'}`,
                                    background: isItemActive ? 'rgba(255, 236, 210, 0.6)' : 'transparent',
                                    color: isItemActive ? '#7e3d11' : '#5e381d',
                                    fontSize: 12.5,
                                    fontWeight: 700,
                                    cursor: 'pointer',
                                    textAlign: 'left',
                                    transition: 'all 0.15s ease'
                                  }}
                                  onMouseEnter={(e) => {
                                    if (!isItemActive) {
                                      e.currentTarget.style.background = 'rgba(255, 242, 223, 0.5)'
                                      e.currentTarget.style.borderColor = 'rgba(217, 119, 6, 0.15)'
                                    }
                                  }}
                                  onMouseLeave={(e) => {
                                    if (!isItemActive) {
                                      e.currentTarget.style.background = 'transparent'
                                      e.currentTarget.style.borderColor = 'transparent'
                                    }
                                  }}
                                >
                                  <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                    <span>{item.icon}</span>
                                    <span>{item.label}</span>
                                  </span>
                                  {item.badge !== undefined && item.badge !== 0 && (
                                    <span style={{
                                      fontSize: 10,
                                      background: isItemActive ? 'rgba(217, 119, 6, 0.2)' : 'rgba(217, 119, 6, 0.08)',
                                      color: '#7e3d11',
                                      padding: '2px 6px',
                                      borderRadius: 999,
                                      fontWeight: '800'
                                    }}>
                                      {item.badge}
                                    </span>
                                  )}
                                </button>
                              )
                            })}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                )
              })}
            </div>
          )}

          {/* Secure Status & Logout */}
          <div style={{ display: 'flex', gap: 12, alignItems: 'center', justifyContent: isMobile ? 'space-between' : 'flex-end', width: isMobile ? '100%' : 'auto', flexWrap: 'wrap' }}>
            {/* Bell shortcut */}
            {allowedTabs.includes('notifications') && (
              <button
                onClick={() => setTab('notifications')}
                style={{
                  background: tab === 'notifications' ? 'rgba(255, 242, 223, 0.9)' : 'transparent',
                  border: 'none',
                  width: 34,
                  height: 34,
                  borderRadius: '50%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  fontSize: 17,
                  color: tab === 'notifications' ? '#d97706' : '#8a5b34',
                  transition: 'all 0.2s',
                  position: 'relative'
                }}
                title="Notifications"
              >
                🔔
                {extraStats.notificationsCount > 0 && (
                  <span style={{ position: 'absolute', top: 3, right: 3, width: 7, height: 7, background: '#ef4444', borderRadius: '50%' }} />
                )}
              </button>
            )}

            <span style={{
              padding: '6px 14px',
              borderRadius: 999,
              border: `1px solid ${managerIsActive ? '#b9e8c5' : '#fed7aa'}`,
              background: managerIsActive ? '#def8e4' : '#fff7ed',
              color: managerIsActive ? '#0f8b35' : '#9a3412',
              fontSize: 10,
              fontWeight: 800,
              letterSpacing: '0.5px'
            }}>
              {managerIsActive ? 'MANAGER ACTIVE' : 'MANAGER INACTIVE'}
            </span>
            <button
              onClick={handleManagerLogout}
              style={{
                width: 34,
                height: 34,
                display: 'grid',
                placeItems: 'center',
                padding: 0,
                background: '#fff',
                border: '1px solid rgba(217,119,6,0.2)',
                borderRadius: '50%',
                color: '#9b5928',
                fontWeight: 700,
                fontSize: 15,
                cursor: 'pointer',
                boxShadow: '0 3px 10px rgba(133,89,45,0.06)'
              }}
              title="Log out"
            >
              ⎋
            </button>
          </div>
        </div>

        {/* Collapsible Mobile/Tablet Navigation Drawer */}
        <AnimatePresence>
          {isTablet && mobileMenuOpen && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.25 }}
              style={{
                marginTop: 12,
                background: 'rgba(255, 252, 246, 0.95)',
                border: '1px solid rgba(226, 195, 155, 0.5)',
                borderRadius: 12,
                padding: '12px',
                display: 'flex',
                flexDirection: 'column',
                gap: 12,
                maxHeight: '75vh',
                overflowY: 'auto',
                boxShadow: '0 12px 28px rgba(133, 89, 45, 0.1)',
                backdropFilter: 'blur(16px)',
                WebkitBackdropFilter: 'blur(16px)'
              }}
            >
              {/* Standalone Dashboard link */}
              <button
                type="button"
                onClick={() => {
                  setTab('dashboard')
                  setMobileMenuOpen(false)
                }}
                style={{
                  width: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  padding: '10px 14px',
                  borderRadius: 8,
                  border: 'none',
                  background: tab === 'dashboard' ? 'rgba(255, 236, 210, 0.7)' : 'transparent',
                  color: '#7e3d11',
                  fontSize: 13.5,
                  fontWeight: 750,
                  cursor: 'pointer',
                  textAlign: 'left'
                }}
              >
                <span>🏠</span>
                <span>Dashboard</span>
              </button>

              {/* Standalone Profile link */}
              <button
                type="button"
                onClick={() => {
                  setTab('profile')
                  setMobileMenuOpen(false)
                }}
                style={{
                  width: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  padding: '10px 14px',
                  borderRadius: 8,
                  border: 'none',
                  background: tab === 'profile' ? 'rgba(255, 236, 210, 0.7)' : 'transparent',
                  color: '#7e3d11',
                  fontSize: 13.5,
                  fontWeight: 750,
                  cursor: 'pointer',
                  textAlign: 'left'
                }}
              >
                <span>👤</span>
                <span>Profile</span>
              </button>

              {/* Group Sections */}
              {managerIsActive && menuConfig.map((group) => {
                const isCollapsed = collapsedGroups[group.group]
                return (
                  <div key={group.group} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                    <div
                      onClick={() => setCollapsedGroups(prev => ({ ...prev, [group.group]: !prev[group.group] }))}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '4px 10px',
                        cursor: 'pointer',
                        userSelect: 'none'
                      }}
                    >
                      <span style={{ fontSize: 10, fontWeight: 850, color: '#ba6a2d', textTransform: 'uppercase', letterSpacing: 1.2 }}>
                        {group.label}
                      </span>
                      <span style={{ fontSize: 10, color: '#ba6a2d' }}>{isCollapsed ? '▾' : '▴'}</span>
                    </div>

                    {!isCollapsed && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 2, paddingLeft: 6 }}>
                        {group.items.map((item) => {
                          if (item.isSubfolder) {
                            return (
                              <div key={item.label} style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    setCollectionsOpen(!collectionsOpen)
                                  }}
                                  style={{
                                    width: '100%',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    gap: 8,
                                    padding: '8px 12px',
                                    borderRadius: 6,
                                    border: 'none',
                                    background: collectionsOpen ? 'rgba(255, 236, 210, 0.4)' : 'transparent',
                                    color: '#5e381d',
                                    fontSize: 12.5,
                                    fontWeight: 700,
                                    cursor: 'pointer',
                                    textAlign: 'left'
                                  }}
                                >
                                  <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                    <span>{item.icon}</span>
                                    <span>{item.label}</span>
                                  </span>
                                  <span style={{ fontSize: 10, opacity: 0.6 }}>{collectionsOpen ? '▲' : '▼'}</span>
                                </button>

                                {collectionsOpen && (
                                  <div style={{ display: 'flex', flexDirection: 'column', gap: 2, paddingLeft: 12 }}>
                                    {item.subItems.map((subItem) => {
                                      const isSubActive = tab === subItem.tab
                                      return (
                                        <button
                                          key={subItem.tab}
                                          type="button"
                                          onClick={() => {
                                            setTab(subItem.tab)
                                            setMobileMenuOpen(false)
                                          }}
                                          style={{
                                            width: '100%',
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'space-between',
                                            gap: 8,
                                            padding: '8px 12px',
                                            borderRadius: 6,
                                            border: 'none',
                                            background: isSubActive ? 'rgba(255, 236, 210, 0.6)' : 'transparent',
                                            color: isSubActive ? '#7e3d11' : '#5e381d',
                                            fontSize: 12,
                                            fontWeight: 700,
                                            cursor: 'pointer',
                                            textAlign: 'left'
                                          }}
                                        >
                                          <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                            <span>{subItem.icon}</span>
                                            <span>{subItem.label}</span>
                                          </span>
                                        </button>
                                      )
                                    })}
                                  </div>
                                )}
                              </div>
                            )
                          }

                          const isActive = tab === item.tab
                          return (
                            <button
                              key={item.tab}
                              onClick={() => {
                                setTab(item.tab)
                                setMobileMenuOpen(false)
                              }}
                              style={{
                                width: '100%',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                gap: 8,
                                padding: '8px 12px',
                                borderRadius: 6,
                                border: 'none',
                                background: isActive ? 'rgba(255, 236, 210, 0.6)' : 'transparent',
                                color: isActive ? '#7e3d11' : '#5e381d',
                                fontSize: 12.5,
                                fontWeight: isActive ? 750 : 600,
                                cursor: 'pointer',
                                textAlign: 'left'
                              }}
                            >
                              <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                <span>{item.icon}</span>
                                <span>{item.label}</span>
                              </span>
                              {item.badge !== undefined && item.badge !== 0 && (
                                <span style={{
                                  fontSize: 10,
                                  background: isActive ? 'rgba(217, 119, 6, 0.2)' : 'rgba(217, 119, 6, 0.08)',
                                  color: '#7e3d11',
                                  padding: '2px 6px',
                                  borderRadius: 999,
                                  fontWeight: '800'
                                }}>
                                  {item.badge}
                                </span>
                              )}
                            </button>
                          )
                        })}
                      </div>
                    )}
                  </div>
                )
              })}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        <div style={{ flex: 1, overflowY: 'auto', padding: isMobile ? 14 : 18 }}>
          {tab === 'dashboard' ? (
            <>
              {/* Professional Manager Dashboard Overview */}
              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                style={{
                  background: 'linear-gradient(135deg, #fdf8f0 0%, #f6ebdc 100%)',
                  border: '1px solid rgba(226, 195, 155, 0.5)',
                  borderRadius: 20,
                  padding: isMobile ? '20px' : '30px',
                  marginBottom: 24,
                  position: 'relative',
                  overflow: 'hidden',
                  boxShadow: '0 10px 30px rgba(133, 89, 45, 0.05)'
                }}
              >
                <div style={{ position: 'absolute', right: 24, top: 20, fontSize: isMobile ? 64 : 80, lineHeight: 1, color: 'rgba(230, 180, 130, 0.18)' }}>💼</div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <span style={{ fontSize: 11, fontWeight: 800, color: '#ba6a2d', letterSpacing: '1.5px', textTransform: 'uppercase' }}>Management Console</span>
                  <h2 style={{ margin: 0, fontSize: isMobile ? 26 : 32, fontWeight: 850, color: '#4b2b17' }}>
                    Welcome, <span style={{ color: '#d97706' }}>{managerName || 'Manager'}</span>
                  </h2>
                  <p style={{ margin: '10px 0 0 0', fontSize: 13.5, color: '#5e3e29', maxWidth: 760, lineHeight: 1.6 }}>
                    {managerIsActive
                      ? 'Access the unified operations suite to monitor real-time distribution metrics, catalog status, collections, partner performance, and support center desks.'
                      : 'Your manager account profile is currently set to inactive. You can review your profile status and pending credentials below.'}
                  </p>
                </div>
              </motion.div>

              {/* Operations Analytics Cards Grid */}
              <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : isTablet ? 'repeat(2, 1fr)' : 'repeat(4, 1fr)', gap: 18, marginBottom: 28 }}>
                
                {/* Metric 1 - Today's Revenue */}
                <motion.div
                  whileHover={allowedTabs.includes('transactions-revenue') ? { y: -3, boxShadow: '0 12px 24px rgba(133, 89, 45, 0.08)' } : {}}
                  onClick={() => {
                    if (allowedTabs.includes('transactions-revenue')) {
                      setTab('transactions-revenue')
                    }
                  }}
                  style={{
                    background: '#fff',
                    border: '1px solid rgba(226, 195, 155, 0.4)',
                    borderRadius: 16,
                    padding: 20,
                    boxShadow: '0 8px 20px rgba(133, 89, 45, 0.03)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 10,
                    cursor: allowedTabs.includes('transactions-revenue') ? 'pointer' : 'default',
                    transition: 'all 0.2s ease'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <span style={{ fontSize: 12.5, fontWeight: 750, color: '#8a644a' }}>Today's Revenue</span>
                    <span style={{ fontSize: 18 }}>💰</span>
                  </div>
                  <div>
                    <div style={{ fontSize: 24, fontWeight: 850, color: '#4b2b17' }}>{formatInr(extraStats.todayRevenue)}</div>
                    <div style={{ fontSize: 10.5, color: '#8a8a8a', marginTop: 4 }}>Completed delivery orders today</div>
                  </div>
                </motion.div>

                {/* Metric 2 - Product Catalog */}
                <motion.div
                  whileHover={allowedTabs.includes('products') ? { y: -3, boxShadow: '0 12px 24px rgba(133, 89, 45, 0.08)' } : {}}
                  onClick={() => {
                    if (allowedTabs.includes('products')) {
                      setTab('products')
                    }
                  }}
                  style={{
                    background: '#fff',
                    border: '1px solid rgba(226, 195, 155, 0.4)',
                    borderRadius: 16,
                    padding: 20,
                    boxShadow: '0 8px 20px rgba(133, 89, 45, 0.03)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 10,
                    cursor: allowedTabs.includes('products') ? 'pointer' : 'default',
                    transition: 'all 0.2s ease'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <span style={{ fontSize: 12.5, fontWeight: 750, color: '#8a644a' }}>Product Catalog</span>
                    <span style={{ fontSize: 18 }}>📦</span>
                  </div>
                  <div>
                    <div style={{ fontSize: 24, fontWeight: 850, color: '#4b2b17' }}>{stats.products}</div>
                    <div style={{ fontSize: 10.5, color: '#8a8a8a', marginTop: 4 }}>{stats.newProducts} new items added this week</div>
                  </div>
                </motion.div>

                {/* Metric 3 - Pending Approvals */}
                <motion.div
                  whileHover={allowedTabs.includes('pending') ? { y: -3, boxShadow: '0 12px 24px rgba(133, 89, 45, 0.08)' } : {}}
                  onClick={() => {
                    if (allowedTabs.includes('pending')) {
                      setTab('pending')
                    }
                  }}
                  style={{
                    background: '#fff',
                    border: '1px solid rgba(226, 195, 155, 0.4)',
                    borderRadius: 16,
                    padding: 20,
                    boxShadow: '0 8px 20px rgba(133, 89, 45, 0.03)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 10,
                    cursor: allowedTabs.includes('pending') ? 'pointer' : 'default',
                    transition: 'all 0.2s ease'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <span style={{ fontSize: 12.5, fontWeight: 750, color: '#8a644a' }}>Pending Approvals</span>
                    <span style={{ fontSize: 18 }}>⏳</span>
                  </div>
                  <div>
                    <div style={{ fontSize: 24, fontWeight: 850, color: '#d97706' }}>{stats.pending}</div>
                    <div style={{ fontSize: 10.5, color: '#8a8a8a', marginTop: 4 }}>Orders awaiting configuration validation</div>
                  </div>
                </motion.div>

                {/* Metric 4 - Support Center */}
                <motion.div
                  whileHover={allowedTabs.includes('support') ? { y: -3, boxShadow: '0 12px 24px rgba(133, 89, 45, 0.08)' } : {}}
                  onClick={() => {
                    if (allowedTabs.includes('support')) {
                      setTab('support')
                    }
                  }}
                  style={{
                    background: '#fff',
                    border: '1px solid rgba(226, 195, 155, 0.4)',
                    borderRadius: 16,
                    padding: 20,
                    boxShadow: '0 8px 20px rgba(133, 89, 45, 0.03)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 10,
                    cursor: allowedTabs.includes('support') ? 'pointer' : 'default',
                    transition: 'all 0.2s ease'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <span style={{ fontSize: 12.5, fontWeight: 750, color: '#8a644a' }}>Support Center</span>
                    <span style={{ fontSize: 18 }}>🎫</span>
                  </div>
                  <div>
                    <div style={{ fontSize: 24, fontWeight: 850, color: extraStats.openSupportTickets > 0 ? '#d97706' : '#4b2b17' }}>
                      {extraStats.openSupportTickets}
                    </div>
                    <div style={{ fontSize: 10.5, color: '#8a8a8a', marginTop: 4 }}>Active customer support tickets</div>
                  </div>
                </motion.div>
              </div>

              {/* Section: Mostly Used Modules */}
              <div style={{ marginBottom: 12 }}>
                <h3 style={{ margin: '0 0 16px 0', fontSize: 16, fontWeight: 800, color: '#5c3217', letterSpacing: '0.4px' }}>
                  Frequently Used Modules
                </h3>

                <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : isTablet ? 'repeat(2, minmax(0, 1fr))' : 'repeat(3, minmax(0, 1fr))', gap: 18 }}>
                  {[
                    { tabKey: 'orders', label: 'Order Processing Desk', icon: '🛒', desc: 'Process and manage distributor orders, check milestones journey, and assign drivers.', color: '#ba6a2d' },
                    { tabKey: 'users', label: 'Customers Database', icon: '👥', desc: 'Review customers registration files, adjust credits, and verify onboarding docs.', color: '#ba6a2d' },
                    { tabKey: 'refund-management', label: 'Refund Controls', icon: '🔄', desc: 'Verify order details summaries, check journey trace, and initiate user refunds.', color: '#7e3d11' },
                    { tabKey: 'salary-management', label: 'Payout & Salaries Desk', icon: '💸', desc: 'Confirm delivery partner log metrics, calculate monthly payouts, and pay salaries.', color: '#ba6a2d' },
                    { tabKey: 'express-locations', label: 'Express Delivery Hubs', icon: '⚡', desc: 'Configure local hubs, operational locations, and manage hub status details.', color: '#7e3d11' }
                  ].filter(m => allowedTabs.includes(m.tabKey)).map((m) => (
                    <motion.div
                      key={m.tabKey}
                      whileHover={{ y: -3, boxShadow: '0 12px 24px rgba(133, 89, 45, 0.08)' }}
                      onClick={() => setTab(m.tabKey)}
                      style={{
                        background: '#fff',
                        border: '1px solid rgba(226, 195, 155, 0.35)',
                        borderRadius: 16,
                        padding: 20,
                        cursor: 'pointer',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 12,
                        textAlign: 'left',
                        boxShadow: '0 8px 18px rgba(133, 89, 45, 0.02)',
                        transition: 'all 0.2s'
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                        <div style={{
                          width: 36,
                          height: 36,
                          borderRadius: 10,
                          background: 'rgba(255, 242, 223, 0.7)',
                          display: 'grid',
                          placeItems: 'center',
                          fontSize: 18
                        }}>
                          {m.icon}
                        </div>
                        <span style={{ fontWeight: 750, fontSize: 14.5, color: '#4b2b17' }}>{m.label}</span>
                      </div>
                      <p style={{ margin: 0, fontSize: 12.5, color: '#8a705b', lineHeight: 1.45 }}>{m.desc}</p>
                    </motion.div>
                  ))}
                </div>
              </div>

              {/* Section: Other Allowed Modules */}
              {allowedTabs.filter(tabKey => !['orders', 'products', 'users', 'refund-management', 'salary-management', 'express-locations', 'profile', 'dashboard'].includes(tabKey)).length > 0 && (
                <div style={{ marginTop: 28, marginBottom: 14 }}>
                  <h3 style={{ margin: '0 0 14px 0', fontSize: 14.5, fontWeight: 800, color: '#5c3217', letterSpacing: '0.4px' }}>
                    Other Management Utilities
                  </h3>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                    {allowedTabs.filter(tabKey => !['orders', 'products', 'users', 'refund-management', 'salary-management', 'express-locations', 'profile', 'dashboard'].includes(tabKey)).map((tabKey) => (
                      <button
                        key={tabKey}
                        onClick={() => setTab(tabKey)}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 8,
                          padding: '8px 14px',
                          background: '#ffffff',
                          border: '1px solid rgba(226, 195, 155, 0.35)',
                          borderRadius: 12,
                          fontSize: 12.5,
                          fontWeight: 700,
                          color: '#5e3e29',
                          cursor: 'pointer',
                          boxShadow: '0 3px 8px rgba(133, 89, 45, 0.02)',
                          transition: 'all 0.15s ease'
                        }}
                        onMouseEnter={(e) => {
                          e.currentTarget.style.background = 'rgba(255, 242, 223, 0.2)'
                          e.currentTarget.style.borderColor = 'rgba(217, 119, 6, 0.15)'
                        }}
                        onMouseLeave={(e) => {
                          e.currentTarget.style.background = '#ffffff'
                          e.currentTarget.style.borderColor = 'rgba(226, 195, 155, 0.35)'
                        }}
                      >
                        <span>{TAB_META[tabKey].icon}</span>
                        <span>{TAB_META[tabKey].label}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </>
          ) : (
            <motion.div initial={{ opacity: 0.95 }} animate={{ opacity: 1 }} transition={{ duration: 0.2 }}>
              {sectionComponents[tab] || (
                <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 14, padding: 18, color: '#64748b' }}>
                  Section unavailable.
                </div>
              )}
            </motion.div>
          )}
        </div>
      </div>
    </div>
  )
}
