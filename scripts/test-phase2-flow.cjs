async function testFullPhase2Flow() {
  try {
    console.log('--- 1. Fetching sample product & locations ---');
    const pRes = await fetch('http://localhost:8083/api/products?page=0&size=5').then(r => r.json());
    const p0 = (Array.isArray(pRes.data) ? pRes.data : pRes.data?.content || [])[0];
    
    const storeLocs = (await fetch('http://localhost:8083/api/locations?area=STORE').then(r => r.json())).data || [];
    const l0 = storeLocs[0];

    const srLocs = (await fetch('http://localhost:8083/api/locations?area=STOCK_ROOM').then(r => r.json())).data || [];
    const sr0 = srLocs[0];

    console.log('Product:', p0.sku, p0.nameEn);
    console.log('Shelf Location:', l0.code);
    console.log('Stock Room Rack:', sr0.code);

    // Stock up: 30 units in stock room (batch BATCH-2026-A, expiry 2026-11-20), 2 units on shelf
    console.log('\n--- 1.1 Receive stock into Stock Room Rack & Store Shelf ---');
    await fetch('http://localhost:8083/api/stock/receive', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        productId: p0.id,
        locationId: sr0.id,
        qty: 35,
        batchNo: 'BATCH-2026-A',
        expiryDate: '2026-11-20',
        refDoc: 'PO-2026-SR-01',
        reason: 'Initial stock room reserve'
      })
    }).then(r => r.json());

    await fetch('http://localhost:8083/api/stock/receive', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        productId: p0.id,
        locationId: l0.id,
        qty: 2,
        refDoc: 'INIT-DISPLAY',
        reason: 'Initial display'
      })
    }).then(r => r.json());
    console.log('Stock received: 35 pcs in Stock Room, 2 pcs on Shelf');

    console.log('\n--- 2. Planogram Assignment check / create ---');
    let assignRes = await fetch('http://localhost:8083/api/planogram/assignments?productId=' + p0.id).then(r => r.json());
    if (!assignRes.data || assignRes.data.length === 0) {
      assignRes = await fetch('http://localhost:8083/api/planogram/assignments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          productId: p0.id,
          locationId: l0.id,
          facings: 2,
          minQty: 8,
          maxQty: 25,
          isPrimary: true
        })
      }).then(r => r.json());
    }
    console.log('Active assignment verified');

    console.log('\n--- 3. Test Overlap Rejection for Same Product & Location ---');
    const overlapRes = await fetch('http://localhost:8083/api/planogram/assignments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        productId: p0.id,
        locationId: l0.id,
        facings: 1,
        minQty: 5,
        maxQty: 20
      })
    }).then(r => r.json());
    console.log('Overlap blocked as expected?', overlapRes.success === false);
    console.log('Error message:', overlapRes.message);

    console.log('\n--- 4. Verify Refill Suggestions (FEFO) ---');
    const sugRes = await fetch('http://localhost:8083/api/replenish/suggestions').then(r => r.json());
    console.log('Suggestions Count:', sugRes.data?.length);
    if (sugRes.data?.length > 0) {
      const s0 = sugRes.data[0];
      console.log('Suggestion 0 Details:', {
        productSku: s0.productSku,
        shelfLocationCode: s0.shelfLocationCode,
        currentShelfQty: s0.currentShelfQty,
        minQty: s0.minQty,
        maxQty: s0.maxQty,
        suggestedQty: s0.suggestedQty,
        sourceLocationCode: s0.sourceLocationCode,
        batchNo: s0.batchNo,
        expiryDate: s0.expiryDate
      });

      console.log('\n--- 5. Create Replenishment Task from Suggestion ---');
      const taskRes = await fetch('http://localhost:8083/api/replenish/tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          productId: s0.productId,
          shelfLocationId: s0.shelfLocationId,
          sourceLocationId: s0.sourceLocationId,
          suggestedQty: s0.suggestedQty,
          requestedQty: s0.suggestedQty,
          batchNo: s0.batchNo,
          expiryDate: s0.expiryDate,
          assignedTo: 'Sokheng Staff'
        })
      }).then(r => r.json());
      const taskId = taskRes.data?.id;
      console.log('Task Created:', taskId, 'Status:', taskRes.data?.status);

      console.log('\n--- 6. Test Early Completion Rejection (before scans) ---');
      const earlyCompRes = await fetch(`http://localhost:8083/api/replenish/tasks/${taskId}/complete`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ confirmedQty: 23 })
      }).then(r => r.json());
      console.log('Early complete blocked?', earlyCompRes.success === false);
      console.log('Error message:', earlyCompRes.message);

      console.log('\n--- 7. Scan Stock-Room Rack ---');
      const rackScanRes = await fetch(`http://localhost:8083/api/replenish/tasks/${taskId}/scan-source`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ scannedCode: s0.sourceLocationCode })
      }).then(r => r.json());
      console.log('Rack scan verified:', rackScanRes.data?.sourceRackScanned);

      console.log('\n--- 8. Scan Target Shelf Label ---');
      const shelfScanRes = await fetch(`http://localhost:8083/api/replenish/tasks/${taskId}/scan-shelf`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ scannedCode: s0.shelfLocationCode })
      }).then(r => r.json());
      console.log('Shelf scan verified:', shelfScanRes.data?.shelfLabelScanned);

      console.log('\n--- 9. Complete Replenishment Task with Dual Scans Confirmed ---');
      const compRes = await fetch(`http://localhost:8083/api/replenish/tasks/${taskId}/complete`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ confirmedQty: 23, operator: 'Sokheng Staff' })
      }).then(r => r.json());
      console.log('Task Completed:', compRes.data?.status);
      console.log('Movement ID in Stock Ledger:', compRes.data?.movementId);
      console.log('Refill Log ID:', compRes.data?.refillLogId);
      console.log('Confirmed Restock Quantity:', compRes.data?.confirmedQty);

      console.log('\n--- 10. Verify Live Grid & Reports ---');
      const gridRes = await fetch('http://localhost:8083/api/planogram/grid').then(r => r.json());
      console.log('Grid bays count:', gridRes.data?.bays?.length);
      const unassignedRes = await fetch('http://localhost:8083/api/planogram/reports/unassigned-products').then(r => r.json());
      console.log('Unassigned products remaining:', unassignedRes.data?.length);
      const emptyLocsRes = await fetch('http://localhost:8083/api/planogram/reports/empty-locations').then(r => r.json());
      console.log('Empty floor locations remaining:', emptyLocsRes.data?.length);
    }
  } catch (err) {
    console.error('Error during test flow:', err);
  }
}

testFullPhase2Flow();
