import React, { lazy, Suspense } from 'react'
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { CartProvider } from './context/CartContext'
import { AdminAuthProvider } from './context/AdminAuthContext'
import { DeliveryPartnerAuthProvider } from './context/DeliveryPartnerAuthContext'
import { WarehouseAuthProvider } from './context/WarehouseAuthContext'
import { ThemeProvider } from './theme/ThemeContext'
import { LiquidGlassProvider } from './context/LiquidGlassContext'
import { LanguageProvider } from './context/LanguageContext'
import { MusicProvider } from './context/MusicContext'
import { BrandingProvider } from './context/BrandingContext'
import { LoadingProvider } from './context/LoadingContext'

// --- Critical path: eagerly loaded (appear in initial bundle for fast FCP) ---
import DevAuthHelper from './components/DevAuthHelper'
import Navbar from './components/Navbar'
import ScrollToTop from './components/ScrollToTop'
import Footer from './components/Footer'
import PatrioticGlow from './components/PatrioticGlow'
import ProtectedRoute from './components/ProtectedRoute'
import AdminProtectedRoute from './components/AdminProtectedRoute'
import DeliveryPartnerProtectedRoute from './components/DeliveryPartnerProtectedRoute'
import WarehouseProtectedRoute from './components/WarehouseProtectedRoute'
import ManagerProtectedRoute from './components/ManagerProtectedRoute'
import Ashirwad3DLoader from './components/Ashirwad3DLoader'
import GlobalLoadingOverlay from './components/GlobalLoadingOverlay'
import BrandVideoLogo from './components/BrandVideoLogo'
import GlobalIssueReporter from './components/GlobalIssueReporter'
import HomePageBackground from './components/HomePageBackground'
import MobileAuthBridge from './components/MobileAuthBridge'

// Landing is the most critical page — eagerly loaded for instant FCP
import Landing from './pages/Landing'

// Error boundary — catches chunk load failures and JS errors from lazy pages
class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props)
    this.state = { hasError: false, error: null }
  }
  static getDerivedStateFromError(error) {
    return { hasError: true, error }
  }
  componentDidCatch(error, info) {
    console.error('[ErrorBoundary]', error, info)
  }
  render() {
    if (this.state.hasError) {
      return (
        <div style={{
          minHeight: '100vh', display: 'flex', flexDirection: 'column',
          alignItems: 'center', justifyContent: 'center', gap: 20,
          padding: 24, background: '#f8fafc', fontFamily: 'system-ui, sans-serif'
        }}>
          <BrandVideoLogo
            width={90}
            height={58}
            style={{
              borderRadius: 14,
              boxShadow: '0 8px 24px rgba(0, 0, 0, 0.12)'
            }}
          />
          <h2 style={{ color: '#0f172a', fontWeight: 800, fontSize: 22, textAlign: 'center' }}>
            Something went wrong
          </h2>
          <p style={{ color: '#64748b', fontSize: 14, textAlign: 'center', maxWidth: 320 }}>
            The page failed to load. This may be a temporary network issue.
          </p>
          <button
            onClick={() => window.location.reload()}
            style={{
              padding: '12px 28px', borderRadius: 12, border: 'none',
              background: 'linear-gradient(135deg, #f97316, #ea580c)',
              color: '#fff', fontWeight: 700, fontSize: 15, cursor: 'pointer'
            }}
          >
            Reload Page
          </button>
        </div>
      )
    }
    return this.props.children
  }
}


// --- All other pages: lazily loaded — only fetched when navigated to ---
const Login = lazy(() => import('./pages/Login'))
const Register = lazy(() => import('./pages/Register'))
const ResetPassword = lazy(() => import('./pages/ResetPassword'))
const Profile = lazy(() => import('./pages/Profile'))
const UserDashboard = lazy(() => import('./pages/UserDashboard'))
const Cart = lazy(() => import('./pages/Cart'))
const Checkout = lazy(() => import('./pages/Checkout'))
const RefundDetails = lazy(() => import('./pages/RefundDetails'))
const TrackOrder = lazy(() => import('./pages/TrackOrder'))

const AboutPage = lazy(() => import('./pages/AboutPage'))
const ContactPage = lazy(() => import('./pages/ContactPage'))
const PrivacyPolicy = lazy(() => import('./pages/PrivacyPolicy'))
const TermsConditions = lazy(() => import('./pages/TermsConditions'))
const ShippingPolicy = lazy(() => import('./pages/ShippingPolicy'))
const ReturnRefundPolicy = lazy(() => import('./pages/ReturnRefundPolicy'))
const SupportTicket = lazy(() => import('./pages/SupportTicket'))
const ChatAssistance = lazy(() => import('./pages/ChatAssistance'))
const AuthDebug = lazy(() => import('./pages/AuthDebug'))
const VerifyMembership = lazy(() => import('./pages/VerifyMembership'))
const AiInformation = lazy(() => import('./pages/AiInformation'))

const AdminLogin = lazy(() => import('./pages/AdminLogin'))
const AdminDashboard = lazy(() => import('./pages/AdminDashboard'))

const DeliveryPartnerLogin = lazy(() => import('./pages/DeliveryPartnerLogin'))
const DeliveryPartnerDashboard = lazy(() => import('./pages/DeliveryPartnerDashboard'))
const DeliveryPartnerResetPassword = lazy(() => import('./pages/DeliveryPartnerResetPassword'))

const WarehouseLogin = lazy(() => import('./pages/WarehouseLogin'))
const WarehouseDashboard = lazy(() => import('./pages/WarehouseDashboard'))

const ManagerLogin = lazy(() => import('./pages/ManagerLogin'))
const ManagerDashboard = lazy(() => import('./pages/ManagerDashboard'))
const ManagerPasswordReset = lazy(() => import('./pages/ManagerPasswordReset'))
const ManagerPersonalEmailVerify = lazy(() => import('./pages/ManagerPersonalEmailVerify'))
const AccessDenied = lazy(() => import('./pages/AccessDenied'))
const PublicPromotionPage = lazy(() => import('./pages/PublicPromotionPage'))
const NotFound = lazy(() => import('./pages/NotFound'))

// Minimal inline fallback — no additional imports, renders instantly
function PageFallback() {
  return (
    <div style={{
      minHeight: '65vh',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      width: '100%'
    }}>
      <Ashirwad3DLoader message="Loading page…" minHeight="auto" delayMs={100} />
    </div>
  )
}

function hasManagerSession() {
  return Boolean(localStorage.getItem('manager_token'))
}

export default function App() {
  const hasManagerAccess = hasManagerSession()

  return (
    <ErrorBoundary>
      <ThemeProvider>
        <LiquidGlassProvider>
          <LanguageProvider>
            <BrandingProvider>
              <LoadingProvider>
                <AdminAuthProvider>
                  <DeliveryPartnerAuthProvider>
                    <WarehouseAuthProvider>
                      <CartProvider>
                        <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
                          <MusicProvider>
                            <GlobalLoadingOverlay />
                            <PatrioticGlow />
                            <ScrollToTop />
                            <MobileAuthBridge />
                            <DevAuthHelper />
                            <Navbar />
                            <main id="main-content" role="main" style={{ flex: '1 0 auto', width: '100%', minHeight: '100vh', display: 'flex', flexDirection: 'column', position: 'relative' }}>
                              <HomePageBackground />
                              <Suspense fallback={<PageFallback />}>
                              <Routes>
                                {/* Critical landing page — no Suspense needed, eagerly imported */}
                                <Route path="/" element={<Landing />} />

                                {/* Public informational pages */}
                                <Route path="/about" element={<AboutPage />} />
                                <Route path="/contact" element={<ContactPage />} />
                                <Route path="/privacy-policy" element={<PrivacyPolicy />} />
                                <Route path="/terms-conditions" element={<TermsConditions />} />
                                <Route path="/shipping-policy" element={<ShippingPolicy />} />
                                <Route path="/return-refund-policy" element={<ReturnRefundPolicy />} />
                                <Route path="/ai-information" element={<AiInformation />} />
                                <Route path="/ai-docs" element={<Navigate to="/ai-information" replace />} />
                                <Route path="/support/ticket" element={<SupportTicket />} />
                                <Route path="/support/chat" element={<ChatAssistance />} />
                                <Route path="/auth-debug" element={<AuthDebug />} />
                                <Route path="/verify/membership" element={<VerifyMembership />} />
                                <Route path="/verify/invoice" element={<VerifyMembership />} />
                                <Route path="/verify-partner" element={<VerifyMembership />} />
                                {/* Public festive & promotional landing pages */}
                                <Route path="/promotions/:slug" element={<PublicPromotionPage />} />
                                <Route path="/promotion/:slug" element={<PublicPromotionPage />} />

                                {/* Auth pages */}
                                <Route path="/login" element={<Login />} />
                                <Route path="/register" element={<Register />} />
                                <Route path="/reset-password" element={<ResetPassword />} />
                                <Route path="/mobile-auth" element={<MobileAuthBridge />} />
                                <Route path="/auth/callback" element={<MobileAuthBridge />} />

                                {/* Direct cart & checkout route shortcuts */}
                                <Route path="/cart" element={<Navigate to="/dashboard/cart" replace />} />
                                <Route path="/checkout" element={<Navigate to="/dashboard/checkout" replace />} />
                                <Route path="/dashboard/support" element={<Navigate to="/support/ticket" replace />} />
                                <Route path="/products" element={<Navigate to="/dashboard/products" replace />} />
                                <Route path="/orders" element={<Navigate to="/dashboard/orders" replace />} />
                                {/* Public Live Order Tracking (Open to anyone without login, auto-expires when delivered) */}
                                <Route path="/track" element={<TrackOrder />} />
                                <Route path="/track/:id" element={<TrackOrder />} />
                                <Route path="/track-order" element={<TrackOrder />} />
                                <Route path="/track-order/:id" element={<TrackOrder />} />
                                <Route path="/live-track/:id" element={<TrackOrder />} />
                                <Route path="/analytics" element={<Navigate to="/dashboard/settings?tab=analytics" replace />} />

                                {/* Legal & policy route aliases / redirects */}
                                <Route path="/refund-status/:id" element={<RefundDetails />} />
                                <Route path="/refund-status" element={<RefundDetails />} />
                                <Route path="/refunds/:id" element={<RefundDetails />} />
                                <Route path="/terms" element={<Navigate to="/terms-conditions" replace />} />
                                <Route path="/terms-and-conditions" element={<Navigate to="/terms-conditions" replace />} />
                                <Route path="/terms-condition" element={<Navigate to="/terms-conditions" replace />} />
                                <Route path="/shipping" element={<Navigate to="/shipping-policy" replace />} />
                                <Route path="/refund" element={<Navigate to="/return-refund-policy" replace />} />
                                <Route path="/refund-policy" element={<Navigate to="/return-refund-policy" replace />} />
                                <Route path="/return-refund" element={<Navigate to="/return-refund-policy" replace />} />
                                <Route path="/privacy" element={<Navigate to="/privacy-policy" replace />} />
                                <Route path="/profile" element={<ProtectedRoute><Profile /></ProtectedRoute>} />
                                <Route path="/settings" element={<Navigate to="/dashboard/settings" replace />} />
                                <Route path="/settings/*" element={<Navigate to="/dashboard/settings" replace />} />
                                <Route
                                  path="/dashboard/*"
                                  element={
                                    <ProtectedRoute>
                                      <UserDashboard />
                                    </ProtectedRoute>
                                  }
                                />

                                {/* Admin area */}
                                <Route path="/admin/login" element={<AdminLogin />} />
                                <Route path="/admin" element={<AdminLogin />} />
                                <Route
                                  path="/admin/dashboard"
                                  element={
                                    <AdminProtectedRoute>
                                      <AdminDashboard />
                                    </AdminProtectedRoute>
                                  }
                                />

                                {/* Delivery partner area */}
                                <Route path="/delivery-login" element={<DeliveryPartnerLogin />} />
                                <Route path="/delivery-reset-password" element={<DeliveryPartnerResetPassword />} />
                                <Route
                                  path="/delivery-dashboard"
                                  element={
                                    <DeliveryPartnerProtectedRoute>
                                      <DeliveryPartnerDashboard />
                                    </DeliveryPartnerProtectedRoute>
                                  }
                                />
                                <Route
                                  path="/delevery"
                                  element={
                                    <DeliveryPartnerProtectedRoute>
                                      <DeliveryPartnerDashboard />
                                    </DeliveryPartnerProtectedRoute>
                                  }
                                />

                                {/* Warehouse area */}
                                <Route path="/warehouse-login" element={<WarehouseLogin />} />
                                <Route
                                  path="/warehouse"
                                  element={
                                    <WarehouseProtectedRoute>
                                      <WarehouseDashboard />
                                    </WarehouseProtectedRoute>
                                  }
                                />
                                <Route
                                  path="/warehouse-dashboard"
                                  element={
                                    <WarehouseProtectedRoute>
                                      <WarehouseDashboard />
                                    </WarehouseProtectedRoute>
                                  }
                                />

                                {/* Manager area */}
                                <Route path="/manager-login" element={<ManagerLogin />} />
                                <Route path="/manager-password-reset" element={<ManagerPasswordReset />} />
                                <Route path="/manager-personal-email-verify" element={<ManagerPersonalEmailVerify />} />
                                <Route
                                  path="/manager-dashboard"
                                  element={
                                    <ManagerProtectedRoute>
                                      <ManagerDashboard />
                                    </ManagerProtectedRoute>
                                  }
                                />
                                <Route path="*" element={<NotFound />} />
                              </Routes>
                            </Suspense>
                            </main>
                            <GlobalIssueReporter />
                            <Footer />
                          </MusicProvider>
                        </BrowserRouter>
                      </CartProvider>
                    </WarehouseAuthProvider>
                  </DeliveryPartnerAuthProvider>
                </AdminAuthProvider>
              </LoadingProvider>
            </BrandingProvider>
          </LanguageProvider>
        </LiquidGlassProvider>
      </ThemeProvider>
    </ErrorBoundary>
  )
}
