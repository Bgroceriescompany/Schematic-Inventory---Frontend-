import test from 'node:test';
import assert from 'node:assert/strict';
import { matchesReportDate, reportTimestamp } from '../src/utils/reportDateRange.js';
import { mergeAuditRecords } from '../src/utils/auditReportData.js';
const now = new Date('2026-11-03T03:00:00Z');
const matches = (value, period, start, end) => matchesReportDate(value, period, start, end, now);

test('report today/yesterday use Bangkok midnight for UTC and store-local timestamps', () => {
  assert.equal(matches('2026-11-02T17:00:00Z', 'TODAY'), true);
  assert.equal(matches('2026-11-02T16:59:59Z', 'YESTERDAY'), true);
  assert.equal(matches('2026-11-02T17:00:00Z', 'YESTERDAY'), false);
  assert.equal(matches('2026-11-02T23:59:59', 'YESTERDAY'), true);
  assert.equal(matches('2026-11-02', 'YESTERDAY'), true);
});

test('last 7 days includes all of the first calendar day and crosses month boundaries', () => {
  assert.equal(matches('2026-10-28T00:00:00', '7DAYS'), true);
  assert.equal(matches('2026-10-27T17:00:00Z', '7DAYS'), true);
  assert.equal(matches('2026-10-27T23:59:59', '7DAYS'), false);
  assert.equal(matches('2026-10-29T12:00:00', '7DAYS'), true);
  assert.equal(matches('2026-10-30T12:00:00', '7DAYS'), true);
  assert.equal(matches('2026-11-04T00:00:00', '7DAYS'), false);
});

test('last 30 days is a rolling calendar range rather than this month', () => {
  assert.equal(matches('2026-10-05T00:00:00', 'MONTH'), true);
  assert.equal(matches('2026-10-04T23:59:59', 'MONTH'), false);
  assert.equal(matches('2026-10-17T12:00:00', 'MONTH'), true);
  assert.equal(matches('2026-10-19T12:00:00', 'MONTH'), true);
  assert.equal(matches('2026-11-04T00:00:00', 'MONTH'), false);
});

test('custom ranges include the full end day and invalid dates never become today', () => {
  assert.equal(matches('2026-10-30T16:59:59Z', 'CUSTOM', '2026-10-29', '2026-10-30'), true);
  assert.equal(matches('2026-10-30T17:00:00Z', 'CUSTOM', '2026-10-29', '2026-10-30'), false);
  assert.equal(matches('', 'TODAY'), false);
  assert.equal(matches('invalid', '7DAYS'), false);
  assert.equal(reportTimestamp({ createdAt: '2026-10-17T10:00:00' }), '2026-10-17T10:00:00');
  assert.equal(reportTimestamp({}), '');
});

test('merging report sources preserves batches and photo proof without counting browser copies', () => {
  const rows = mergeAuditRecords([
    { id: 'local', reference: 'TRF-1', productSku: 'P1', photo: '/proof.png', operator: 'Sok', sourceChannel: 'Shelf Transfer' },
    { id: 'm1', reference: 'TRF-1', productSku: 'P1', quantity: 2, sourceChannel: 'Stock Ledger' },
    { id: 'm2', reference: 'TRF-1', productSku: 'P1', quantity: 3, sourceChannel: 'Stock Ledger' },
    { id: 'audit-1', quantity: 0, sourceChannel: 'Internal Movement' },
    { id: 'audit-1', quantity: 0, sourceChannel: 'Internal Movement' },
  ]);
  assert.equal(rows.length, 3);
  assert.equal(rows[0].photo, '/proof.png');
  assert.equal(rows[1].photo, '/proof.png');
  assert.equal(rows.reduce((sum, row) => sum + row.quantity, 0), 5);
});
