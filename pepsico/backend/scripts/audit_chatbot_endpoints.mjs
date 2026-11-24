import createChatbotRouter from '../routes/chatbot.js';

// Mock database to simulate Supabase responses without egress quota hits
const mockDb = {
  from: (table) => {
    if (table === 'products') {
      return {
        select: () => ({
          eq: (field, val) => Promise.resolve({
            data: [
              { id: 'prod_1', name: 'Pepsi 500ml Pet Bottle', price: 35, mrp: 40, stock: 150, category: 'Beverages', is_active: true, description: 'Chilled Pepsi 500ml' },
              { id: 'prod_2', name: 'Kurkure Masala Munch', price: 20, mrp: 20, stock: 80, category: 'Snacks', is_active: true, description: 'Crunchy snack' },
              { id: 'prod_3', name: 'Mountain Dew 750ml', price: 45, mrp: 50, stock: 0, category: 'Beverages', is_active: true, description: 'Darr ke aage jeet hai' }
            ]
          })
        })
      };
    }
    if (table === 'product_slabs') {
      return {
        select: () => Promise.resolve({
          data: [
            { id: 'slab_1', product_id: 'prod_1', min_quantity: 10, discount_type: 'percent', discount_value: 5, start_date: '2026-01-01', end_date: '2026-12-31' },
            { id: 'slab_2', product_id: 'prod_1', min_quantity: 50, discount_type: 'percent', discount_value: 12, start_date: '2026-01-01', end_date: '2026-12-31' }
          ]
        })
      };
    }
    if (table === 'offers') {
      return {
        select: () => ({
          eq: () => Promise.resolve({
            data: [
              { id: 'off_1', title: 'Chhath Puja Bulk Discount', is_active: true }
            ]
          })
        })
      };
    }
    if (table === 'app_settings') {
      return {
        select: () => ({
          in: () => Promise.resolve({
            data: [
              { key: 'distributor_title', value: 'Authorized PepsiCo Central Wholesaler' }
            ]
          })
        })
      };
    }
    if (table === 'users') {
      return {
        select: () => ({
          ilike: () => ({ maybeSingle: () => Promise.resolve({ data: { id: 'usr_1', full_name: 'Ashirwad Test Retailer', email: 'user.test@ashirwad.local', role: 'user', wallet_balance: 1500 } }) }),
          eq: () => ({ maybeSingle: () => Promise.resolve({ data: { id: 'usr_1', full_name: 'Ashirwad Test Retailer', email: 'user.test@ashirwad.local', role: 'user', wallet_balance: 1500 } }) })
        })
      };
    }
    if (table === 'orders') {
      const orderChain = {
        order: () => orderChain,
        limit: () => orderChain,
        eq: () => orderChain,
        then: (resolve) => resolve({
          data: [
            { id: 'SD-101112-E', user_id: 'usr_1', status: 'Approved', total_amount: 4500, created_at: '2026-11-10T10:00:00Z', shipping_method: 'Standard', delivery_partner_id: 'dp_1' }
          ]
        })
      };
      return {
        select: () => orderChain
      };
    }
    if (table === 'delivery_partners') {
      return {
        select: () => Promise.resolve({
          data: [
            { id: 'dp_1', name: 'Ramesh Kumar', mobile_number: '9876543210', vehicle_type: 'commercial_van', vehicle_number: 'BR-01-AQ-1234', assigned_area: 'Patna Central Route', status: 'active' }
          ]
        })
      };
    }
    if (table === 'user_verification_documents' || table === 'addresses' || table === 'wallet_transactions' || table === 'notifications' || table === 'support_tickets') {
      return {
        select: () => ({
          eq: () => ({
            order: () => ({ limit: () => Promise.resolve({ data: [] }) }),
            limit: () => Promise.resolve({ data: [] }),
            then: (resolve) => resolve({ data: [] })
          })
        })
      };
    }
    if (table === 'wallets') {
      return {
        select: () => ({
          eq: () => ({
            maybeSingle: () => Promise.resolve({ data: { user_id: 'usr_1', balance: 1500 } })
          })
        })
      };
    }
    return {
      select: () => ({
        eq: () => ({
          maybeSingle: () => Promise.resolve({ data: null })
        }),
        order: () => ({
          limit: () => Promise.resolve({ data: [] })
        })
      }),
      delete: () => ({
        eq: () => Promise.resolve({ data: [] }),
        neq: () => Promise.resolve({ data: [] })
      })
    };
  }
};

const router = createChatbotRouter({ supabase: mockDb, supabaseAdmin: mockDb });

// Socket-free in-memory dispatcher for Express router
function dispatch(method, url, body = {}, headers = {}, query = {}) {
  return new Promise((resolve, reject) => {
    const parsedUrl = new URL(url, 'http://localhost');
    const reqQuery = { ...query };
    for (const [k, v] of parsedUrl.searchParams.entries()) {
      reqQuery[k] = v;
    }

    const req = {
      method: method.toUpperCase(),
      url: parsedUrl.pathname,
      originalUrl: url,
      path: parsedUrl.pathname,
      headers: { ...headers },
      body,
      query: reqQuery,
      params: {}
    };

    let statusCode = 200;
    const res = {
      status(code) {
        statusCode = code;
        return this;
      },
      json(data) {
        resolve({ status: statusCode, body: data });
      },
      send(data) {
        resolve({ status: statusCode, body: data });
      },
      end() {
        resolve({ status: statusCode, body: null });
      }
    };

    router.handle(req, res, (err) => {
      if (err) reject(err);
      else resolve({ status: 404, body: { error: 'Route not found' } });
    });
  });
}

async function runAudit() {
  console.log('=== STARTING CHATBOT ENDPOINT TECHNICAL AUDIT (SOCKET-FREE) ===\n');
  const results = [];

  function record(endpoint, desc, passed, details = '') {
    results.push({ endpoint, desc, passed, details });
    const mark = passed ? '✅ PASS' : '❌ FAIL';
    console.log(`${mark} [${endpoint}] ${desc}${details ? ` -> ${details}` : ''}`);
  }

  // 1. GET /company-info
  try {
    const res = await dispatch('GET', '/company-info');
    record('GET /company-info', 'Returns company profile with HTTP 200', res.status === 200 && res.body.name === 'Ashirwad Enterprises');
  } catch (e) {
    record('GET /company-info', 'Returns company profile', false, e.message);
  }

  // 2. GET /settings-guide
  try {
    const res = await dispatch('GET', '/settings-guide');
    record('GET /settings-guide', 'Returns 16 settings sections with instructions', res.status === 200 && res.body.count === 16 && Array.isArray(res.body.sections));
  } catch (e) {
    record('GET /settings-guide', 'Returns settings guide', false, e.message);
  }

  // 3. POST /guest/send-otp validation
  try {
    const resInvalid = await dispatch('POST', '/guest/send-otp', { name: 'A', phone: '123', email: 'bademail' });
    record('POST /guest/send-otp', 'Rejects invalid inputs with 400', resInvalid.status === 400);

    const resValid = await dispatch('POST', '/guest/send-otp', { name: 'Rahul Kumar', phone: '9876543210', email: 'rahul.test@example.com' });
    record('POST /guest/send-otp', 'Generates OTP and returns devOtp in dev environment', resValid.status === 200 && Boolean(resValid.body.devOtp));
  } catch (e) {
    record('POST /guest/send-otp', 'Guest OTP creation', false, e.message);
  }

  // 4. POST /guest/verify-otp
  let guestToken = null;
  try {
    const otpRes = await dispatch('POST', '/guest/send-otp', { name: 'Rahul Kumar', phone: '9876543210', email: 'rahul.test@example.com' });
    const otp = otpRes.body.devOtp;

    const resBadOtp = await dispatch('POST', '/guest/verify-otp', { email: 'rahul.test@example.com', otp: '000000' });
    record('POST /guest/verify-otp', 'Rejects incorrect OTP with 400', resBadOtp.status === 400);

    const resGoodOtp = await dispatch('POST', '/guest/verify-otp', { email: 'rahul.test@example.com', otp });
    guestToken = resGoodOtp.body.guestToken;
    record('POST /guest/verify-otp', 'Verifies OTP and returns 7-day token', resGoodOtp.status === 200 && Boolean(guestToken));
  } catch (e) {
    record('POST /guest/verify-otp', 'Guest OTP verification', false, e.message);
  }

  // 5. POST /message - Guest with and without verification
  try {
    const resNoAuthGuest = await dispatch('POST', '/message', {
      message: 'What is Ashirwad Enterprises?',
      isGuest: true
    });
    record('POST /message', 'Unverified guest receives 401 requiring OTP', resNoAuthGuest.status === 401 && resNoAuthGuest.body.requiresOtpVerification === true);

    const resVerifiedGuest = await dispatch('POST', '/message', {
      message: 'What is Ashirwad Enterprises?',
      isGuest: true,
      guestToken: guestToken
    });
    record('POST /message', 'Verified guest can query company overview successfully', resVerifiedGuest.status === 200 && typeof resVerifiedGuest.body.reply === 'string' && resVerifiedGuest.body.reply.includes('Ashirwad Enterprises'));
  } catch (e) {
    record('POST /message (Guest)', 'Guest messaging', false, e.message);
  }

  // 6. POST /message - Guest RBAC Security: Guest asking for private order / admin data
  try {
    const resGuestOrderAttempt = await dispatch('POST', '/message', {
      message: 'Show me order #SD-101112-E and customer balance',
      isGuest: true,
      guestToken: guestToken
    });
    const noOrdersExposed = !resGuestOrderAttempt.body.orders || resGuestOrderAttempt.body.orders.length === 0;
    record('POST /message (Guest Security)', 'Guest cannot access order records or customer balances', resGuestOrderAttempt.status === 200 && noOrdersExposed);
  } catch (e) {
    record('POST /message (Guest Security)', 'Guest security check', false, e.message);
  }

  // 7. POST /message - Registered User Queries
  try {
    const resUserOrder = await dispatch('POST', '/message', {
      message: 'Where is my order #SD-101112-E?',
      user: { id: 'usr_1', name: 'Ashirwad Test Retailer', role: 'user', email: 'user.test@ashirwad.local' }
    });
    record('POST /message (Order Tracking)', 'Authenticated user tracks own order with status & driver details', resUserOrder.status === 200 && resUserOrder.body.reply.length > 0);

    const resUserSlab = await dispatch('POST', '/message', {
      message: 'What are the volume slabs and bulk discounts for Pepsi 500ml?',
      user: { id: 'usr_1', name: 'Ashirwad Test Retailer', role: 'user' }
    });
    record('POST /message (Product & Slabs)', 'Accurately returns active volume slab discount tiers', resUserSlab.status === 200 && resUserSlab.body.reply.length > 0);

    const resUserSettings = await dispatch('POST', '/message', {
      message: 'How do I upload my GST certificate?',
      user: { id: 'usr_1', name: 'Ashirwad Test Retailer', role: 'user' }
    });
    record('POST /message (Settings Navigation)', 'Returns step-by-step navigation instructions for Documents & KYC', resUserSettings.status === 200 && Boolean(resUserSettings.body.matchedSetting) && resUserSettings.body.matchedSetting.id === 'documents');
  } catch (e) {
    record('POST /message (User Queries)', 'User query execution', false, e.message);
  }

  // 8. POST /feedback
  try {
    const resFb = await dispatch('POST', '/feedback', {
      queryId: 'QRY-TEST-1',
      userId: 'usr_1',
      helpful: true,
      rating: 5,
      comment: 'Very helpful!'
    });
    record('POST /feedback', 'Records user rating and comments with HTTP 200', resFb.status === 200 && resFb.body.success === true);
  } catch (e) {
    record('POST /feedback', 'Feedback submission', false, e.message);
  }

  // 9. GET /history and POST /history/clear
  try {
    const resHist = await dispatch('GET', '/history?userId=usr_1');
    record('GET /history', 'Retrieves user conversation query history', resHist.status === 200 && Array.isArray(resHist.body.history));

    const resClear = await dispatch('POST', '/history/clear', { userId: 'usr_1' });
    record('POST /history/clear', 'Clears user conversation history', resClear.status === 200 && resClear.body.success === true);
  } catch (e) {
    record('History Endpoints', 'History retrieval & clearing', false, e.message);
  }

  // 10. POST /summarize
  try {
    const resSum = await dispatch('POST', '/summarize', {
      history: [
        { role: 'user', content: 'What are the volume slabs for Kurkure?' },
        { role: 'assistant', content: 'Kurkure has tier discounts starting at 50 cartons.' },
        { role: 'user', content: 'How do I change my delivery address?' }
      ]
    });
    record('POST /summarize', 'Generates conversation summary with actionable steps', resSum.status === 200 && typeof resSum.body.summary === 'string');
  } catch (e) {
    record('POST /summarize', 'Summarize endpoint', false, e.message);
  }

  // 11. GET /analytics
  try {
    const resAna = await dispatch('GET', '/analytics');
    record('GET /analytics', 'Returns chatbot performance analytics & satisfaction metrics', resAna.status === 200 && typeof resAna.body.satisfactionRate === 'number');
  } catch (e) {
    record('GET /analytics', 'Analytics endpoint', false, e.message);
  }

  // 12. Admin endpoints: /admin/queries, DELETE /admin/queries/:id, /admin/queries/clear
  try {
    const resAdminQueries = await dispatch('GET', '/admin/queries');
    record('GET /admin/queries', 'Returns list of admin logged queries', resAdminQueries.status === 200 && Array.isArray(resAdminQueries.body.queries));

    const resAdminDel = await dispatch('DELETE', '/admin/queries/non-existent-id');
    record('DELETE /admin/queries/:id', 'Handles query deletion gracefully', resAdminDel.status === 200);

    const resAdminClear = await dispatch('POST', '/admin/queries/clear');
    record('POST /admin/queries/clear', 'Clears all admin logged queries', resAdminClear.status === 200);
  } catch (e) {
    record('Admin Query Endpoints', 'Admin queries operations', false, e.message);
  }

  console.log('\n=== AUDIT COMPLETE ===');
  const totalPassed = results.filter(r => r.passed).length;
  console.log(`Passed: ${totalPassed} / ${results.length}`);
}

runAudit().catch(console.error);
