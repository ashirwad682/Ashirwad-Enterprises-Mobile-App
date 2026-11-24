import createChatbotRouter from '../routes/chatbot.js';

async function testUserQueries() {
  console.log('=== TESTING CHATBOT ACCURACY ACROSS SPECIFIC USER QUERIES (DIRECT IN-MEMORY) ===\n');

  // Create mock DB
  const mockProducts = [
    { id: 'p1', name: 'Pepsi 500ml Pet Bottle', pack: '24 x 500ml Case', price: 840, mrp: 960, stock: 150, category: 'beverages' },
    { id: 'p2', name: 'Sting Energy Drink 250ml', pack: '30 x 250ml Case', price: 900, mrp: 1050, stock: 80, category: 'energy' },
    { id: 'p3', name: 'Lay\'s India\'s Magic Masala', pack: '50 x 50g Box', price: 950, mrp: 1000, stock: 0, category: 'snacks' }
  ];

  const mockSlabs = [
    {
      id: 'slab-1',
      product_id: 'p1',
      min_quantity: 10,
      discount_type: 'percent',
      discount_value: 5,
      start_date: '2026-01-01',
      end_date: '2027-12-31'
    },
    {
      id: 'slab-2',
      product_id: 'p1',
      min_quantity: 25,
      discount_type: 'percent',
      discount_value: 10,
      start_date: '2026-01-01',
      end_date: '2027-12-31'
    }
  ];

  const mockOrders = [
    {
      id: 'ord-883921-patna',
      user_id: 'user-123',
      status: 'Approved',
      total_amount: 14250,
      payment_method: 'Wholesale Wallet',
      created_at: '2026-11-14T10:30:00Z',
      shipping_method: 'standard',
      delivery_status: 'Out for Delivery',
      delivery_partner_id: 'dp-1'
    }
  ];

  const mockPartners = [
    {
      id: 'dp-1',
      name: 'Ramesh Kumar',
      mobile_number: '9876543210',
      vehicle_type: 'commercial_van',
      vehicle_number: 'BR-01-GB-4421',
      assigned_area: 'Patna Central Hub Route'
    }
  ];

  const mockDb = {
    from: (table) => {
      const builder = {
        select: (cols) => ({
          ...builder,
          eq: (col, val) => ({
            ...builder,
            maybeSingle: async () => {
              if (table === 'users') return { data: { id: val, full_name: 'Ashi Sharma', email: 'ashi@example.com', role: 'retailer', wallet_balance: 5000 } };
              if (table === 'wallets') return { data: { user_id: val, balance: 5000 } };
              return { data: null };
            },
            order: () => ({
              limit: async () => ({
                data: table === 'orders' ? (val === 'user-123' ? mockOrders : []) : []
              })
            }),
            limit: async () => ({
              data: table === 'orders' ? (val === 'user-123' ? mockOrders : []) : (table === 'products' ? mockProducts : [])
            }),
            then: (cb) => cb({ data: table === 'products' ? mockProducts : [] })
          }),
          in: (col, vals) => ({
            then: (cb) => cb({ data: [] })
          }),
          order: () => ({
            limit: async () => ({ data: table === 'orders' ? mockOrders : [] })
          }),
          then: (cb) => cb({ data: table === 'products' ? mockProducts : (table === 'product_slabs' || table === 'pricing_slabs' ? mockSlabs : (table === 'delivery_partners' ? mockPartners : [])) }),
          catch: () => ({ data: [] })
        }),
        insert: () => Promise.resolve({ data: [] })
      };
      return builder;
    }
  };

  const router = createChatbotRouter({ supabase: mockDb, supabaseAdmin: mockDb });
  // Find the POST /message route handler
  const messageLayer = router.stack.find(layer => layer.route && layer.route.path === '/message' && layer.route.methods.post);
  const messageHandler = messageLayer.route.stack[0].handle;

  async function query(message, userObj = { id: 'user-123', email: 'ashi@example.com', full_name: 'Ashi Sharma', role: 'retailer' }) {
    return new Promise((resolve, reject) => {
      const req = {
        body: { message, user: userObj },
        headers: {}
      };
      const res = {
        status: (code) => {
          res.statusCode = code;
          return res;
        },
        json: (data) => {
          resolve(data);
        }
      };
      messageHandler(req, res).catch(reject);
    });
  }

  let passed = 0;
  let total = 0;

  function test(condition, name, details = '') {
    total++;
    if (condition) {
      console.log(`✅ PASS: ${name}`);
      passed++;
    } else {
      console.error(`❌ FAIL: ${name} - Details: ${details}`);
    }
  }

  // Query 1: "Hi"
  const q1 = await query("Hi");
  test(q1.reply.includes('Hello') && !q1.reply.includes('Shubh Chhath Mahaparv to you, your family') && q1.reply.length < 250, 'Hi provides short, friendly greeting without repetitive festival essay', q1.reply);
  test(q1.festival === null, 'Hi does not provide festival metadata after festival expiry');

  // Query 2: "today date"
  const q2 = await query("today date");
  test(q2.reply.includes("Today's Date") && (q2.reply.includes("November") || q2.reply.includes("2026")), 'today date returns actual formatted date and IST time', q2.reply);
  test(q2.matchedSetting === null, 'today date does NOT match Settings: Profile & Business', JSON.stringify(q2.matchedSetting));
  test(q2.festival === null, 'today date does NOT attach festival banner to answer bubble', JSON.stringify(q2.festival));

  // Query 3: "last order"
  const q3 = await query("last order");
  test(q3.reply.includes('Latest Wholesale Order') && q3.reply.includes('Ramesh Kumar') && q3.reply.includes('14,250'), 'last order retrieves authenticated customer latest order and assigned driver', q3.reply);
  test(q3.matchedSetting === null, 'last order does NOT match Settings', JSON.stringify(q3.matchedSetting));
  test(q3.festival === null, 'last order does NOT attach festival banner to answer bubble', JSON.stringify(q3.festival));

  // Query 3b: "last order" for customer with NO orders
  const q3b = await query("last order", { id: 'user-new-no-orders', email: 'newuser@example.com', full_name: 'Pooja Singh', role: 'retailer' });
  test(q3b.reply.includes('No past wholesale orders were found') && q3b.reply.includes('/products'), 'last order for new customer clearly explains no orders found with catalog link', q3b.reply);

  // Query 4: "check stock"
  const q4 = await query("check stock");
  test(q4.reply.includes('Live Warehouse Inventory Check') || q4.reply.includes('In Stock'), 'check stock retrieves live warehouse inventory from database', q4.reply);
  test(q4.festival === null, 'check stock does NOT attach festival banner to answer bubble');

  // Query 5: "available offers"
  const q5 = await query("available offers");
  test(q5.reply.includes('Bulk Slab') || q5.reply.includes('Tier 1') || q5.reply.includes('5% OFF'), 'available offers returns verified active database slabs', q5.reply);
  test(q5.festival === null, 'available offers does NOT attach festival banner to answer bubble');

  // Query 6: "final price after discount"
  const q6 = await query("final price after discount");
  test(q6.reply.includes('Final Payable Amount') || q6.reply.includes('Final Price Calculation'), 'final price after discount calculates actual discount and net payable', q6.reply);
  test(q6.festival === null, 'final price after discount does NOT attach festival banner');

  // Query 7: "delivery time"
  const q7 = await query("delivery time");
  test(q7.reply.includes('24 to 48 hours') && q7.reply.includes('Express Delivery'), 'delivery time explains verified delivery policy', q7.reply);

  // Query 8: "chhath delivery schedule"
  const q8 = await query("chhath delivery schedule");
  test(q8.reply.includes('Chhath') && q8.reply.includes('08:00 AM') && q8.reply.includes('Patna Central'), 'chhath delivery schedule explains verified festive dispatch timings', q8.reply);

  // Query 9: "contact support"
  const q9 = await query("contact support");
  test(q9.reply.includes('6203984567') && (q9.reply.includes('ashirwadenterprisesbihar@gmail.com') || q9.reply.includes('support@')) && q9.reply.includes('/support/ticket'), 'contact support provides verified phone, email, and links', q9.reply);

  // Query 10: "How do I download the GST invoice for my order?"
  const q10 = await query("How do I download the GST invoice for my order?");
  test(q10.reply.includes('GST Tax Invoice') && q10.reply.includes('/dashboard/orders') && !q10.reply.includes('Privacy & Data'), 'download GST invoice provides order invoice steps without matching Privacy & Data', q10.reply);
  test(q10.matchedSetting === null, 'download GST invoice does not match settings', JSON.stringify(q10.matchedSetting));

  console.log(`\n=== RESULTS: ${passed}/${total} TESTS PASSED ===\n`);
  if (passed === total) {
    console.log('🎉 ALL ACCURACY & INTENT TESTS PASSED SUCCESSFULLY!');
    process.exit(0);
  } else {
    process.exit(1);
  }
}

testUserQueries().catch(err => {
  console.error('Fatal error in tests:', err);
  process.exit(1);
});
