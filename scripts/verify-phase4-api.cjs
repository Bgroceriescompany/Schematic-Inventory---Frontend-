const http = require('http');

function request(options, body) {
  return new Promise((resolve, reject) => {
    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, body: JSON.parse(data) });
        } catch (e) {
          resolve({ status: res.statusCode, raw: data });
        }
      });
    });
    req.on('error', reject);
    if (body) {
      req.write(typeof body === 'string' ? body : JSON.stringify(body));
    }
    req.end();
  });
}

async function run() {
  console.log('--- Testing Phase 4 API Endpoints ---');

  // 0. Authenticate to get JWT token
  console.log('\n0. Authenticating as admin...');
  const loginRes = await request({
    host: 'localhost',
    port: 8083,
    path: '/api/auth/login',
    method: 'POST',
    headers: { 'Content-Type': 'application/json' }
  }, {
    username: 'admin',
    password: 'admin123'
  });
  const token = loginRes.body?.data?.token;
  console.log('Login status:', loginRes.status, 'Token acquired:', !!token);

  const authHeaders = {
    'Content-Type': 'application/json',
    ...(token ? { 'Authorization': 'Bearer ' + token } : {})
  };

  // 1. Dashboard Metrics
  console.log('\n1. Testing GET /api/stock/dashboard-metrics...');
  const dashRes = await request({
    host: 'localhost',
    port: 8083,
    path: '/api/stock/dashboard-metrics',
    method: 'GET',
    headers: authHeaders
  });
  console.log('Dashboard status:', dashRes.status, 'Success:', dashRes.body?.success);
  console.log('Metrics summary:', JSON.stringify(dashRes.body?.data, null, 2));

  // 2. Fetch a sample product
  console.log('\n2. Fetching a sample product...');
  const prodRes = await request({
    host: 'localhost',
    port: 8083,
    path: '/api/products',
    method: 'GET',
    headers: authHeaders
  });
  const products = prodRes.body?.data || [];
  if (!products.length) {
    console.error('No products found in DB!');
    return;
  }
  const sampleProd = products[0];
  console.log('Using sample product:', sampleProd.id, sampleProd.sku, sampleProd.nameEn, 'Temp:', sampleProd.temperatureClass);

  // 3. Receive into Staging
  console.log('\n3. Testing POST /api/receiving/staging...');
  const rcvRes = await request({
    host: 'localhost',
    port: 8083,
    path: '/api/receiving/staging',
    method: 'POST',
    headers: authHeaders
  }, {
    productId: sampleProd.id,
    qty: 25,
    batchNo: 'BATCH-RCV-001',
    expiryDate: '2026-11-20',
    refDoc: 'PO-2026-909-' + Date.now(),
    reason: 'Initial PO Delivery',
    userId: 'Receiver Tom'
  });
  console.log('Receiving status:', rcvRes.status, 'Data:', rcvRes.body?.message || rcvRes.body);

  // 4. View Staging Inventory
  console.log('\n4. Testing GET /api/receiving/staging...');
  const stagingRes = await request({
    host: 'localhost',
    port: 8083,
    path: '/api/receiving/staging',
    method: 'GET',
    headers: authHeaders
  });
  console.log('Staging items count:', stagingRes.body?.data?.length);

  // 5. Put-Away Suggestions
  console.log('\n5. Testing GET /api/receiving/put-away-suggestions...');
  const putAwayRes = await request({
    host: 'localhost',
    port: 8083,
    path: `/api/receiving/put-away-suggestions?productId=${sampleProd.id}&batchNo=BATCH-RCV-001`,
    method: 'GET',
    headers: authHeaders
  });
  console.log('Put-away status:', putAwayRes.status, 'Suggestions count:', putAwayRes.body?.data?.suggestions?.length);
  if (putAwayRes.body?.data?.suggestions?.length) {
    console.log('Top suggestion:', putAwayRes.body.data.suggestions[0]);
  }

  // 6. Expiry Report
  console.log('\n6. Testing GET /api/stock/expiry-report?days=30...');
  const expRes = await request({
    host: 'localhost',
    port: 8083,
    path: '/api/stock/expiry-report?days=30',
    method: 'GET',
    headers: authHeaders
  });
  console.log('Expiry report items count:', expRes.body?.data?.length);

  // 7. Cycle Count Flow
  console.log('\n7. Testing Cycle Count Flow...');
  const createCountRes = await request({
    host: 'localhost',
    port: 8083,
    path: '/api/cycle-counts',
    method: 'POST',
    headers: authHeaders
  }, {
    zoneCode: 'BEV',
    area: 'STORE',
    createdBy: 'Senior Auditor',
    notes: 'Audit of Beverage area'
  });
  console.log('Cycle Count Create status:', createCountRes.status, 'Session No:', createCountRes.body?.data?.sessionNo, 'Total lines:', createCountRes.body?.data?.totalLines);

  const sessionId = createCountRes.body?.data?.id;
  if (sessionId) {
    // Start counting
    const startRes = await request({
      host: 'localhost',
      port: 8083,
      path: `/api/cycle-counts/${sessionId}/start`,
      method: 'POST',
      headers: authHeaders
    });
    console.log('Cycle Count Start status:', startRes.status, 'Status:', startRes.body?.data?.status);

    // Save counts
    const lineId = createCountRes.body?.data?.lines?.[0]?.id;
    if (lineId) {
      const recordRes = await request({
        host: 'localhost',
        port: 8083,
        path: `/api/cycle-counts/${sessionId}/record`,
        method: 'POST',
        headers: authHeaders
      }, {
        counts: { [lineId]: 10 }
      });
      console.log('Record counts status:', recordRes.status, 'Lines recorded:', recordRes.body?.data?.lines?.length);
    }
  }

  // 8. POS Sale Integration & Idempotency Test
  console.log('\n8. Testing POST /api/stock/sale...');
  // Find a product that actually has stock on store shelves
  const exp365 = await request({
    host: 'localhost',
    port: 8083,
    path: '/api/stock/expiry-report?days=365',
    method: 'GET',
    headers: authHeaders
  });
  const shelfItem = (exp365.body?.data || []).find(i => i.area === 'STORE' && i.qty > 0);
  const saleProdId = shelfItem ? shelfItem.productId : sampleProd.id;
  console.log('Using product for sale test:', saleProdId, shelfItem ? `(On shelf at ${shelfItem.locationCode}, qty: ${shelfItem.qty})` : '(Sample product)');

  const testRefDoc = 'POS-REF-' + Date.now();
  const salePayload = {
    refDoc: testRefDoc,
    orderSource: 'POS',
    channel: 'WALK_IN',
    items: [
      { productId: saleProdId, qty: 1 }
    ]
  };

  console.log('Executing First Sale POST with refDoc:', testRefDoc);
  const saleRes1 = await request({
    host: 'localhost',
    port: 8083,
    path: '/api/stock/sale',
    method: 'POST',
    headers: authHeaders
  }, salePayload);
  console.log('Sale 1 status:', saleRes1.status, 'Idempotent replay:', saleRes1.body?.data?.idempotentReplay, 'Pick list length:', saleRes1.body?.data?.pickList?.length);
  if (saleRes1.body?.data?.pickList?.length) {
    const pick = saleRes1.body.data.pickList[0];
    console.log('Pick item walking sequence:', pick.walkingSequence, 'Location:', pick.canonicalCode || pick.locationCode);
  }

  console.log('Executing Second Sale POST (Idempotency test with same refDoc)...');
  const saleRes2 = await request({
    host: 'localhost',
    port: 8083,
    path: '/api/stock/sale',
    method: 'POST',
    headers: authHeaders
  }, salePayload);
  console.log('Sale 2 status:', saleRes2.status, 'Idempotent replay:', saleRes2.body?.data?.idempotentReplay, '(Must be true!)');

  console.log('\n--- Phase 4 API Verification Completed! ---');
}

run().catch(console.error);
