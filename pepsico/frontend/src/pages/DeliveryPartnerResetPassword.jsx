import React, { useState } from 'react';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import BrandVideoLogo from '../components/BrandVideoLogo';

export default function DeliveryPartnerResetPassword() {
  const [searchParams] = useSearchParams();
  const token = String(searchParams.get('token') || '').trim();
  const navigate = useNavigate();

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  async function handleResetPassword(e) {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (!token) {
      setError('Invalid or missing reset token.');
      return;
    }

    if (password.length < 6) {
      setError('Password must be at least 6 characters long.');
      return;
    }

    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/delivery/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, password })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Failed to reset password.');
      }
      setSuccess(data.message || 'Password updated successfully. Redirecting to login...');
      setTimeout(() => navigate('/delivery-login'), 1800);
    } catch (err) {
      setError(err.message || 'Failed to reset password.');
    } finally {
      setLoading(false);
    }
  }

  if (!token) {
    return (
      <div style={pageStyle}>
        <div style={blobStyle1} />
        <div style={blobStyle2} />
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, ease: 'easeOut' }}
          style={cardStyle}
        >
          <div style={{ textAlign: 'center', padding: '8px 0' }}>
            <div style={{ fontSize: 40, marginBottom: 12 }}>⚠️</div>
            <h2 style={{ margin: '0 0 8px', color: '#a37a3e', fontSize: 22, fontWeight: 800 }}>
              Invalid Link
            </h2>
            <p style={{ margin: '0 0 24px', color: '#64748b', fontSize: 13 }}>
              This password reset link is invalid or has expired.
            </p>
            <Link to="/delivery-login" style={backBtnStyle}>
              ← Back to Delivery Login
            </Link>
          </div>
        </motion.div>
      </div>
    );
  }

  return (
    <div style={pageStyle}>
      {/* Background glow spheres */}
      <div style={blobStyle1} />
      <div style={blobStyle2} />

      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: 'easeOut' }}
        style={cardStyle}
      >
        {/* Header */}
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', marginBottom: 32, textAlign: 'center' }}>
          <motion.div whileHover={{ scale: 1.05, rotate: 2 }} style={{ marginBottom: 16 }}>
            <BrandVideoLogo size={70} style={{ boxShadow: '0 12px 30px rgba(53,36,20,0.15)', borderRadius: 20 }} />
          </motion.div>
          <h2 style={{ margin: '0 0 6px', color: '#a37a3e', fontSize: 24, fontWeight: 800, letterSpacing: '-0.5px' }}>
            Reset Password
          </h2>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, margin: '4px 0 8px' }}>
            <span style={{ fontSize: 11, color: '#f0641c', fontWeight: 800, letterSpacing: 1, textTransform: 'uppercase' }}>
              Delivery Partner Security
            </span>
          </div>
          <p style={{ margin: 0, color: '#64748b', fontSize: 13, lineHeight: 1.5 }}>
            Set a new secure password for your delivery account.
          </p>
        </div>

        {/* Form */}
        <form onSubmit={handleResetPassword} style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>

          {/* New Password */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <label style={labelStyle}>New Password</label>
            <div style={{ position: 'relative', width: '100%' }}>
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={e => setPassword(e.target.value)}
                required
                placeholder="Enter new password"
                style={inputStyle}
                onFocus={e => {
                  e.target.style.border = '1px solid #f0641c';
                  e.target.style.boxShadow = '0 0 0 3px rgba(240,100,28,0.12)';
                }}
                onBlur={e => {
                  e.target.style.border = '1px solid #cbd5e1';
                  e.target.style.boxShadow = 'none';
                }}
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                style={showHideBtnStyle}
              >
                {showPassword ? 'HIDE' : 'SHOW'}
              </button>
            </div>
          </div>

          {/* Confirm Password */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <label style={labelStyle}>Confirm New Password</label>
            <input
              type="password"
              value={confirmPassword}
              onChange={e => setConfirmPassword(e.target.value)}
              required
              placeholder="Confirm your password"
              style={inputStyle}
              onFocus={e => {
                e.target.style.border = '1px solid #f0641c';
                e.target.style.boxShadow = '0 0 0 3px rgba(240,100,28,0.12)';
              }}
              onBlur={e => {
                e.target.style.border = '1px solid #cbd5e1';
                e.target.style.boxShadow = 'none';
              }}
            />
          </div>

          <div style={{ fontSize: 11, color: '#64748b', marginTop: -4 }}>
            Use at least 6 characters with letters and numbers.
          </div>

          {error && (
            <motion.div
              initial={{ opacity: 0, y: -5 }}
              animate={{ opacity: 1, y: 0 }}
              style={{
                background: '#fef2f2',
                border: '1px solid #fca5a5',
                borderRadius: 12,
                padding: '12px 16px',
                color: '#b91c1c',
                fontSize: 13,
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
                borderRadius: 12,
                padding: '12px 16px',
                fontSize: 13,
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
              marginTop: 8,
              height: 46,
              borderRadius: 12,
              border: 'none',
              background: 'linear-gradient(135deg, #f7a938 0%, #f0641c 100%)',
              color: '#fff',
              fontWeight: 800,
              fontSize: 15,
              cursor: loading ? 'not-allowed' : 'pointer',
              boxShadow: '0 8px 20px rgba(240,100,28,0.2)',
              transition: 'box-shadow 0.2s ease',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: '100%',
              opacity: loading ? 0.7 : 1
            }}
          >
            {loading ? 'Updating...' : 'Update Password'}
          </motion.button>
        </form>

        {/* Back link */}
        <div style={{ marginTop: 24, textAlign: 'center', borderTop: '1px solid #e2e8f0', paddingTop: 20 }}>
          <Link
            to="/delivery-login"
            style={{ fontSize: 13, color: '#64748b', textDecoration: 'none', transition: 'color 0.2s ease', fontWeight: 600 }}
            onMouseEnter={e => e.target.style.color = '#0f172a'}
            onMouseLeave={e => e.target.style.color = '#64748b'}
          >
            ← Back to Delivery Login
          </Link>
        </div>
      </motion.div>
    </div>
  );
}

/* ─── Styles ─── */

const pageStyle = {
  minHeight: '100vh',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  padding: 24,
  background: 'linear-gradient(135deg, #fcfbfa 0%, #f5eee0 100%)',
  position: 'relative',
  overflow: 'hidden',
  fontFamily: 'system-ui, -apple-system, sans-serif'
};

const blobStyle1 = {
  position: 'absolute',
  top: '10%',
  left: '15%',
  width: 300,
  height: 300,
  borderRadius: '50%',
  background: 'radial-gradient(circle, rgba(240,100,28,0.06) 0%, rgba(240,100,28,0) 70%)',
  filter: 'blur(40px)',
  pointerEvents: 'none',
  zIndex: 0
};

const blobStyle2 = {
  position: 'absolute',
  bottom: '15%',
  right: '15%',
  width: 350,
  height: 350,
  borderRadius: '50%',
  background: 'radial-gradient(circle, rgba(163,122,62,0.05) 0%, rgba(163,122,62,0) 75%)',
  filter: 'blur(50px)',
  pointerEvents: 'none',
  zIndex: 0
};

const cardStyle = {
  background: '#ffffff',
  border: '1px solid #ebd2aa',
  borderRadius: 24,
  padding: 40,
  maxWidth: 440,
  width: '100%',
  boxShadow: '0 20px 40px rgba(53,36,20,0.06)',
  zIndex: 1,
  position: 'relative'
};

const labelStyle = {
  fontSize: 12,
  fontWeight: 800,
  color: '#334155',
  textTransform: 'uppercase',
  letterSpacing: '0.5px'
};

const inputStyle = {
  background: '#ffffff',
  border: '1px solid #cbd5e1',
  borderRadius: 12,
  padding: '0 46px 0 16px',
  height: 46,
  color: '#0f172a',
  fontSize: 14,
  outline: 'none',
  transition: 'all 0.2s ease',
  width: '100%',
  boxSizing: 'border-box'
};

const showHideBtnStyle = {
  position: 'absolute',
  right: 12,
  top: '50%',
  transform: 'translateY(-50%)',
  background: 'none',
  border: 'none',
  color: '#64748b',
  cursor: 'pointer',
  fontSize: 12,
  fontWeight: 700,
  padding: '4px 8px',
  outline: 'none',
  userSelect: 'none'
};

const backBtnStyle = {
  display: 'inline-block',
  padding: '12px 24px',
  background: '#f5eee0',
  border: '1px solid #ebd2aa',
  borderRadius: 12,
  color: '#a37a3e',
  textDecoration: 'none',
  fontWeight: 700,
  fontSize: 14
};
