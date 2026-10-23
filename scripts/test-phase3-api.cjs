const http = require('http');

function request(options, data) {
  return new Promise((resolve, reject) => {
    const req = http.request(options, (res) => {
      let body = '';
      res.on('data', chunk => body += chunk);
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, body: JSON.parse(body) });
        } catch (e) {
          resolve({ status: res.statusCode, raw: body });
        }
      });
    });
    req.on('error', reject);
    if (data) {
      req.write(typeof data === 'string' ? data : JSON.stringify(data));
    }
    req.end();
  });
}

async function run() {
  console.log('--- 1. Testing GET /api/locations/canonical-config ---');
  const cfgRes = await request({
    host: 'localhost',
    port: 8083,
    path: '/api/locations/canonical-config',
    method: 'GET'
  });
  console.log('Config status:', cfgRes.status, cfgRes.body);

  console.log('\n--- 2. Testing GET /api/fixtures ---');
  const fixRes = await request({
    host: 'localhost',
    port: 8083,
    path: '/api/fixtures',
    method: 'GET'
  });
  console.log('Fixtures count:', fixRes.body?.data?.length);
  const sample = fixRes.body?.data?.slice(0, 3);
  console.log('Sample fixtures:', sample);

  console.log('\n--- 3. Testing GET /api/locations/resolve?code=R1-G1-S1 ---');
  const resAlias = await request({
    host: 'localhost',
    port: 8083,
    path: '/api/locations/resolve?code=R1-G1-S1',
    method: 'GET'
  });
  console.log('Resolve status:', resAlias.status);
  console.log('Resolved scheme:', resAlias.body?.data?.matchedScheme);
  console.log('Resolved canonical code:', resAlias.body?.data?.canonicalCode);
  console.log('Resolved staff guide:', resAlias.body?.data?.staffGuideName);
  console.log('Resolved aliases count:', resAlias.body?.data?.aliases?.length);

  console.log('\n--- 4. Testing POST /api/locations/import/dry-run (Duplicate rejection & formula errors) ---');
  const dryRunPayload = [
    { zone: 'GRC', fixture: 'G01', face: 'A', bay: '1', level: 'A' }, // Already exists in DB! Should be rejected
    { zone: 'DND', fixture: '#REF!', face: 'A', bay: '1', level: 'A' }, // Formula error
    { zone: 'XYZ', fixture: 'G01', face: 'A', bay: '1', level: 'A' }, // Unknown zone
    { zone: 'BEV', fixture: 'NEW01', face: 'A', bay: '1', level: 'A' } // Valid new location
  ];
  const dryRunRes = await request({
    host: 'localhost',
    port: 8083,
    path: '/api/locations/import/dry-run',
    method: 'POST',
    headers: { 'Content-Type': 'application/json' }
  }, dryRunPayload);
  console.log('DryRun status:', dryRunRes.status);
  console.log('DryRun canConfirm:', dryRunRes.body?.data?.canConfirm);
  console.log('DryRun duplicates:', dryRunRes.body?.data?.duplicateCount);
  console.log('DryRun error rows:', dryRunRes.body?.data?.errorRowsCount);
  console.log('DryRun valid rows:', dryRunRes.body?.data?.validRowsCount);
  console.log('DryRun summary:', dryRunRes.body?.data?.summary);

  console.log('\n--- 5. Testing POST /api/fixtures/{id}/generate-locations ---');
  const cheeseFixture = fixRes.body?.data?.find(f => f.fixtureCode === 'CHEESE-01');
  if (cheeseFixture) {
    const genRes = await request({
      host: 'localhost',
      port: 8083,
      path: `/api/fixtures/${cheeseFixture.id}/generate-locations`,
      method: 'POST',
      headers: { 'Content-Type': 'application/json' }
    }, {
      zoneCode: 'DND',
      bayCount: 2,
      startBay: 1,
      faces: ['A'],
      levels: ['A', 'B', 'C', 'D'],
      positionsPerShelf: 1
    });
    console.log('Generator status:', genRes.status);
    console.log('Generated locations count:', genRes.body?.data?.generatedCount);
    console.log('Sample generated location code:', genRes.body?.data?.locations?.[0]?.canonicalCode);
    console.log('Sample staff guide:', genRes.body?.data?.locations?.[0]?.staffGuideName);
  }

  console.log('\nAPI Test Suite Complete.');
}

run().catch(console.error);
