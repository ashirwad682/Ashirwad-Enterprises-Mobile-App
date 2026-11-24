// Comprehensive Admin 2FA Automated Test Suite
import assert from 'node:assert/strict';
import http from 'http';

process.env.NODE_ENV = 'test';
process.env.ADMIN_KEY = 'super_secret_admin_key_for_testing_123';
process.env.ADMIN_2FA_EMAIL = 'ashirwadenterprisesbihar@gmail.com';

const { default: app, admin2FaChallenges } = await import('../server.js');

function dispatch(method, url, body = null, headers = {}) {
  return new Promise((resolve) => {
    const parsedUrl = new URL(url, 'http://localhost');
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
      let parsed = null;
      try {
        parsed = JSON.parse(respBody);
      } catch (_) {
        parsed = respBody;
      }
      resolve({ status: res.statusCode, data: parsed, body: respBody });
    };

    app(req, res);
  });
}

console.log('====================================================');
console.log('🧪 RUNNING COMPREHENSIVE ADMIN 2FA TEST SUITE');
console.log('====================================================\n');

// Test 1: Reject invalid admin access key
{
  const res = await dispatch('POST', '/api/admin/auth/login', {
    accessKey: 'wrong_key_12345'
  });
  assert.equal(res.status, 401, 'Invalid key should return 401');
  console.log('✅ Test 1 Passed: Invalid admin access key rejected with 401');
}

// Test 2: Valid access key triggers 2FA challenge and dispatches OTP
let tempToken = '';
let devOtp = '';
{
  const res = await dispatch('POST', '/api/admin/auth/login', {
    accessKey: 'super_secret_admin_key_for_testing_123'
  });
  assert.equal(res.status, 200, 'Valid key should return 200');
  assert.equal(res.data.requires2FA, true, 'Response must require 2FA');
  assert.equal(res.data.email, 'ashirwadenterprisesbihar@gmail.com', 'Target email must match');
  assert(res.data.tempToken, 'Must return temporary token');
  tempToken = res.data.tempToken;
  devOtp = res.data.devOtp;
  console.log(`✅ Test 2 Passed: 2FA challenge issued for ${res.data.email} with token: ${tempToken.slice(0, 10)}...`);
}

// Test 3: Frontend bypass block - Raw master key rejected when role is admin-web
{
  const res = await dispatch('GET', '/api/admin/warehouses', null, {
    'x-admin-key': 'super_secret_admin_key_for_testing_123',
    'x-client-role': 'admin-web'
  });
  assert.equal(res.status, 401, 'Frontend web request without 2FA token must be rejected with 401');
  console.log('✅ Test 3 Passed: Frontend bypass attempt with raw master key blocked with 401');
}

// Test 4: Temporary token alone cannot access admin protected routes
{
  const res = await dispatch('GET', '/api/admin/warehouses', null, {
    'x-admin-key': tempToken,
    'x-client-role': 'admin-web'
  });
  assert.equal(res.status, 401, 'Temp token must not grant admin protected route access');
  console.log('✅ Test 4 Passed: Unverified temp token cannot access protected admin routes');
}

// Test 5: Verify incorrect OTP decrements attempts counter
{
  const res = await dispatch('POST', '/api/admin/auth/verify-otp', {
    tempToken,
    otp: '000000'
  });
  assert.equal(res.status, 400, 'Invalid OTP should return 400');
  assert.equal(res.data.attemptsRemaining, 4, 'Remaining attempts must be 4');
  console.log('✅ Test 5 Passed: Incorrect OTP decrements remaining attempts to 4');
}

// Test 6: Resend OTP cooldown enforcement (30s)
{
  const res = await dispatch('POST', '/api/admin/auth/resend-otp', {
    tempToken
  });
  assert.equal(res.status, 429, 'Immediate resend should trigger 429 rate limit');
  console.log('✅ Test 6 Passed: Resend cooldown enforced within 30s window');
}

// Test 7: Verify correct OTP issues signed HMAC session token
let sessionToken = '';
{
  const challenge = admin2FaChallenges.get(tempToken);
  assert(challenge, 'Challenge must exist in in-memory map');

  const res = await dispatch('POST', '/api/admin/auth/verify-otp', {
    tempToken,
    otp: devOtp
  });
  assert.equal(res.status, 200, 'Valid OTP should return 200');
  assert.equal(res.data.verified, true, 'Response must confirm verified');
  assert(res.data.token.startsWith('adm_2fa_'), 'Session token must have adm_2fa_ prefix');
  sessionToken = res.data.token;
  console.log(`✅ Test 7 Passed: OTP verified successfully. Session token issued: ${sessionToken.slice(0, 20)}...`);
}

// Test 8: Challenge is deleted after successful verification (anti-replay)
{
  const replayRes = await dispatch('POST', '/api/admin/auth/verify-otp', {
    tempToken,
    otp: devOtp
  });
  assert.equal(replayRes.status, 400, 'Replayed verification with consumed tempToken must be rejected');
  console.log('✅ Test 8 Passed: Replay attack blocked, challenge consumed');
}

// Test 9: Verify session endpoint with valid 2FA session token
{
  const res = await dispatch('GET', '/api/admin/auth/verify-session', null, {
    'x-admin-key': sessionToken,
    'x-client-role': 'admin-web'
  });
  assert.equal(res.status, 200, 'Session verification should return 200');
  assert.equal(res.data.valid, true, 'Session must be reported as valid');
  assert.equal(res.data.email, 'ashirwadenterprisesbihar@gmail.com', 'Session email verified');
  console.log('✅ Test 9 Passed: Session verification endpoint validates active 2FA token');
}

// Test 10: Access protected admin route using verified 2FA token
{
  const res = await dispatch('GET', '/api/admin/warehouses', null, {
    'x-admin-key': sessionToken,
    'x-client-role': 'admin-web'
  });
  assert.equal(res.status, 200, 'Admin endpoint must allow verified 2FA session');
  console.log('✅ Test 10 Passed: Protected admin route successfully accessed with 2FA token');
}

// Test 11: Tampered session token rejected
{
  const tamperedToken = sessionToken.slice(0, -6) + 'abcdef';
  const res = await dispatch('GET', '/api/admin/auth/verify-session', null, {
    'x-admin-key': tamperedToken,
    'x-client-role': 'admin-web'
  });
  assert.equal(res.status, 401, 'Tampered token must return 401');
  console.log('✅ Test 11 Passed: Tampered cryptographic signature rejected');
}

// Test 12: Programmatic backend CLI scripts without admin-web header still work
{
  const res = await dispatch('GET', '/api/admin/warehouses', null, {
    'x-admin-key': 'super_secret_admin_key_for_testing_123'
  });
  assert.equal(res.status, 200, 'Programmatic backend scripts with direct admin key allowed');
  console.log('✅ Test 12 Passed: Programmatic backend maintenance and audit access preserved');
}

console.log('\n====================================================');
console.log('🎉 ALL 12 ADMIN 2FA TESTS PASSED WITH 100% SUCCESS!');
console.log('====================================================\n');
process.exit(0);
