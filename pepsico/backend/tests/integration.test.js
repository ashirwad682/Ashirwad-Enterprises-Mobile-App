import { jest } from '@jest/globals'
import http from 'http'
import supertest from 'supertest'

process.env.NODE_ENV = 'test'
process.env.ADMIN_API_KEY = process.env.ADMIN_API_KEY || 'test-admin-key'
process.env.SUPABASE_URL = process.env.SUPABASE_URL || 'https://example.supabase.co'
process.env.SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || 'test-service-role-key'

await jest.unstable_mockModule('node-cron', () => {
  const schedule = jest.fn(() => ({
    start: jest.fn(),
    stop: jest.fn(),
    destroy: jest.fn()
  }))

  return {
    default: { schedule },
    schedule
  }
})

// Mock emailer and supabase before importing the server
await jest.unstable_mockModule('../lib/emailer.js', () => {
  const mockTransporter = { sendMail: jest.fn(async () => true) }
  const sendWelcomeEmail = jest.fn(async (to, name) => true)
  const sendApprovalEmail = jest.fn(async (to, name, email) => true)
  const sendOtpEmail = jest.fn(async (to, otp) => true)
  const sendOrderConfirmationEmail = jest.fn(async (to, orderData) => true)
  const sendOrderRejectionEmail = jest.fn(async (to, rejectionData) => true)
  const sendDeliveryOtpEmail = jest.fn(async (to, context) => true)
  const sendOrderDeliveredEmail = jest.fn(async (to, context, billPdf) => true)
  const sendEarlyDeliveryEmail = jest.fn(async (to, context) => true)
  const sendDeliveryResetPasswordEmail = jest.fn(async (to, resetLink) => true)
  const sendPartnerUpdateEmail = jest.fn(async (to, context) => true)
  const sendProductLaunchNotificationEmail = jest.fn(async (to, userName, product) => true)
  const sendWalletTopupEmail = jest.fn(async (to, data) => true)
  const sendPaymentRefundEmail = jest.fn(async (to, data) => true)
  const sendOrderCancellationEmail = jest.fn(async (to, context) => true)
  const sendAccountDeactivationEmail = jest.fn(async (to, context) => true)
  const sendSecondaryEmailLinkedEmail = jest.fn(async (to, context) => true)
  const sendSecondaryEmailApprovalRequestEmail = jest.fn(async (to, context) => true)
  const sendAdminIssueReportEmail = jest.fn(async (data) => true)
  const sendUserIssueConfirmationEmail = jest.fn(async (data) => true)
  const sendUserIssueStatusUpdateEmail = jest.fn(async (data) => true)
  const sendAdmin2FaOtpEmail = jest.fn(async (to, otp, meta) => true)
  const sendManager2FaOtpEmail = jest.fn(async (to, otp, meta) => true)
  const resolveUserDeliveryEmails = jest.fn(async (to) => [to])
  const getEmailBrandingContext = jest.fn(async (extra = {}) => extra)
  const normalizeDisplayIp = jest.fn((ip) => ip || '127.0.0.1')
  const ensureTransporter = jest.fn(() => mockTransporter)
  const isMailerConfigured = () => true
  return {
    sendWelcomeEmail,
    sendApprovalEmail,
    sendOtpEmail,
    sendOrderConfirmationEmail,
    sendOrderRejectionEmail,
    sendDeliveryOtpEmail,
    sendOrderDeliveredEmail,
    sendEarlyDeliveryEmail,
    sendDeliveryResetPasswordEmail,
    sendPartnerUpdateEmail,
    sendProductLaunchNotificationEmail,
    sendWalletTopupEmail,
    sendPaymentRefundEmail,
    sendOrderCancellationEmail,
    sendAccountDeactivationEmail,
    sendSecondaryEmailLinkedEmail,
    sendSecondaryEmailApprovalRequestEmail,
    sendAdminIssueReportEmail,
    sendUserIssueConfirmationEmail,
    sendUserIssueStatusUpdateEmail,
    sendAdmin2FaOtpEmail,
    sendManager2FaOtpEmail,
    resolveUserDeliveryEmails,
    getEmailBrandingContext,
    normalizeDisplayIp,
    ensureTransporter,
    isMailerConfigured
  }
})

await jest.unstable_mockModule('@supabase/supabase-js', () => {
  const users = new Map([
    ['uid1', {
      id: 'uid1',
      email: 'mock@example.com',
      full_name: 'Mock User',
      role: 'user',
      is_verified: false
    }]
  ])
  const products = new Map([
    ['prod-7up', {
      id: 'prod-7up',
      name: '7UP 500ml PET',
      price: 624,
      description: 'Test product'
    }]
  ])
  const orders = new Map([
    ['order-slab-1', {
      id: 'order-slab-1',
      user_id: 'uid1',
      items: [{ id: 'prod-7up', qty: 10, slab_discount: 124.8 }],
      subtotal: 6240,
      discount_total: 124.8,
      Slab_discount: 124.8,
      shipping_fee: 0,
      gst_amount: 305.76,
      total_amount: 6420.96,
      status: 'Delivered',
      created_at: '2026-05-28T08:00:00.000Z'
    }]
  ])
  const productSlabs = [
    {
      id: 'slab-1',
      product_id: 'prod-7up',
      min_quantity: 10,
      discount_type: 'percent',
      discount_value: 2,
      start_date: '2026-01-01T00:00:00.000Z',
      end_date: '2026-12-31T23:59:59.999Z'
    }
  ]

  const walletTransactions = [
    { id: 'wt-1', user_id: 'uid1', type: 'credit', amount: 150.00, transaction_type: 'manual_credit', status: 'completed', created_at: '2026-05-28T08:00:00.000Z' },
    { id: 'wt-2', user_id: 'uid1', type: 'debit', amount: 50.00, transaction_type: 'purchase', status: 'completed', created_at: '2026-05-28T08:05:00.000Z' }
  ]

  const refundsTable = []
  const notifications = []

  const getUserById = (id) => users.get(String(id)) || null

  const getRows = (table) => {
    if (table === 'users') return [...users.values()]
    if (table === 'orders') return [...orders.values()]
    if (table === 'products') return [...products.values()]
    if (table === 'product_slabs') return productSlabs
    if (table === 'wallet_transactions') return walletTransactions
    if (table === 'refunds') return refundsTable
    return []
  }

  const createQueryBuilder = (table) => ({
    select: () => {
      let rows = getRows(table)
      let isSingle = false
      let isMaybeSingle = false
      const query = {
        eq(column, value) {
          rows = rows.filter((row) => String(row?.[column]) === String(value))
          return query
        },
        neq(column, value) {
          rows = rows.filter((row) => String(row?.[column]) !== String(value))
          return query
        },
        in(column, values) {
          rows = rows.filter((row) => values.includes(row?.[column]))
          return query
        },
        gte(column, value) {
          rows = rows.filter((row) => !row?.[column] || new Date(row[column]) >= new Date(value))
          return query
        },
        lte(column, value) {
          rows = rows.filter((row) => !row?.[column] || new Date(row[column]) <= new Date(value))
          return query
        },
        order(column, options = {}) {
          const direction = options.ascending === false ? -1 : 1
          rows = [...rows].sort((a, b) => {
            const valA = a?.[column]
            const valB = b?.[column]
            if (typeof valA === 'string') {
              return valA.localeCompare(valB) * direction
            }
            return (Number(valA || 0) - Number(valB || 0)) * direction
          })
          return query
        },
        range(from, to) {
          rows = rows.slice(from, to + 1)
          return query
        },
        single() {
          isSingle = true
          return query
        },
        maybeSingle() {
          isMaybeSingle = true
          return query
        },
        then(onfulfilled) {
          let result
          if (isSingle) {
            const row = rows?.[0] || null
            result = row ? { data: row, error: null } : { data: null, error: { message: 'Not found' } }
          } else if (isMaybeSingle) {
            result = { data: rows?.[0] || null, error: null }
          } else {
            result = { data: rows, error: null }
          }
          return Promise.resolve(result).then(onfulfilled)
        }
      }
      return query
    },
    update: (patch = {}) => ({
      eq: (column, value) => ({
        select: async () => {
          if (table === 'users' && column === 'id') {
            const existing = getUserById(value)
            if (!existing) {
              return { data: [], error: null }
            }
            const updated = { ...existing, ...patch }
            users.set(String(value), updated)
            return { data: [updated], error: null }
          }
          return { data: [], error: null }
        }
      })
    }),
    insert: (rows = []) => {
      const insertedRows = Array.isArray(rows) ? rows : [rows]
      if (table === 'notifications') {
        notifications.push(...insertedRows)
      }
      return {
        data: insertedRows,
        error: null,
        select: async () => ({ data: insertedRows, error: null })
      }
    },
    upsert: async (rows = []) => {
      const upsertRows = Array.isArray(rows) ? rows : [rows]
      if (table === 'users') {
        for (const row of upsertRows) {
          const userId = String(row.id)
          const existing = users.get(userId) || {}
          users.set(userId, { ...existing, ...row })
        }
      }
      return { data: upsertRows, error: null }
    }
  })

  return {
    createClient: () => {
      return {
        from: (table) => createQueryBuilder(table),
        auth: {
          admin: {
            updateUserById: async (id) => ({
              data: {
                user: {
                  id,
                  email: 'mock@example.com',
                  user_metadata: { full_name: 'Mock User' },
                  email_confirmed_at: new Date().toISOString()
                }
              },
              error: null
            }),
            getUserById: async (id) => ({
              data: {
                user: {
                  id,
                  email: 'mock@example.com',
                  user_metadata: { full_name: 'Mock User' }
                }
              },
              error: null
            }),
            listUsers: async () => ({
              data: { users: [{ id: 'uid1', email: 'mock@example.com' }] },
              error: null
            }),
            deleteUser: async () => ({ data: {}, error: null })
          }
        },
        storage: {
          from: () => ({
            remove: async () => ({ data: [], error: null }),
            upload: async () => ({ data: {}, error: null }),
            createSignedUrl: async () => ({ data: { signedUrl: null }, error: null })
          })
        }
      }
    }
  }
})

function createInMemoryRequest(app) {
  const execute = (method, url, headers = {}, body = null) => {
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

      if (body !== null) {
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
        resolve({
          status: res.statusCode || 200,
          statusCode: res.statusCode || 200,
          headers: res.getHeaders?.() || {},
          text: respBody,
          body: parsed
        });
      };

      app(req, res);
    });
  };

  const createMethod = (method) => (url) => {
    const headers = {};
    let body = null;
    let finalUrl = url;
    const reqObj = {
      set(k, v) {
        headers[k.toLowerCase()] = v;
        return reqObj;
      },
      query(params) {
        if (params && typeof params === 'object') {
          const qs = new URLSearchParams(params).toString();
          finalUrl = finalUrl.includes('?') ? `${finalUrl}&${qs}` : `${finalUrl}?${qs}`;
        }
        return reqObj;
      },
      send(data) {
        body = data;
        return reqObj;
      },
      then(onFulfilled, onRejected) {
        return execute(method, finalUrl, headers, body).then(onFulfilled, onRejected);
      }
    };
    return reqObj;
  };

  return {
    get: createMethod('GET'),
    post: createMethod('POST'),
    patch: createMethod('PATCH'),
    put: createMethod('PUT'),
    delete: createMethod('DELETE')
  };
}

const { default: app } = await import('../server.js')
const request = createInMemoryRequest(app)

afterEach(() => {
  jest.clearAllMocks()
})

afterAll(async () => {
  jest.useRealTimers()
  await new Promise((resolve) => setImmediate(resolve))
})

describe('Registration endpoints (mocked)', () => {
  test('POST /api/auth/confirm-email with email looks up user and responds', async () => {
    const res = await request.post('/api/auth/confirm-email').send({ email: 'mock@example.com' })
    expect(res.status).toBe(200)
    expect(res.body).toHaveProperty('success', true)
  })

  test('PATCH /api/admin/users/:userId/verify updates and notifies', async () => {
    const res = await request.patch('/api/admin/users/uid1/verify')
      .set('x-admin-key', process.env.ADMIN_API_KEY)
      .send({ is_verified: true })
    expect([200,201,204]).toContain(res.status)
  })
})

describe('Bill generation', () => {
  test('GET /api/orders/:id/bill renders slab discount details from product slabs', async () => {
    const res = await request.get('/api/orders/order-slab-1/bill')

    expect(res.status).toBe(200)
    expect(res.text).toContain('Slab Discount Details:')
    expect(res.text).toContain('7UP 500ml PET (Qty: 10) - 2% off on 10+ Qty')
    expect(res.text).toContain('-₹124.80')
    expect(res.text).not.toContain('Qty -')
  })
})

describe('Transaction Summary Wallet Calculation', () => {
  test('GET /api/admin/transactions/summary calculates adminWalletBalance as Credits - Debits', async () => {
    const res = await request.get('/api/admin/transactions/summary')
      .set('x-admin-key', process.env.ADMIN_API_KEY)
      .query({ startDate: '2026-05-01', endDate: '2026-05-31' })

    expect(res.status).toBe(200)
    expect(res.body).toHaveProperty('totalWalletCredits', 150)
    expect(res.body).toHaveProperty('totalWalletDebits', 50)
    expect(res.body).toHaveProperty('adminWalletBalance', 100) // 150 - 50 = 100
  })
})
