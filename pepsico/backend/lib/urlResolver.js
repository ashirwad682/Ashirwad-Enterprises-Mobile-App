/**
 * URL Resolver Utility for Ashirwad Enterprises
 * Ensures verification links, redirect URLs, and email callbacks accurately route
 * to the live production domain in production, and to localhost only during local development.
 */

export const PRODUCTION_FRONTEND = 'https://pepsico-frontend.vercel.app';
export const PRODUCTION_BACKEND = 'https://pepsico-backend.vercel.app';

/**
 * Checks whether the current runtime environment is production
 * @returns {boolean}
 */
export function isProductionEnv() {
  if (process.env.NODE_ENV === 'production') return true;
  if (process.env.VERCEL === '1' || process.env.VERCEL === true) return true;
  if (process.env.AUTH_MODE === 'production') return true;
  return false;
}

/**
 * Resolves the canonical public Frontend URL (e.g. https://pepsico-frontend.vercel.app or http://localhost:5173)
 * @param {import('express').Request|null} [req] Optional incoming express request to inspect client origin
 * @returns {string} Fully qualified frontend URL without trailing slash
 */
export function resolveFrontendBase(req = null) {
  const isProd = isProductionEnv();

  // 1. Inspect incoming request headers (Origin / Referer)
  if (req && req.headers) {
    const origin = req.headers.origin;
    if (origin && typeof origin === 'string' && origin.startsWith('http')) {
      const cleanOrigin = origin.trim().replace(/\/$/, '');
      const isLocalOrigin = cleanOrigin.includes('localhost') || cleanOrigin.includes('127.0.0.1');
      if (!isLocalOrigin) {
        return cleanOrigin;
      }
      if (!isProd) {
        return cleanOrigin;
      }
    }

    const referer = req.headers.referer;
    if (referer && typeof referer === 'string' && referer.startsWith('http')) {
      try {
        const parsed = new URL(referer);
        const refOrigin = parsed.origin.replace(/\/$/, '');
        const isLocalRef = refOrigin.includes('localhost') || refOrigin.includes('127.0.0.1');
        if (!isLocalRef) {
          return refOrigin;
        }
        if (!isProd) {
          return refOrigin;
        }
      } catch (_) {}
    }
  }

  // 2. Check explicit environment variables
  const envFrontend = process.env.FRONTEND_URL || process.env.CLIENT_URL || process.env.APP_URL;
  if (envFrontend && typeof envFrontend === 'string') {
    const cleanEnv = envFrontend.trim().replace(/\/$/, '');
    const isLocalEnv = cleanEnv.includes('localhost') || cleanEnv.includes('127.0.0.1');
    if (!isLocalEnv) {
      return cleanEnv;
    }
    // If in production, never fall back to localhost from a local .env file
    if (!isProd) {
      return cleanEnv;
    }
  }

  // 3. In production mode, always return canonical production frontend
  if (isProd) {
    return PRODUCTION_FRONTEND;
  }

  // 4. Default to local development URL
  return 'http://localhost:5173';
}

/**
 * Resolves the canonical public Backend Server URL (e.g. https://pepsico-backend.vercel.app or http://localhost:5001)
 * @param {import('express').Request|null} [req] Optional incoming express request
 * @returns {string} Fully qualified backend server URL without trailing slash
 */
export function resolveServerBase(req = null) {
  const isProd = isProductionEnv();

  // 1. Check explicit backend environment variables
  const envBackend = process.env.BACKEND_URL || process.env.API_BASE_URL || process.env.SERVER_URL;
  if (envBackend && typeof envBackend === 'string') {
    const cleanEnv = envBackend.trim().replace(/\/$/, '');
    const isLocalEnv = cleanEnv.includes('localhost') || cleanEnv.includes('127.0.0.1');
    if (!isLocalEnv) {
      return cleanEnv;
    }
    if (!isProd) {
      return cleanEnv;
    }
  }

  // 2. Check reverse proxy headers on the incoming request
  if (req && req.headers) {
    const forwardedHost = req.headers['x-forwarded-host'];
    const forwardedProto = req.headers['x-forwarded-proto'];
    if (forwardedHost && typeof forwardedHost === 'string') {
      const cleanHost = forwardedHost.split(',')[0].trim();
      const isLocal = cleanHost.includes('localhost') || cleanHost.includes('127.0.0.1');
      if (!isLocal) {
        const proto = forwardedProto || 'https';
        return `${proto}://${cleanHost}`.replace(/\/$/, '');
      }
      if (!isProd) {
        const proto = forwardedProto || 'http';
        return `${proto}://${cleanHost}`.replace(/\/$/, '');
      }
    }

    const host = typeof req.get === 'function' ? req.get('host') : req.headers.host;
    if (host && typeof host === 'string') {
      const cleanHost = host.trim();
      const isLocal = cleanHost.includes('localhost') || cleanHost.includes('127.0.0.1');
      if (!isLocal) {
        const proto = (req.secure || forwardedProto === 'https') ? 'https' : 'http';
        return `${proto}://${cleanHost}`.replace(/\/$/, '');
      }
      if (!isProd) {
        const proto = (req.secure || forwardedProto === 'https') ? 'https' : 'http';
        return `${proto}://${cleanHost}`.replace(/\/$/, '');
      }
    }
  }

  // 3. In production mode, always return canonical production backend
  if (isProd) {
    return PRODUCTION_BACKEND;
  }

  // 4. Default to local development server URL
  return 'http://localhost:5001';
}
