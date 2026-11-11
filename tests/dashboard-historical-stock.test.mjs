import test from 'node:test';
import assert from 'node:assert/strict';
import { dashboardHistoricalStock } from '../src/utils/dashboardHistoricalStock.js';
import { dashboardDateRange } from '../src/utils/dashboardDateRange.js';
const now = new Date('2026-11-05T06:00:00Z');
const yesterday = dashboardDateRange('yesterday', now);

test('yesterday stock reverses later transfers, receipts and deductions without changing current records', () => {
  const stock = [{ productId: 'p', locationId: 'shelf', qty: 8 }, { productId: 'p', locationId: 'room', qty: 12 }];
  const movements = [
    { productId: 'p', fromLocationId: 'room', toLocationId: 'shelf', qty: 5, createdAt: '2026-11-05T08:00:00' },
    { productId: 'p', toLocationId: 'room', qty: 10, createdAt: '2026-11-05T09:00:00' },
    { productId: 'p', fromLocationId: 'shelf', qty: 2, createdAt: '2026-11-05T10:00:00' },
    { productId: 'p', toLocationId: 'shelf', qty: 5, createdAt: '2026-11-04T10:00:00' },
  ];
  const result = dashboardHistoricalStock(stock, movements, yesterday, now);
  assert.equal(result.error, '');
  assert.equal(result.rows.find(row => row.locationId === 'shelf').qty, 5);
  assert.equal(result.rows.find(row => row.locationId === 'room').qty, 7);
  assert.equal(stock[0].qty, 8);
  for (const period of ['today', 'week', 'month']) assert.equal(dashboardHistoricalStock(stock, movements, dashboardDateRange(period, now), now).rows, stock);
});

test('historical locations emptied by automatic Receiving Stage transfers are restored', () => {
  const current = [{ productId: 'p', locationId: 'stage', qty: 12 }];
  const movements = [{ productId: 'p', productName: 'Coffee', fromLocationId: 'deleted', fromLocationCode: 'R1-G4-S2',
    fromLocationArea: 'STOCK_ROOM', toLocationId: 'stage', qty: 12, createdAt: '2026-11-05T08:00:00' }];
  const result = dashboardHistoricalStock(current, movements, yesterday, now);
  assert.equal(result.rows.length, 1);
  assert.equal(result.rows[0].locationCode, 'R1-G4-S2');
  assert.equal(result.rows[0].qty, 12);
});

test('incomplete historical data produces an explicit error instead of a misleading total', () => {
  const result = dashboardHistoricalStock([], [{ productId: 'p', toLocationId: 'a', qty: 5, createdAt: '2026-11-05T00:00:00' }], yesterday, now);
  assert.equal(result.rows.length, 0);
  assert.match(result.error, /do not reconcile/);
});
