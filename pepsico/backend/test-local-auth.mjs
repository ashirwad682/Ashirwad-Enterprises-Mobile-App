/**
 * Local Authentication & RBAC Verification Test Suite
 */

import http from 'http';

function makeRequest(options, postData = null) {
  return new Promise((resolve, reject) => {
    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => { data += chunk; });
      res.on('end', () => {
        let json = null;
        try { json = JSON.parse(data); } catch (_) {}
        resolve({ statusCode: res.statusCode, headers: res.headers, body: json || data });
      });
    });
    req.on('error', reject);
    if (postData) {
      req.write(typeof postData === 'string' ? postData : JSON.stringify(postData));
    }
    req.end();
  });
}

async function runTests() {
  console.log('====================================================');
  console.log('🧪 RUNNING LOCAL AUTH & RBAC VERIFICATION TESTS');
  console.log('====================================================\n');

  let passed = 0;
  let failed = 0;

  function assert(condition, testName, detail = '') {
    if (condition) {
      console.log(`✅ PASS: ${testName}`);
      passed++;
    } else {
      console.error(`❌ FAIL: ${testName} - ${detail}`);
      failed++;
    }
  }

  // TEST 1: Manager Login with valid credentials
  try {
    const res = await makeRequest({
      hostname: 'localhost',
      port: 5001,
      path: '/api/manager/login',
      method: 'POST',
      headers: { 'Content-Type': 'application/json' }
    }, {
      email: 'manager.test@ashirwad.local',
      password: 'ManagerPassword@123'
    });

    assert(
      res.statusCode === 200 && res.body?.token === 'dev-manager-token-001' && res.body?.manager?.permissions?.length > 0,
      'Manager Login with valid credentials',
      JSON.stringify(res.body)
    );
  } catch (err) {
    assert(false, 'Manager Login with valid credentials', err.message);
  }

  // TEST 2: Manager Login with invalid password
  try {
    const res = await makeRequest({
      hostname: 'localhost',
      port: 5001,
      path: '/api/manager/login',
      method: 'POST',
      headers: { 'Content-Type': 'application/json' }
    }, {
      email: 'manager.test@ashirwad.local',
      password: 'IncorrectPassword'
    });

    assert(
      res.statusCode === 401 && res.body?.error === 'Invalid password',
      'Manager Login rejects invalid password',
      JSON.stringify(res.body)
    );
  } catch (err) {
    assert(false, 'Manager Login rejects invalid password', err.message);
  }

  // TEST 3: Manager Authenticated Profile with valid dev token
  try {
    const res = await makeRequest({
      hostname: 'localhost',
      port: 5001,
      path: '/api/manager/profile',
      method: 'GET',
      headers: { 'x-manager-token': 'dev-manager-token-001' }
    });

    assert(
      res.statusCode === 200 && res.body?.manager?.id === 'manager-test-uuid',
      'Manager Profile accessed with dev token',
      JSON.stringify(res.body)
    );
  } catch (err) {
    assert(false, 'Manager Profile accessed with dev token', err.message);
  }

  // TEST 4: Manager Protected Route rejects unauthenticated request
  try {
    const res = await makeRequest({
      hostname: 'localhost',
      port: 5001,
      path: '/api/manager/profile',
      method: 'GET'
    });

    assert(
      res.statusCode === 401 && res.body?.error === 'Manager token required',
      'Manager Protected Route rejects missing token',
      JSON.stringify(res.body)
    );
  } catch (err) {
    assert(false, 'Manager Protected Route rejects missing token', err.message);
  }

  // TEST 5: Delivery Partner Login with valid credentials
  try {
    const res = await makeRequest({
      hostname: 'localhost',
      port: 5001,
      path: '/api/delivery/login',
      method: 'POST',
      headers: { 'Content-Type': 'application/json' }
    }, {
      email: 'delivery.test@ashirwad.local',
      password: 'DeliveryPassword@123'
    });

    assert(
      res.statusCode === 200 && res.body?.success === true && res.body?.deliveryPartner?.id === 'dp-test-001',
      'Delivery Partner Login with valid credentials',
      JSON.stringify(res.body)
    );
  } catch (err) {
    assert(false, 'Delivery Partner Login with valid credentials', err.message);
  }

  // TEST 6: Delivery Partner Login with invalid credentials
  try {
    const res = await makeRequest({
      hostname: 'localhost',
      port: 5001,
      path: '/api/delivery/login',
      method: 'POST',
      headers: { 'Content-Type': 'application/json' }
    }, {
      email: 'delivery.test@ashirwad.local',
      password: 'WrongPassword'
    });

    assert(
      res.statusCode === 401 && res.body?.error === 'Invalid credentials',
      'Delivery Partner Login rejects invalid credentials',
      JSON.stringify(res.body)
    );
  } catch (err) {
    assert(false, 'Delivery Partner Login rejects invalid credentials', err.message);
  }

  // TEST 7: Delivery Partner Stats with valid dp-id header
  try {
    const res = await makeRequest({
      hostname: 'localhost',
      port: 5001,
      path: '/api/delivery/stats/dp-test-001',
      method: 'GET',
      headers: { 'x-delivery-partner-id': 'dp-test-001' }
    });

    assert(
      res.statusCode === 200 && typeof res.body?.stats?.delivered === 'number',
      'Delivery Partner Stats returned for authenticated partner',
      JSON.stringify(res.body)
    );
  } catch (err) {
    assert(false, 'Delivery Partner Stats returned for authenticated partner', err.message);
  }

  // TEST 8: Warehouse Login with valid credentials
  let warehouseToken = '';
  try {
    const res = await makeRequest({
      hostname: 'localhost',
      port: 5001,
      path: '/api/warehouse/login',
      method: 'POST',
      headers: { 'Content-Type': 'application/json' }
    }, {
      username: 'warehouse.test',
      password: 'WarehousePassword@123'
    });

    warehouseToken = res.body?.token || '';
    assert(
      res.statusCode === 200 && res.body?.success === true && Boolean(warehouseToken),
      'Warehouse Login with valid credentials and issued token',
      JSON.stringify(res.body)
    );
  } catch (err) {
    assert(false, 'Warehouse Login with valid credentials and issued token', err.message);
  }

  // TEST 9: Warehouse Login with invalid credentials
  try {
    const res = await makeRequest({
      hostname: 'localhost',
      port: 5001,
      path: '/api/warehouse/login',
      method: 'POST',
      headers: { 'Content-Type': 'application/json' }
    }, {
      username: 'warehouse.test',
      password: 'IncorrectPassword'
    });

    assert(
      res.statusCode === 401 && res.body?.error === 'Invalid warehouse credentials',
      'Warehouse Login rejects invalid credentials',
      JSON.stringify(res.body)
    );
  } catch (err) {
    assert(false, 'Warehouse Login rejects invalid credentials', err.message);
  }

  // TEST 10: Warehouse Profile /me with authenticated token
  try {
    const res = await makeRequest({
      hostname: 'localhost',
      port: 5001,
      path: '/api/warehouse/me',
      method: 'GET',
      headers: {
        'x-warehouse-id': 'wh-test-001',
        'x-warehouse-auth': warehouseToken
      }
    });

    assert(
      res.statusCode === 200 && res.body?.success === true && res.body?.warehouse?.id === 'wh-test-001',
      'Warehouse /me session verified with signed token',
      JSON.stringify(res.body)
    );
  } catch (err) {
    assert(false, 'Warehouse /me session verified with signed token', err.message);
  }

  // TEST 11: Admin Access Key Validation
  try {
    const res = await makeRequest({
      hostname: 'localhost',
      port: 5001,
      path: '/api/admin/warehouses',
      method: 'GET',
      headers: { 'x-admin-api-key': 'Qk3uX9n7r2sP5w8yZa1cV4eB6mJ0tDs' }
    });

    assert(
      res.statusCode === 200 && Array.isArray(res.body) && res.body.length > 0,
      'Admin Warehouses accessed with secure test key',
      JSON.stringify(res.body)
    );
  } catch (err) {
    assert(false, 'Admin Warehouses accessed with secure test key', err.message);
  }

  // TEST 12: Admin Access Key Rejection with Invalid Key
  try {
    const res = await makeRequest({
      hostname: 'localhost',
      port: 5001,
      path: '/api/admin/warehouses',
      method: 'GET',
      headers: { 'x-admin-api-key': 'InvalidWrongAdminKey' }
    });

    assert(
      res.statusCode === 401,
      'Admin route rejects invalid admin key',
      JSON.stringify(res.body)
    );
  } catch (err) {
    assert(false, 'Admin route rejects invalid admin key', err.message);
  }

  // TEST 13: Cross-Role Protection (Warehouse token cannot access Admin endpoint)
  try {
    const res = await makeRequest({
      hostname: 'localhost',
      port: 5001,
      path: '/api/admin/warehouses',
      method: 'GET',
      headers: { 'x-warehouse-auth': warehouseToken }
    });

    assert(
      res.statusCode === 401,
      'Cross-role access prevented: Warehouse token rejected by Admin route',
      `Status: ${res.statusCode}`
    );
  } catch (err) {
    assert(false, 'Cross-role access prevented', err.message);
  }

  console.log('\n====================================================');
  console.log(`📊 TEST RESULTS: ${passed} PASSED, ${failed} FAILED`);
  console.log('====================================================\n');

  if (failed > 0) {
    process.exit(1);
  }
}

runTests().catch((e) => {
  console.error('Fatal test error:', e);
  process.exit(1);
});

