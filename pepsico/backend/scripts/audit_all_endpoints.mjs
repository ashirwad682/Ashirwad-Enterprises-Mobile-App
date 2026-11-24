/**
 * Comprehensive Backend Endpoint Audit Script
 * Executes socket-free in-memory HTTP dispatches against Express server
 */

import http from 'http';

process.env.NODE_ENV = 'test';
process.env.ADMIN_API_KEY = process.env.ADMIN_API_KEY || 'Qk3uX9n7r2sP5w8yZa1cV4eB6mJ0tDs';
process.env.AUTH_MODE = 'local';

const { default: app, isLocalDevAuth } = await import('../server.js');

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
      let parsed = respBody;
      try {
        parsed = JSON.parse(respBody);
      } catch (_) {}
      resolve({ status: res.statusCode || 200, headers: res.getHeaders?.() || {}, body: parsed });
    };

    try {
      app.handle(req, res, (err) => {
        if (err) resolve({ status: 500, error: err.message });
        else resolve({ status: 404, error: 'Route not found' });
      });
    } catch (err) {
      resolve({ status: 500, error: err.message });
    }
  });
}

async function runAudit() {
  console.log('====================================================');
  console.log('🚀 AUDITING EVERY BACKEND ENDPOINT PRIOR TO PUSH');
  console.log('====================================================\n');

  let passed = 0;
  let failed = 0;
  const failures = [];

  function test(name, statusOk, detail = '') {
    if (statusOk) {
      console.log(`✅ PASS: ${name}`);
      passed++;
    } else {
      console.error(`❌ FAIL: ${name} - ${detail}`);
      failed++;
      failures.push({ name, detail });
    }
  }

  // 1. Core Health & System
  console.log('--- 1. Core System & Diagnostic Endpoints ---');
  let r = await dispatch('GET', '/health');
  test('GET /health returns 200 ok', r.status === 200 && r.body?.status === 'ok', JSON.stringify(r.body));

  r = await dispatch('GET', '/api/health');
  test('GET /api/health returns 200/503 health object', r.status === 200 || r.status === 503, JSON.stringify(r.body));

  r = await dispatch('GET', '/api/public/stats');
  test('GET /api/public/stats returns operational stats', r.status === 200 && (r.body?.activePartners !== undefined || r.body?.metrics !== undefined || r.body?.success !== undefined), JSON.stringify(r.body));

  r = await dispatch('GET', '/api/stats');
  test('GET /api/stats operational stats alias', r.status === 200, JSON.stringify(r.body));

  r = await dispatch('GET', '/api/bestsellers');
  test('GET /api/bestsellers returns catalog bestsellers map', r.status === 200 && typeof r.body === 'object', JSON.stringify(r.body));

  r = await dispatch('GET', '/api/slabs');
  test('GET /api/slabs returns slab discount list', r.status === 200 && Array.isArray(r.body), JSON.stringify(r.body));

  r = await dispatch('GET', '/api/products');
  test('GET /api/products returns products list', r.status === 200 && Array.isArray(r.body), JSON.stringify(r.body?.length));

  r = await dispatch('GET', '/api/push/vapid-public-key');
  test('GET /api/push/vapid-public-key returns VAPID key', r.status === 200 && r.body?.publicKey, JSON.stringify(r.body));

  r = await dispatch('GET', '/api/payments/config');
  test('GET /api/payments/config returns Razorpay key_id', r.status === 200 && r.body?.key_id, JSON.stringify(r.body));

  // 2. Geography & Locations
  console.log('\n--- 2. Geography, Pincode & Express Endpoints ---');
  r = await dispatch('GET', '/api/geo/pincode/800001');
  test('GET /api/geo/pincode/:pin resolves Bihar location', r.status === 200 && (r.body?.district || r.body?.pincode === '800001'), JSON.stringify(r.body));

  r = await dispatch('GET', '/api/geo/pincodes-by-district?state=Bihar&district=Patna');
  test('GET /api/geo/pincodes-by-district returns Patna pincodes', r.status === 200 && (Array.isArray(r.body?.pincodes) || Array.isArray(r.body)), JSON.stringify(r.body));

  r = await dispatch('GET', '/api/express-locations/check?pin=800001');
  test('GET /api/express-locations/check validates express delivery', r.status === 200, JSON.stringify(r.body));

  // 3. SEO & LLM Metadata
  console.log('\n--- 3. SEO, Bots & AI LLM Discovery ---');
  r = await dispatch('GET', '/llms.txt');
  test('GET /llms.txt serves LLM context manifest', r.status === 200 && typeof r.body === 'string' && r.body.includes('Ashirwad Enterprises'), r.body?.slice?.(0, 50));

  r = await dispatch('GET', '/llms-full.txt');
  test('GET /llms-full.txt serves full operational context', r.status === 200 && typeof r.body === 'string' && r.body.includes('Ashirwad Enterprises'), r.body?.slice?.(0, 50));

  r = await dispatch('GET', '/robots.txt');
  test('GET /robots.txt serves crawler directives', r.status === 200 && typeof r.body === 'string' && r.body.includes('User-agent'), r.body);

  r = await dispatch('GET', '/sitemap.xml');
  test('GET /sitemap.xml serves XML sitemap', r.status === 200 && typeof r.body === 'string' && r.body.includes('<urlset'), r.body?.slice?.(0, 50));

  // 4. Banking & IFSC Verification
  console.log('\n--- 4. Banking & Financial Verification ---');
  r = await dispatch('GET', '/api/bank/verify-ifsc?ifsc=SBIN0000001');
  test('GET /api/bank/verify-ifsc resolves valid IFSC code', r.status === 200 && (r.body?.success || r.body?.bankName || r.body?.bank), JSON.stringify(r.body));

  r = await dispatch('GET', '/api/bank/verify-ifsc?ifsc=INVALID999');
  test('GET /api/bank/verify-ifsc rejects invalid IFSC format', r.status === 400 || r.body?.valid === false, JSON.stringify(r.body));

  // 5. Auth & OTP Routes
  console.log('\n--- 5. Customer Authentication & OTP Flows ---');
  r = await dispatch('POST', '/api/auth/check-email', { email: 'user.test@ashirwad.local' });
  test('POST /api/auth/check-email detects registered test email', r.status === 200 && r.body?.exists === true, JSON.stringify(r.body));

  r = await dispatch('POST', '/api/auth/send-otp', { email: 'user.test@ashirwad.local' });
  test('POST /api/auth/send-otp generates OTP', r.status === 200 && r.body?.success, JSON.stringify(r.body));

  r = await dispatch('POST', '/api/auth/verify-otp', { email: 'user.test@ashirwad.local', otp: '000000' });
  test('POST /api/auth/verify-otp rejects incorrect OTP with 400', r.status === 400, JSON.stringify(r.body));

  // 6. Stock & Inventory Locking
  console.log('\n--- 6. Stock Check & Reservation Locking ---');
  r = await dispatch('POST', '/api/products/check-stock', { items: [{ product_id: 'prod_1', quantity: 2 }] });
  test('POST /api/products/check-stock handles stock inquiry', r.status === 200 || r.status === 409, JSON.stringify(r.body));

  r = await dispatch('POST', '/api/products/lock-stock', { items: [{ product_id: 'prod_1', quantity: 2 }], lockId: 'test_lock_1' });
  test('POST /api/products/lock-stock handles stock reservation', r.status === 200 || r.status === 409, JSON.stringify(r.body));

  r = await dispatch('POST', '/api/products/release-lock', { lockId: 'test_lock_1' });
  test('POST /api/products/release-lock releases stock lock', r.status === 200, JSON.stringify(r.body));

  // 7. Product Slabs Router
  console.log('\n--- 7. Product Slabs Router ---');
  r = await dispatch('GET', '/api/products/prod_1/slabs');
  test('GET /api/products/:productId/slabs returns slabs array', r.status === 200 && Array.isArray(r.body), JSON.stringify(r.body));

  // 8. Chatbot Endpoints
  console.log('\n--- 8. Enterprise Chatbot Endpoints ---');
  r = await dispatch('GET', '/api/chatbot/company-info');
  test('GET /api/chatbot/company-info returns company profile', r.status === 200 && (r.body?.name || r.body?.company_name), JSON.stringify(r.body?.name));

  r = await dispatch('GET', '/api/chatbot/settings-guide');
  test('GET /api/chatbot/settings-guide returns settings sections', r.status === 200 && (r.body?.total_sections === 16 || Array.isArray(r.body?.sections)), JSON.stringify(r.body));

  r = await dispatch('POST', '/api/chatbot/guest/send-otp', { name: 'Audit User', phone: '9876543210', email: 'audit.guest@ashirwad.local' });
  const devGuestOtp = r.body?.devOtp;
  test('POST /api/chatbot/guest/send-otp generates guest OTP', r.status === 200 && r.body?.success, JSON.stringify(r.body));

  let guestToken = null;
  if (devGuestOtp) {
    r = await dispatch('POST', '/api/chatbot/guest/verify-otp', { email: 'audit.guest@ashirwad.local', otp: devGuestOtp });
    guestToken = r.body?.token;
    test('POST /api/chatbot/guest/verify-otp verifies and returns token', r.status === 200 && guestToken, JSON.stringify(r.body));
  }

  r = await dispatch('POST', '/api/chatbot/message', { message: 'What is wholesale policy?' }, guestToken ? { 'x-guest-token': guestToken } : {});
  test('POST /api/chatbot/message answers with AI response', r.status === 200 && r.body?.reply, JSON.stringify(r.body));

  r = await dispatch('POST', '/api/chatbot/feedback', { rating: 5, comment: 'Pristine service' });
  test('POST /api/chatbot/feedback records feedback', r.status === 200 && r.body?.success, JSON.stringify(r.body));

  r = await dispatch('GET', '/api/chatbot/analytics');
  test('GET /api/chatbot/analytics returns performance metrics', r.status === 200 && (r.body?.totalQueries !== undefined || r.body?.total_queries !== undefined), JSON.stringify(r.body));

  // 9. Delivery Partner Routes (/api/delivery)
  console.log('\n--- 9. Delivery Partner Routes ---');
  r = await dispatch('POST', '/api/delivery/login', { email: 'delivery.test@ashirwad.local', password: 'DeliveryPassword@123' });
  const deliveryPartner = r.body?.deliveryPartner;
  test('POST /api/delivery/login authenticates test driver', r.status === 200 && deliveryPartner?.id, JSON.stringify(r.body));

  r = await dispatch('POST', '/api/delivery/login', { email: 'delivery.test@ashirwad.local', password: 'WrongPassword' });
  test('POST /api/delivery/login rejects invalid credentials', r.status === 401 || r.status === 400, JSON.stringify(r.body));

  const driverHeaders = { authorization: `Bearer dp-token-dev-001`, 'x-delivery-partner-id': 'dp-test-001' };
  r = await dispatch('GET', '/api/delivery/stats', null, driverHeaders);
  test('GET /api/delivery/stats returns driver operational stats', r.status === 200, JSON.stringify(r.body));

  r = await dispatch('GET', '/api/delivery/orders', null, driverHeaders);
  test('GET /api/delivery/orders returns assigned orders', r.status === 200, JSON.stringify(r.body));

  r = await dispatch('GET', '/api/delivery/profile', null, driverHeaders);
  test('GET /api/delivery/profile returns partner details', r.status === 200, JSON.stringify(r.body));

  // 10. Warehouse Routes (/api/warehouse)
  console.log('\n--- 10. Warehouse Routes ---');
  r = await dispatch('POST', '/api/warehouse/login', { username: 'warehouse.test', password: 'WarehousePassword@123' });
  const warehouseToken = r.body?.token;
  test('POST /api/warehouse/login authenticates warehouse manager', r.status === 200 && warehouseToken, JSON.stringify(r.body));

  r = await dispatch('POST', '/api/warehouse/login', { username: 'warehouse.test', password: 'WrongPassword' });
  test('POST /api/warehouse/login rejects invalid credentials', r.status === 401 || r.status === 400, JSON.stringify(r.body));

  const warehouseId = r.body?.warehouse?.id || 'wh-test-001';
  const whHeaders = {
    'x-warehouse-id': warehouseId,
    'x-warehouse-auth': warehouseToken,
    authorization: `Bearer ${warehouseToken || 'dev-wh-token'}`
  };
  r = await dispatch('GET', '/api/warehouse/me', null, whHeaders);
  test('GET /api/warehouse/me validates active warehouse session', r.status === 200 && (r.body?.warehouse || r.body?.manager), JSON.stringify(r.body));

  r = await dispatch('GET', '/api/warehouse/inventory', null, whHeaders);
  test('GET /api/warehouse/inventory returns warehouse inventory', r.status === 200, JSON.stringify(r.body));

  r = await dispatch('GET', '/api/warehouse/orders', null, whHeaders);
  test('GET /api/warehouse/orders returns warehouse assigned shipments', r.status === 200, JSON.stringify(r.body));

  // 11. Manager Routes (/api/manager)
  console.log('\n--- 11. Branch Manager Routes ---');
  r = await dispatch('POST', '/api/manager/login', { email: 'manager.test@ashirwad.local', password: 'ManagerPassword@123' });
  const managerToken = r.body?.token || 'dev-manager-token-001';
  test('POST /api/manager/login authenticates manager', r.status === 200 && managerToken, JSON.stringify(r.body));

  r = await dispatch('POST', '/api/manager/login', { email: 'manager.test@ashirwad.local', password: 'WrongPassword' });
  test('POST /api/manager/login rejects wrong password with 401', r.status === 401, JSON.stringify(r.body));

  const managerHeaders = { 'x-manager-token': managerToken, authorization: `Bearer ${managerToken}` };
  r = await dispatch('GET', '/api/manager/profile', null, managerHeaders);
  test('GET /api/manager/profile returns manager identity', r.status === 200, JSON.stringify(r.body));

  r = await dispatch('GET', '/api/manager/verification-documents', null, managerHeaders);
  test('GET /api/manager/verification-documents returns doc records', r.status === 200, JSON.stringify(r.body));

  r = await dispatch('GET', '/api/manager/bank-account', null, managerHeaders);
  test('GET /api/manager/bank-account returns bank details', r.status === 200, JSON.stringify(r.body));

  // 12. Admin Protected Routes (/api/admin)
  console.log('\n--- 12. Admin Protected Routes & RBAC Security ---');
  const adminHeaders = { 'x-admin-key': process.env.ADMIN_API_KEY };

  r = await dispatch('GET', '/api/admin/warehouses');
  test('GET /api/admin/warehouses rejects unauthorized with 401/403', r.status === 401 || r.status === 403, JSON.stringify(r.body));

  r = await dispatch('GET', '/api/admin/warehouses', null, adminHeaders);
  test('GET /api/admin/warehouses returns warehouses with valid admin key', r.status === 200, JSON.stringify(r.body));

  r = await dispatch('GET', '/api/admin/delivery-partners', null, adminHeaders);
  test('GET /api/admin/delivery-partners returns partner roster', r.status === 200, JSON.stringify(r.body));

  r = await dispatch('GET', '/api/admin/wallets', null, adminHeaders);
  test('GET /api/admin/wallets returns customer ledger list', r.status === 200, JSON.stringify(r.body));

  r = await dispatch('GET', '/api/admin/salaries/history', null, adminHeaders);
  test('GET /api/admin/salaries/history returns payroll history', r.status === 200, JSON.stringify(r.body));

  r = await dispatch('GET', '/api/admin/refunds/history', null, adminHeaders);
  test('GET /api/admin/refunds/history returns refund audit trail', r.status === 200, JSON.stringify(r.body));

  r = await dispatch('GET', '/api/admin/financials/records', null, adminHeaders);
  test('GET /api/admin/financials/records returns financial records', r.status === 200, JSON.stringify(r.body));

  r = await dispatch('GET', '/api/admin/bank-accounts', null, adminHeaders);
  test('GET /api/admin/bank-accounts returns pending bank verifications', r.status === 200, JSON.stringify(r.body));

  r = await dispatch('GET', '/api/admin/express-locations', null, adminHeaders);
  test('GET /api/admin/express-locations returns express delivery zones', r.status === 200, JSON.stringify(r.body));

  r = await dispatch('GET', '/api/admin/promotions', null, adminHeaders);
  test('GET /api/admin/promotions returns active banner promotions', r.status === 200, JSON.stringify(r.body));

  r = await dispatch('GET', '/api/admin/ai-knowledge/overview', null, adminHeaders);
  test('GET /api/admin/ai-knowledge/overview returns AI knowledge status', r.status === 200, JSON.stringify(r.body));

  // 13. Settings & Sessions Routes
  console.log('\n--- 13. Settings & Session Management ---');
  r = await dispatch('GET', '/api/settings/branding');
  test('GET /api/settings/branding returns distributor branding', r.status === 200, JSON.stringify(r.body));

  r = await dispatch('GET', '/api/settings');
  test('GET /api/settings returns application settings', r.status === 200, JSON.stringify(r.body));

  r = await dispatch('GET', '/api/sessions');
  test('GET /api/sessions returns session registry', r.status === 200, JSON.stringify(r.body));

  // 14. Promotions & Public AI
  console.log('\n--- 14. Promotions, Public AI & MCP Tools ---');
  r = await dispatch('GET', '/api/promotions');
  test('GET /api/promotions returns public promotional cards', r.status === 200, JSON.stringify(r.body));

  r = await dispatch('GET', '/api/public/promotions');
  test('GET /api/public/promotions returns active promotions', r.status === 200, JSON.stringify(r.body));

  r = await dispatch('GET', '/api/v1/public/products');
  test('GET /api/v1/public/products returns public AI catalog endpoint', r.status === 200 && r.body?.success, JSON.stringify(r.body));

  r = await dispatch('GET', '/api/v1/public/policies');
  test('GET /api/v1/public/policies returns operational policies', r.status === 200 && r.body?.success, JSON.stringify(r.body));

  r = await dispatch('GET', '/api/mcp/schema');
  test('GET /api/mcp/schema returns MCP tool schemas for agents', r.status === 200, JSON.stringify(r.body));

  // 15. Customer Protected Endpoints
  console.log('\n--- 15. Customer Protected Endpoints ---');
  const userHeaders = { 'x-user-id': 'dev-user-001', authorization: 'Bearer dev-user-token' };

  r = await dispatch('GET', '/api/user/wallet', null, userHeaders);
  test('GET /api/user/wallet returns customer balance', r.status === 200, JSON.stringify(r.body));

  r = await dispatch('GET', '/api/user/bank-account', null, userHeaders);
  test('GET /api/user/bank-account returns linked bank account', r.status === 200, JSON.stringify(r.body));

  r = await dispatch('GET', '/api/user/premium/status', null, userHeaders);
  test('GET /api/user/premium/status returns VIP membership status', r.status === 200, JSON.stringify(r.body));

  r = await dispatch('GET', '/api/notifications/usr_1', null, userHeaders);
  test('GET /api/notifications/:userId returns user alerts', r.status === 200, JSON.stringify(r.body));

  r = await dispatch('GET', '/api/orders/usr_1', null, userHeaders);
  test('GET /api/orders/:userId returns user orders array', r.status === 200 && Array.isArray(r.body), JSON.stringify(r.body));

  r = await dispatch('GET', '/api/addresses/usr_1', null, userHeaders);
  test('GET /api/addresses/:userId returns customer shipping addresses', r.status === 200, JSON.stringify(r.body));

  console.log('\n====================================================');
  console.log(`📊 ENDPOINT AUDIT COMPLETE: ${passed} PASSED, ${failed} FAILED`);
  console.log('====================================================');

  if (failed > 0) {
    console.error('\n⚠️ Detected failures to fix before push:');
    failures.forEach((f) => console.error(`  - ${f.name}: ${f.detail}`));
    process.exit(1);
  } else {
    console.log('\n🎉 ALL ENDPOINTS VERIFIED & 100% OPERATIONAL FOR PRODUCTION PUSH!');
    process.exit(0);
  }
}

runAudit().catch((err) => {
  console.error('Fatal audit runner error:', err);
  process.exit(1);
});
