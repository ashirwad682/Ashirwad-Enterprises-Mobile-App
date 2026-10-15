import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import BrandVideoLogo from '../components/BrandVideoLogo';
import { useBranding } from '../context/BrandingContext';

const API_BASE = import.meta.env.VITE_API_BASE 
  ? import.meta.env.VITE_API_BASE.replace(/\/$/, '') 
  : (import.meta.env.PROD ? '' : 'http://localhost:5001');

export default function ManagerLogin() {
  const { authorizedTitle } = useBranding();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState(null);
  const [successMessage, setSuccessMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  async function handleLogin(e) {
    e.preventDefault();
    setError(null);
    setSuccessMessage('');
    setLoading(true);
    const trimmedEmail = email.trim().toLowerCase();
    const trimmedPassword = password.trim();
    if (!trimmedEmail || !trimmedPassword) {
      setError('Email and password are required');
      setLoading(false);
      return;
    }
    try {
      const res = await fetch(`${API_BASE}/api/manager/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: trimmedEmail, password: trimmedPassword })
      });

      const contentType = res.headers.get("content-type");
      if (!contentType || !contentType.includes("application/json")) {
        throw new Error("Backend connection failed. Vercel returned HTML instead of JSON.");
      }

      const result = await res.json();
      setLoading(false);
      if (!res.ok) {
        setError(result.error || 'Login failed');
        return;
      }
      // Save token and permissions
      localStorage.setItem('manager_token', result.token);
      localStorage.setItem('manager_permissions', JSON.stringify(result.manager.permissions || []));
      localStorage.setItem('manager_is_active', String(Boolean(result.manager?.is_active)));
      localStorage.setItem('manager_name', result.manager?.full_name || '');
      localStorage.setItem('manager_profile_verification_status', result.manager?.profile_verification_status || 'Pending Verification');
      navigate('/manager-dashboard');
    } catch (err) {
      console.error(err);
      setError(err.message === 'Failed to fetch' ? 'Network error: Cannot connect to backend.' : err.message || 'Login failed. Please try again.');
      setLoading(false);
    }
  }

  async function handleForgotPasswordInline() {
    setError(null);
    setSuccessMessage('');
    const trimmedEmail = email.trim().toLowerCase();
    
    if (!trimmedEmail) {
      setError('Please enter your email address in the Email Address field first.');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/api/manager/password-reset/request-public`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: trimmedEmail })
      });

      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(payload.error || 'Failed to request password reset link');
      }

      setSuccessMessage(payload.message || 'Password reset link sent to your personal email.');
    } catch (err) {
      setError(err.message || 'Failed to request password reset link');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div style={{
      minHeight: '100vh',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: '24px',
      background: 'linear-gradient(135deg, #fcfbfa 0%, #f5eee0 100%)',
      position: 'relative',
      overflow: 'hidden',
      fontFamily: 'system-ui, -apple-system, sans-serif'
    }}>
      {/* Background Glow Spheres (Light Mode Warm Accents) */}
      <div style={{
        position: 'absolute',
        top: '10%',
        left: '15%',
        width: '300px',
        height: '300px',
        borderRadius: '50%',
        background: 'radial-gradient(circle, rgba(240, 100, 28, 0.06) 0%, rgba(240, 100, 28, 0) 70%)',
        filter: 'blur(40px)',
        pointerEvents: 'none',
        zIndex: 0
      }} />
      <div style={{
        position: 'absolute',
        bottom: '15%',
        right: '15%',
        width: '350px',
        height: '350px',
        borderRadius: '50%',
        background: 'radial-gradient(circle, rgba(163, 122, 62, 0.05) 0%, rgba(163, 122, 62, 0) 75%)',
        filter: 'blur(50px)',
        pointerEvents: 'none',
        zIndex: 0
      }} />

      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: 'easeOut' }}
        style={{
          background: '#ffffff',
          border: '1px solid #ebd2aa',
          borderRadius: '24px',
          padding: '40px',
          maxWidth: '440px',
          width: '100%',
          boxShadow: '0 20px 40px rgba(53, 36, 20, 0.06)',
          zIndex: 1,
          position: 'relative'
        }}
      >
        {/* Header Section */}
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', marginBottom: '32px', textAlign: 'center' }}>
          <motion.div
            whileHover={{ scale: 1.05, rotate: 2 }}
            style={{ marginBottom: '16px' }}
          >
            <BrandVideoLogo size={70} style={{ boxShadow: '0 12px 30px rgba(53,36,20,0.15)', borderRadius: '20px' }} />
          </motion.div>
          
          <h2 style={{ margin: '0 0 6px', color: '#a37a3e', fontSize: '24px', fontWeight: 800, letterSpacing: '-0.5px' }}>
            Ashirwad Enterprises
          </h2>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', margin: '4px 0 8px' }}>
            <span style={{ fontSize: '11px', color: '#f0641c', fontWeight: 800, letterSpacing: '1px', textTransform: 'uppercase' }}>
              {authorizedTitle}
            </span>
          </div>
          <p style={{ margin: 0, color: '#64748b', fontSize: '13px', lineHeight: 1.5 }}>
            Sign in to your manager account
          </p>
        </div>

        {/* Login Form */}
        <form onSubmit={handleLogin} style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          
          {/* Email input */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <label style={{ fontSize: '12px', fontWeight: 800, color: '#334155', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
              Email Address
            </label>
            <input 
              type="email" 
              value={email} 
              onChange={e => setEmail(e.target.value)} 
              required 
              placeholder="you@example.com"
              style={{
                background: '#ffffff',
                border: '1px solid #cbd5e1',
                borderRadius: '12px',
                padding: '0 16px',
                height: '46px',
                color: '#0f172a',
                fontSize: '14px',
                outline: 'none',
                transition: 'all 0.2s ease',
                width: '100%',
                boxSizing: 'border-box'
              }}
              onFocus={(e) => {
                e.target.style.border = '1px solid #f0641c';
                e.target.style.boxShadow = '0 0 0 3px rgba(240, 100, 28, 0.12)';
              }}
              onBlur={(e) => {
                e.target.style.border = '1px solid #cbd5e1';
                e.target.style.boxShadow = 'none';
              }}
            />
          </div>

          {/* Password input */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', position: 'relative' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <label style={{ fontSize: '12px', fontWeight: 800, color: '#334155', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                Password
              </label>
              <button 
                type="button"
                onClick={handleForgotPasswordInline}
                disabled={loading}
                style={{ 
                  fontSize: '12px', 
                  color: '#2563eb', 
                  textDecoration: 'none', 
                  fontWeight: 700,
                  background: 'none',
                  border: 'none',
                  cursor: loading ? 'not-allowed' : 'pointer',
                  padding: 0,
                  fontFamily: 'inherit',
                  outline: 'none'
                }}
              >
                Forgot password?
              </button>
            </div>
            <div style={{ position: 'relative', width: '100%' }}>
              <input 
                type={showPassword ? 'text' : 'password'} 
                value={password} 
                onChange={e => setPassword(e.target.value)} 
                required 
                placeholder="Enter your password"
                style={{
                  background: '#ffffff',
                  border: '1px solid #cbd5e1',
                  borderRadius: '12px',
                  padding: '0 46px 0 16px',
                  height: '46px',
                  color: '#0f172a',
                  fontSize: '14px',
                  outline: 'none',
                  transition: 'all 0.2s ease',
                  width: '100%',
                  boxSizing: 'border-box'
                }}
                onFocus={(e) => {
                  e.target.style.border = '1px solid #f0641c';
                  e.target.style.boxShadow = '0 0 0 3px rgba(240, 100, 28, 0.12)';
                }}
                onBlur={(e) => {
                  e.target.style.border = '1px solid #cbd5e1';
                  e.target.style.boxShadow = 'none';
                }}
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                style={{
                  position: 'absolute',
                  right: '12px',
                  top: '50%',
                  transform: 'translateY(-50%)',
                  background: 'none',
                  border: 'none',
                  color: '#64748b',
                  cursor: 'pointer',
                  fontSize: '12px',
                  fontWeight: 700,
                  padding: '4px 8px',
                  outline: 'none',
                  userSelect: 'none'
                }}
              >
                {showPassword ? 'HIDE' : 'SHOW'}
              </button>
            </div>
          </div>

          {error && (
            <motion.div 
              initial={{ opacity: 0, y: -5 }}
              animate={{ opacity: 1, y: 0 }}
              style={{ 
                background: '#fef2f2', 
                border: '1px solid #fca5a5', 
                borderRadius: '12px', 
                padding: '12px 16px', 
                color: '#b91c1c', 
                fontSize: '13px', 
                lineHeight: 1.4,
                fontWeight: 600
              }}
            >
              ⚠️ {error}
            </motion.div>
          )}

          {successMessage && (
            <motion.div 
              initial={{ opacity: 0, y: -5 }}
              animate={{ opacity: 1, y: 0 }}
              style={{ 
                background: '#dcfce7', 
                border: '1px solid #86efac', 
                borderRadius: '12px', 
                padding: '12px 16px', 
                color: '#166534', 
                fontSize: '13px', 
                lineHeight: 1.4,
                fontWeight: 600
              }}
            >
              ✓ {successMessage}
            </motion.div>
          )}

          <motion.button 
            whileHover={{ scale: 1.01 }}
            whileTap={{ scale: 0.99 }}
            type="submit" 
            disabled={loading} 
            style={{ 
              marginTop: '8px',
              height: '46px',
              borderRadius: '12px',
              border: 'none',
              background: 'linear-gradient(135deg, #f7a938 0%, #f0641c 100%)',
              color: '#fff',
              fontWeight: 800,
              fontSize: '15px',
              cursor: loading ? 'not-allowed' : 'pointer',
              boxShadow: '0 8px 20px rgba(240, 100, 28, 0.2)',
              transition: 'box-shadow 0.2s ease',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: '100%'
            }}
          >
            {loading ? 'Signing in...' : 'Sign In'}
          </motion.button>
        </form>

        <div style={{ marginTop: '24px', textAlign: 'center', borderTop: '1px solid #e2e8f0', paddingTop: '20px' }}>
          <Link 
            to="/" 
            style={{ 
              fontSize: '13px', 
              color: '#64748b', 
              textDecoration: 'none', 
              transition: 'color 0.2s ease',
              fontWeight: 600
            }}
            onMouseEnter={(e) => e.target.style.color = '#0f172a'}
            onMouseLeave={(e) => e.target.style.color = '#64748b'}
          >
            ← Back to main portal
          </Link>
        </div>
      </motion.div>
    </div>
  );
}
