// Comprehensive Manager 2FA Automated Test Suite
import assert from 'node:assert/strict';
import http from 'http';

process.env.NODE_ENV = 'test';
process.env.AUTH_MODE = 'local';
process.env.ADMIN_KEY = 'super_secret_admin_key_for_testing_123';

const { 
  default: app, 
  manager2FaChallenges, 
  devTestManagerProfile,
  generateManager2FaSessionToken,
  verifyManager2FaSessionToken 
} = await import('../server.js');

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
console.log('🧪 RUNNING COMPREHENSIVE MANAGER 2FA TEST SUITE');
console.log('====================================================\n');

// Reset test manager profile to unverified first-time state
devTestManagerProfile.personal_email = null;
devTestManagerProfile.personal_email_verified = false;

// Test 1: Reject invalid password
console.log('Test 1: Reject invalid credentials...');
const res1 = await dispatch('POST', '/api/manager/login', {
  email: 'manager.test@ashirwad.local',
  password: 'WrongPassword@999'
});
assert.equal(res1.status, 401, 'Should return 401 for wrong password');
console.log('  ✓ Correctly rejected with 401 Unauthorized');

// Test 2: First-time manager login (credentials ok, personal_email missing -> setupRequired)
console.log('\nTest 2: First-time manager login triggers setupRequired...');
const res2 = await dispatch('POST', '/api/manager/login', {
  email: 'manager.test@ashirwad.local',
  password: 'ManagerPassword@123'
});
assert.equal(res2.status, 200, 'Should return 200 with 2FA setup required');
assert.equal(res2.data.requires2FA, true, 'requires2FA must be true');
assert.equal(res2.data.setupRequired, true, 'setupRequired must be true for unverified manager');
assert.ok(res2.data.tempToken, 'tempToken challenge must be issued');
console.log(`  ✓ setupRequired challenge issued. TempToken: ${res2.data.tempToken.slice(0, 8)}...`);

const firstTimeTempToken = res2.data.tempToken;

// Test 3: Reject invalid email format in register-email
console.log('\nTest 3: Reject invalid email address on registration...');
const res3 = await dispatch('POST', '/api/manager/auth/register-email', {
  tempToken: firstTimeTempToken,
  personalEmail: 'invalid-email-no-domain'
});
assert.equal(res3.status, 400, 'Should reject malformed personal email');
console.log('  ✓ Malformed personal email correctly rejected with 400');

// Test 4: Register valid personal email (dispatches OTP)
console.log('\nTest 4: Register valid personal email...');
const res4 = await dispatch('POST', '/api/manager/auth/register-email', {
  tempToken: firstTimeTempToken,
  personalEmail: 'manager.personal@gmail.com'
});
assert.equal(res4.status, 200, 'Should register email and issue OTP challenge');
assert.ok(res4.data.maskedEmail.includes('@gmail.com'), 'Masked email should contain domain');
assert.ok(res4.data.devOtp, 'devOtp should be present in local dev mode');
console.log(`  ✓ Personal email registered. Masked: ${res4.data.maskedEmail}, DevOTP: ${res4.data.devOtp}`);

const registeredTempToken = res4.data.tempToken || firstTimeTempToken;
const activeOtp = res4.data.devOtp;

// Test 5: Verify incorrect OTP decrements attempts
console.log('\nTest 5: Wrong OTP code decrement attempt count...');
const res5 = await dispatch('POST', '/api/manager/auth/verify-otp', {
  tempToken: registeredTempToken,
  otp: '000000'
});
assert.equal(res5.status, 400, 'Should return 400 for wrong OTP');
assert.equal(res5.data.attemptsRemaining, 4, 'Remaining attempts must be 4');
console.log('  ✓ Incorrect OTP rejected. Attempts remaining: 4');

// Test 6: Verify OTP resend cooldown limit
console.log('\nTest 6: Enforce OTP resend cooldown...');
const res6 = await dispatch('POST', '/api/manager/auth/resend-otp', {
  tempToken: registeredTempToken
});
assert.equal(res6.status, 429, 'Should return 429 when cooldown is active');
console.log('  ✓ Resend cooldown enforced with 429 Too Many Requests');

// Test 7: Correct OTP verification & session token issuance
console.log('\nTest 7: Successful OTP verification...');
const res7 = await dispatch('POST', '/api/manager/auth/verify-otp', {
  tempToken: registeredTempToken,
  otp: activeOtp
});
assert.equal(res7.status, 200, 'Should return 200 on valid OTP');
assert.ok(res7.data.token.startsWith('mgr_2fa_'), 'Session token must be prefixed with mgr_2fa_');
assert.equal(devTestManagerProfile.personal_email, 'manager.personal@gmail.com');
assert.equal(devTestManagerProfile.personal_email_verified, true);
console.log(`  ✓ 2FA session token issued: ${res7.data.token.slice(0, 20)}...`);
console.log('  ✓ Personal email permanently marked as verified.');

const validManagerSessionToken = res7.data.token;

// Test 8: Subsequent login automatically sends OTP (no setup required)
console.log('\nTest 8: Subsequent login automatically dispatches OTP to verified email...');
const res8 = await dispatch('POST', '/api/manager/login', {
  email: 'manager.test@ashirwad.local',
  password: 'ManagerPassword@123'
});
assert.equal(res8.status, 200);
assert.equal(res8.data.requires2FA, true);
assert.equal(res8.data.setupRequired, false, 'setupRequired must be FALSE for subsequent logins');
assert.ok(res8.data.maskedEmail.includes('@gmail.com'));
console.log(`  ✓ Automatically dispatched OTP to ${res8.data.maskedEmail} without prompting for email.`);

// Test 9: Bypass protection: Raw manager token rejected for manager-web
console.log('\nTest 9: Raw manager token bypass attempt rejected...');
const res9 = await dispatch('GET', '/api/manager/auth/verify-session', null, {
  'x-manager-token': 'manager-test-uuid',
  'x-client-role': 'manager-web'
});
assert.equal(res9.status, 401, 'Should block raw unverified manager token');
console.log('  ✓ Bypass attempt rejected with 401 Unauthorized');

// Test 10: Valid 2FA manager token accepted for session verification
console.log('\nTest 10: Valid 2FA session token accepted...');
const res10 = await dispatch('GET', '/api/manager/auth/verify-session', null, {
  'x-manager-token': validManagerSessionToken,
  'x-client-role': 'manager-web'
});
assert.equal(res10.status, 200);
assert.equal(res10.data.valid, true);
assert.equal(res10.data.verified2FA, true);
console.log('  ✓ 2FA session token verified successfully');

// Test 11: Admin-authorized personal email change endpoint
console.log('\nTest 11: Admin-authorized personal email change...');
const res11Unauthorized = await dispatch('POST', '/api/admin/managers/manager-test-uuid/personal-email/change', {
  newPersonalEmail: 'updated.manager@gmail.com',
  reason: 'Manager changed corporate security email'
});
assert.equal(res11Unauthorized.status, 401, 'Must require admin key');

const res11Authorized = await dispatch('POST', '/api/admin/managers/manager-test-uuid/personal-email/change', {
  newPersonalEmail: 'updated.manager@gmail.com',
  reason: 'Manager changed corporate security email'
}, {
  'x-admin-key': 'Qk3uX9n7r2sP5w8yZa1cV4eB6mJ0tDs'
});
assert.equal(res11Authorized.status, 200, 'Admin authorized change should succeed');
assert.equal(devTestManagerProfile.personal_email, 'updated.manager@gmail.com');
console.log('  ✓ Admin successfully updated manager personal email with audit logging');

console.log('\n====================================================');
console.log('🎉 ALL 11 MANAGER 2FA AUTOMATED TESTS PASSED (100%)');
console.log('====================================================\n');
process.exit(0);
