import React, { useState } from 'react';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import BrandVideoLogo from '../components/BrandVideoLogo';

const API_BASE = import.meta.env.VITE_API_BASE 
  ? import.meta.env.VITE_API_BASE.replace(/\/$/, '') 
  : (import.meta.env.PROD ? '' : 'http://localhost:5001');

export default function ManagerPasswordReset() {
  const [params] = useSearchParams();
  const token = String(params.get('token') || '').trim();
  const navigate = useNavigate();

  // Reset phase states (when token exists)
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Request phase states (when no token exists)
  const [email, setEmail] = useState('');

  // General flow states
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Handle request link submission (no token flow)
  async function handleRequestLink(e) {
    e.preventDefault();
    setError('');
    setSuccess('');
    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail) {
      setError('Email address is required.');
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

      setSuccess(payload.message || 'Password reset link sent to your registered personal email.');
      setEmail('');
    } catch (err) {
      setError(err.message || 'Failed to send password reset link');
    } finally {
      setLoading(false);
    }
  }

  // Handle password update submission (token exists flow)
  async function handleResetPassword(e) {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (!token) {
      setError('Invalid or missing reset token.');
      return;
    }

    if (password.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }

    if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
      setError('Password must include at least one letter and one number.');
      return;
    }

    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/api/manager/password-reset/complete`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, password })
      });

      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(payload.error || 'Failed to reset password');
      }

      setSuccess(payload.message || 'Password updated successfully. Redirecting to manager login...');
      setTimeout(() => navigate('/manager-login'), 1800);
    } catch (err) {
      setError(err.message || 'Failed to reset password');
    } finally {
      setLoading(false);
    }
  }

  const isResetFlow = Boolean(token);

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
            {isResetFlow ? 'Reset Password' : 'Forgot Password'}
          </h2>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', margin: '4px 0 8px' }}>
            <span style={{ fontSize: '11px', color: '#f0641c', fontWeight: 800, letterSpacing: '1px', textTransform: 'uppercase' }}>
              Manager Security
            </span>
          </div>
          <p style={{ margin: 0, color: '#64748b', fontSize: '13px', lineHeight: 1.5 }}>
            {isResetFlow 
              ? 'Set a new secure password for your manager account.' 
              : 'Enter your registered company login email to receive a recovery link.'
            }
          </p>
        </div>

        {/* Form Container */}
        {isResetFlow ? (
          // RESET PASSWORD SUBMIT FORM (TOKEN EXISTS)
          <form onSubmit={handleResetPassword} style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            
            {/* New Password input */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <label style={{ fontSize: '12px', fontWeight: 800, color: '#334155', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                New Password
              </label>
              <div style={{ position: 'relative', width: '100%' }}>
                <input 
                  type={showPassword ? 'text' : 'password'} 
                  value={password} 
                  onChange={e => setPassword(e.target.value)} 
                  required 
                  placeholder="Enter new password"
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

            {/* Confirm Password input */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <label style={{ fontSize: '12px', fontWeight: 800, color: '#334155', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                Confirm New Password
              </label>
              <input 
                type="password" 
                value={confirmPassword} 
                onChange={e => setConfirmPassword(e.target.value)} 
                required 
                placeholder="Confirm your password"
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

            <div style={{ fontSize: '11px', color: '#64748b', marginTop: '-4px' }}>
              Use at least 8 characters with letters and numbers.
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

            {success && (
              <motion.div 
                initial={{ opacity: 0, y: -5 }}
                animate={{ opacity: 1, y: 0 }}
                style={{ 
                  background: '#dcfce7', 
                  border: '1px solid #86efac', 
                  color: '#166534', 
                  borderRadius: '12px', 
                  padding: '12px 16px', 
                  fontSize: '13px', 
                  lineHeight: 1.4,
                  fontWeight: 600
                }}
              >
                ✓ {success}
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
              {loading ? 'Updating...' : 'Update Password'}
            </motion.button>
          </form>
        ) : (
          // SEND LINK REQUEST FORM (NO TOKEN IN URL)
          <form onSubmit={handleRequestLink} style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            
            {/* Email input */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <label style={{ fontSize: '12px', fontWeight: 800, color: '#334155', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                Company Login Email
              </label>
              <input 
                type="email" 
                value={email} 
                onChange={e => setEmail(e.target.value)} 
                required 
                placeholder="manager@admin.com"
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

            {success && (
              <motion.div 
                initial={{ opacity: 0, y: -5 }}
                animate={{ opacity: 1, y: 0 }}
                style={{ 
                  background: '#dcfce7', 
                  border: '1px solid #86efac', 
                  color: '#166534', 
                  borderRadius: '12px', 
                  padding: '12px 16px', 
                  fontSize: '13px', 
                  lineHeight: 1.4,
                  fontWeight: 600
                }}
              >
                ✓ {success}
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
              {loading ? 'Sending link...' : 'Send Reset Link'}
            </motion.button>
          </form>
        )}

        <div style={{ marginTop: '24px', textAlign: 'center', borderTop: '1px solid #e2e8f0', paddingTop: '20px' }}>
          <Link 
            to="/manager-login" 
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
            ← Back to manager login
          </Link>
        </div>
      </motion.div>
    </div>
  );
}
