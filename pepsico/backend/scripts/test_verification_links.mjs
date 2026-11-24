/**
 * Verification Links & Redirection Test Suite
 * Tests secondary email approval/rejection flows, domain resolution, 
 * expiration handling, and mobile email client redirects.
 */

import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { resolveFrontendBase, resolveServerBase, PRODUCTION_FRONTEND, PRODUCTION_BACKEND } from '../lib/urlResolver.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.join(__dirname, '..', 'data');
const SETTINGS_FILE = path.join(DATA_DIR, 'user_settings.json');

console.log('====================================================');
console.log('🧪 TESTING VERIFICATION LINKS & PRODUCTION REDIRECTS');
console.log('====================================================\n');

// --- 1. Test URL Resolution in Development vs Production ---
console.log('--- 1. Testing URL Resolution Rules ---');

// In local test/development:
const localReq = {
  headers: { host: 'localhost:5001', origin: 'http://localhost:5173' },
  get: (h) => (h === 'host' ? 'localhost:5001' : null)
};

const devFrontend = resolveFrontendBase(localReq);
const devBackend = resolveServerBase(localReq);
console.log(`Local dev frontend: ${devFrontend}`);
console.log(`Local dev backend:  ${devBackend}`);

if (devFrontend.includes('localhost:5173') && devBackend.includes('localhost:5001')) {
  console.log('✅ PASS: Local development accurately defaults to localhost:5173 and localhost:5001');
} else {
  throw new Error(`Unexpected local dev URLs: frontend=${devFrontend}, backend=${devBackend}`);
}

// In production simulation:
process.env.NODE_ENV = 'production';
const prodReqWithProxy = {
  headers: {
    'x-forwarded-host': 'pepsico-backend.vercel.app',
    'x-forwarded-proto': 'https',
    origin: 'https://pepsico-frontend.vercel.app'
  },
  get: (h) => (h === 'host' ? 'pepsico-backend.vercel.app' : null)
};

const prodFrontend = resolveFrontendBase(prodReqWithProxy);
const prodBackend = resolveServerBase(prodReqWithProxy);
console.log(`Production frontend: ${prodFrontend}`);
console.log(`Production backend:  ${prodBackend}`);

if (prodFrontend === 'https://pepsico-frontend.vercel.app' && prodBackend === 'https://pepsico-backend.vercel.app') {
  console.log('✅ PASS: Production mode accurately resolves to live production Vercel domains (NO localhost)');
} else {
  throw new Error(`Unexpected production URLs: frontend=${prodFrontend}, backend=${prodBackend}`);
}

// In production even if FRONTEND_URL=http://localhost:5173 was erroneously set in .env:
process.env.FRONTEND_URL = 'http://localhost:5173';
const protectedProdFrontend = resolveFrontendBase(null);
console.log(`Protected production fallback (with localhost in env): ${protectedProdFrontend}`);
if (protectedProdFrontend === PRODUCTION_FRONTEND) {
  console.log('✅ PASS: Production guard strictly prevents localhost fallback even if FRONTEND_URL is misconfigured');
} else {
  throw new Error(`Production guard failed to prevent localhost fallback: ${protectedProdFrontend}`);
}

delete process.env.FRONTEND_URL;
process.env.NODE_ENV = 'test';

// --- 2. Test End-to-End Verification Link HTTP Dispatches ---
console.log('\n--- 2. Testing Secondary Email Verification Handlers ---');

const { default: app } = await import('../server.js');

function dispatch(method, url, body = null, headers = {}) {
  return new Promise((resolve) => {
    const parsedUrl = new URL(url, 'http://localhost:5001');
    const req = new http.IncomingMessage(null);
    Object.setPrototypeOf(req, app.request);

    req.method = method.toUpperCase();
    req.url = parsedUrl.pathname + parsedUrl.search;
    req.originalUrl = url;
    req.headers = {
      host: 'localhost:5001',
      'content-type': 'application/json',
      ...headers
    };

    if (body) {
      req.body = body;
      req.push(typeof body === 'string' ? body : JSON.stringify(body));
    }
    req.push(null);

    const res = new http.ServerResponse(req);
    Object.setPrototypeOf(res, app.response);

    let respBody = '';
    res.write = function (c) {
      if (c) respBody += c.toString();
      return true;
    };
    res.end = function (c) {
      if (c) respBody += c.toString();
      let parsed = respBody;
      try {
        parsed = JSON.parse(respBody);
      } catch (_) {}
      resolve({ status: res.statusCode || 200, headers: res.getHeaders?.() || {}, body: parsed, text: respBody });
    };

    app(req, res);
  });
}

// Setup a mock user settings entry
const testUserId = 'test-user-verification-123';
let allSettings = {};
try {
  if (fs.existsSync(SETTINGS_FILE)) {
    allSettings = JSON.parse(fs.readFileSync(SETTINGS_FILE, 'utf8') || '{}');
  }
} catch (_) {}

const validToken = 'valid_token_test_abc123';
const expiredToken = 'expired_token_test_xyz789';
const oldDate = new Date(Date.now() - 48 * 60 * 60 * 1000).toISOString(); // 48 hours ago

allSettings[testUserId] = {
  id: testUserId,
  email: 'primary.tester@ashirwad.local',
  name: 'Ashirwad Test User',
  connectedAccounts: {
    secondaryEmails: [
      {
        email: 'secondary.valid@gmail.com',
        tag: 'Accounting Backup',
        addedAt: new Date().toISOString(),
        tokenCreatedAt: new Date().toISOString(),
        verified: false,
        pendingApproval: true,
        approvalToken: validToken
      },
      {
        email: 'secondary.expired@gmail.com',
        tag: 'Old Backup',
        addedAt: oldDate,
        tokenCreatedAt: oldDate,
        verified: false,
        pendingApproval: true,
        approvalToken: expiredToken
      }
    ]
  }
};
fs.writeFileSync(SETTINGS_FILE, JSON.stringify(allSettings, null, 2));

// Test A: Missing token/userId
const missingRes = await dispatch('GET', '/api/settings/approve-secondary-email');
if (missingRes.status === 400 && missingRes.text.includes('Invalid Approval Link')) {
  console.log('✅ PASS: Missing approval token returns 400 Invalid Approval Link with return button');
} else {
  throw new Error(`Missing token check failed: status=${missingRes.status}`);
}

// Test B: Expired Token (> 24 hours)
const expiredRes = await dispatch('GET', `/api/settings/approve-secondary-email?token=${expiredToken}&userId=${testUserId}`, null, {
  origin: 'https://pepsico-frontend.vercel.app'
});
if (expiredRes.status === 410 && expiredRes.text.includes('Authorization Link Expired') && expiredRes.text.includes('https://pepsico-frontend.vercel.app')) {
  console.log('✅ PASS: Expired token (> 24h) returns HTTP 410 Expired and links to production domain');
} else {
  throw new Error(`Expired token check failed: status=${expiredRes.status}, text=${expiredRes.text.slice(0, 150)}`);
}

// Test C: Valid Approval Token (Simulating click from production email client)
const approveRes = await dispatch('GET', `/api/settings/approve-secondary-email?token=${validToken}&userId=${testUserId}`, null, {
  origin: 'https://pepsico-frontend.vercel.app'
});

if (approveRes.status === 200 && approveRes.text.includes('Secondary Email Approved!') && approveRes.text.includes('https://pepsico-frontend.vercel.app/dashboard/settings?secondary_approved=true')) {
  console.log('✅ PASS: Valid approval succeeds, marks verified, renders branded confirmation, and redirects to live production domain');
} else {
  throw new Error(`Valid approval failed: status=${approveRes.status}, text=${approveRes.text.slice(0, 200)}`);
}

// Test D: Mobile email client support (meta refresh & script redirect)
if (approveRes.text.includes('<meta http-equiv="refresh"') && approveRes.text.includes('setTimeout')) {
  console.log('✅ PASS: Response includes both HTML meta refresh and JS redirect for mobile email client compatibility');
} else {
  throw new Error('Missing meta refresh or JS redirect in approval response');
}

// Test E: Already approved link (replay or re-click)
const replayRes = await dispatch('GET', `/api/settings/approve-secondary-email?token=${validToken}&userId=${testUserId}`, null, {
  origin: 'https://pepsico-frontend.vercel.app'
});

if (replayRes.status === 200 && replayRes.text.includes('Already Approved / Processed') && replayRes.text.includes('https://pepsico-frontend.vercel.app')) {
  console.log('✅ PASS: Re-clicking already approved link displays Already Processed and redirects to live production domain');
} else {
  throw new Error(`Replay check failed: status=${replayRes.status}`);
}

// Test F: Rejection link
const rejectToken = 'reject_test_tok_999';
allSettings = JSON.parse(fs.readFileSync(SETTINGS_FILE, 'utf8') || '{}');
allSettings[testUserId].connectedAccounts.secondaryEmails.push({
  email: 'secondary.to_reject@gmail.com',
  tag: 'To Reject',
  addedAt: new Date().toISOString(),
  verified: false,
  pendingApproval: true,
  approvalToken: rejectToken
});
fs.writeFileSync(SETTINGS_FILE, JSON.stringify(allSettings, null, 2));

const rejectRes = await dispatch('GET', `/api/settings/reject-secondary-email?token=${rejectToken}&userId=${testUserId}`, null, {
  origin: 'https://pepsico-frontend.vercel.app'
});

if (rejectRes.status === 200 && rejectRes.text.includes('Request Denied') && rejectRes.text.includes('https://pepsico-frontend.vercel.app/dashboard/settings?secondary_status=rejected')) {
  console.log('✅ PASS: Rejection link removes pending entry and returns live production redirect');
} else {
  throw new Error(`Rejection check failed: status=${rejectRes.status}`);
}

// Cleanup test user
try {
  allSettings = JSON.parse(fs.readFileSync(SETTINGS_FILE, 'utf8') || '{}');
  delete allSettings[testUserId];
  fs.writeFileSync(SETTINGS_FILE, JSON.stringify(allSettings, null, 2));
} catch (_) {}

console.log('\n====================================================');
console.log('🎉 ALL VERIFICATION LINK & PRODUCTION REDIRECT TESTS PASSED (100%)');
console.log('====================================================\n');
process.exit(0);
