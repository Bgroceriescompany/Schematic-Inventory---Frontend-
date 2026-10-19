const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { transformSync } = require('esbuild');

function loadBackupModule(mockStorage = {}) {
  const store = { ...mockStorage };
  const storageMock = {
    getItem: (k) => (k in store ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: (k) => { delete store[k]; },
    key: (i) => Object.keys(store)[i] || null,
    get length() { return Object.keys(store).length; },
  };

  const snapshots = new Map();
  const indexedDB = { open() {
    const request = {};
    queueMicrotask(() => {
      request.result = { close() {}, transaction() {
        const tx = { objectStore: () => ({
          put(value, key) { snapshots.set(key, JSON.parse(JSON.stringify(value))); return { result: key }; },
          get(key) { return { result: snapshots.get(key) }; }
        }) };
        queueMicrotask(() => tx.oncomplete?.());
        return tx;
      } };
      request.onsuccess();
    });
    return request;
  } };
  const module = { exports: {} };
  const source = readFileSync(path.join(__dirname, '../src/utils/databaseBackup.js'), 'utf8');
  vm.runInNewContext(transformSync(source, { format: 'cjs' }).code, {
    module,
    exports: module.exports,
    localStorage: storageMock, indexedDB,
    Blob: class MockBlob {
      constructor(parts) {
        this.size = parts.reduce((acc, p) => acc + (typeof p === 'string' ? Buffer.byteLength(p) : 0), 0);
      }
    },
    console,
    Date,
    Buffer,
  });

  return { api: module.exports, store };
}

test('collectFullDatabaseBackup exports all collections, metadata, and calculates correct counts', () => {
  const mockStorage = {
    'store-mapping-db-v2': JSON.stringify({
      zones: [{ id: 'z1', nameEn: 'Grocery' }],
      tables: [{ id: 't1', nameEn: 'Aisle 1' }],
      floors: [{ id: 'f1', nameEn: 'Bay 1' }],
      blocks: [{ id: 'b1', code: 'BG01-GRC-A1-L-B1' }],
      products: [{ id: 'p1', sku: 'SKU001', nameEn: 'Milk 1L' }],
      mappings: [{ id: 'm1', blockId: 'b1', productId: 'p1' }],
      locationCodes: ['BG01-GRC-A1-L-B1'],
    }),
    'bgs-stock-location-codes': JSON.stringify([
      { id: 'sl-1', code: 'R1-G1-S1', area: 'STOCK_ROOM', linkedLocations: ['BG01-GRC-A1-L-B1'] },
    ]),
    'bgs_add_product_refill_history': JSON.stringify([
      { id: 'ref-1', type: 'refill', productSku: 'SKU001', quantity: 24, proofImage: 'data:image/png;base64,abc' },
      { id: 'ref-2', type: 'deduct', productSku: 'SKU001', quantity: 5, proofImage: 'data:image/png;base64,def' },
    ]),
    'store_mapping_local_users': JSON.stringify([
      { username: 'admin', fullName: 'Administrator', role: 'STORE_MANAGER' },
      { username: 'staff1', fullName: 'Shelf Staff', role: 'SHELF_STAFF' },
    ]),
    'store_mapping_custom_roles': JSON.stringify([
      { id: 'STORE_MANAGER', name: 'Store Manager', isAdmin: true },
    ]),
    'company_settings': JSON.stringify({
      storeName: "B'Groceries Central",
      currency: 'USD',
    }),
  };

  const { api } = loadBackupModule(mockStorage);
  const user = { username: 'superadmin', fullName: 'Super Admin', role: 'STORE_MANAGER' };
  const backup = api.collectFullDatabaseBackup(null, user);

  assert.equal(backup.backupMetadata.systemVersion, '2.0.0');
  assert.equal(backup.backupMetadata.exportedBy.username, 'superadmin');
  assert.equal(backup.backupMetadata.counts.totalZones, 1);
  assert.equal(backup.backupMetadata.counts.totalTables, 1);
  assert.equal(backup.backupMetadata.counts.totalFloors, 1);
  assert.equal(backup.backupMetadata.counts.totalBlocks, 1);
  assert.equal(backup.backupMetadata.counts.totalMappings, 1);
  assert.equal(backup.backupMetadata.counts.mainStoreLocations, 1);
  assert.equal(backup.backupMetadata.counts.stockRoomLocations, 1);
  assert.equal(backup.backupMetadata.counts.totalProducts, 1);
  assert.equal(backup.backupMetadata.counts.refillAndDeductRecords, 2);
  assert.equal(backup.backupMetadata.counts.userAccounts, 2);
  assert.equal(backup.backupMetadata.counts.customRoles, 1);

  // Database contents
  assert.equal(backup.database.planogram.zones[0].nameEn, 'Grocery');
  assert.equal(backup.database.stockRoomLocations[0].code, 'R1-G1-S1');
  assert.equal(backup.database.products.catalog[0].sku, 'SKU001');
  assert.equal(backup.database.inventoryOperations.refillAndDeductHistory[0].quantity, 24);
  assert.equal(backup.database.inventoryOperations.refillAndDeductHistory[0].proofImage, 'data:image/png;base64,abc');
  assert.equal(backup.database.configuration.companySettings.storeName, "B'Groceries Central");
});

test('auto backup config saves and restores frequency and enabled flag', () => {
  const { api } = loadBackupModule({});
  const c1 = api.getAutoBackupConfig();
  assert.equal(c1.enabled, true);
  assert.equal(c1.frequency, 'daily');

  api.saveAutoBackupConfig({ enabled: false, frequency: 'hourly' });
  const c2 = api.getAutoBackupConfig();
  assert.equal(c2.enabled, false);
  assert.equal(c2.frequency, 'hourly');

  api.saveAutoBackupConfig({ enabled: true, frequency: 'every_session' });
  const c3 = api.getAutoBackupConfig();
  assert.equal(c3.enabled, true);
  assert.equal(c3.frequency, 'every_session');
});

test('createAutoBackupSnapshot generates snapshot and getLatestAutoBackupSnapshot reads it', async () => {
  const { api, store } = loadBackupModule({
    'store-mapping-db-v2': JSON.stringify({
      zones: [{ id: 'z1' }],
      tables: [],
      floors: [],
      blocks: [],
      products: [{ id: 'p1', name: 'Apple' }],
      mappings: [],
      locationCodes: [],
    }),
  });

  const res = await api.createAutoBackupSnapshot(null, { username: 'tester' });
  assert.equal(res.success, true);
  assert(res.timestamp);
  assert.equal(store['bgs_auto_backup_latest'], undefined);
  assert(store['bgs_last_auto_backup_timestamp']);

  store['store-mapping-db-v2'] = JSON.stringify({ products: [] });
  const latest = await api.getLatestAutoBackupSnapshot();
  assert(latest);
  assert.equal(latest.counts.totalProducts, 1);
  assert.equal(latest.counts.totalZones, 1);
  assert(latest.sizeFormatted);
});

test('checkAndRunAutoBackup triggers only when due', async () => {
  const { api, store } = loadBackupModule({
    bgs_auto_backup_enabled: 'true',
    bgs_auto_backup_frequency: 'daily',
    bgs_last_auto_backup_timestamp: new Date(Date.now() - 25 * 3600 * 1000).toISOString(), // 25 hours ago
  });

  const snap = await api.checkAndRunAutoBackup(null, { username: 'auto' });
  assert(snap);
  assert.equal(snap.success, true);

  // Immediate subsequent run should NOT be due
  const snap2 = await api.checkAndRunAutoBackup(null, { username: 'auto' });
  assert.equal(snap2, null);
});
