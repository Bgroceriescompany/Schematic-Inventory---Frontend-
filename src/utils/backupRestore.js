const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const deniedKey = key => /token|password|session|auth|auto_backup|purged|__proto__|constructor|prototype/i.test(key);
const applicationKey = key => /^(bgs[_-]|store[_-]mapping[_-]|bg_)/.test(key) && !deniedKey(key);

export function validateBackup(payload) {
  if (!isObject(payload) || payload.backupMetadata?.schemaVersion !== '2.0' ||
      !['FULL_DATABASE_BACKUP', 'AUTOMATED_LOCAL_SNAPSHOT'].includes(payload.backupMetadata?.backupType)) {
    throw new Error('Choose a B’Groceries JSON backup with schema version 2.0.');
  }
  const d = payload.database;
  if (!isObject(d) || !isObject(d.planogram) || !isObject(d.products) || !isObject(d.inventoryOperations) || !isObject(d.configuration)) throw new Error('The backup is incomplete. No data has been changed.');
  for (const key of ['zones', 'tables', 'floors', 'blocks', 'mappings', 'locationCodes']) {
    if (!Array.isArray(d.planogram[key])) throw new Error(`Invalid planogram ${key}.`);
  }
  for (const [name, value] of Object.entries({ catalog: d.products.catalog, stockProducts: d.products.stockProducts, stockRoomLocations: d.stockRoomLocations, ...d.inventoryOperations })) {
    if (!Array.isArray(value)) throw new Error(`Invalid ${name}: expected a list.`);
  }
  if (!isObject(d.products.metadataOverrides) || !isObject(d.configuration.companySettings) || !isObject(d.configuration.extraCollections)) throw new Error('Invalid backup settings.');
  return { products: d.products.catalog.length, locations: d.planogram.locationCodes.length + d.stockRoomLocations.length,
    logs: (d.inventoryOperations.refillAndDeductHistory || []).length, exportedAt: payload.backupMetadata.exportedAt };
}

export function backupStorageEntries(payload) {
  validateBackup(payload);
  const d = payload.database;
  const entries = new Map();
  const json = (key, value) => entries.set(key, JSON.stringify(value));
  for (const [key, value] of Object.entries(d.configuration.extraCollections)) {
    if (applicationKey(key)) entries.set(key, typeof value === 'string' ? value : JSON.stringify(value));
  }
  const planogram = { ...d.planogram, products: d.products.catalog };
  for (const key of ['store-mapping-db-v2', 'store_mapping_db']) json(key, planogram);
  for (const key of ['store_mapping_products', 'bgs_products']) json(key, d.products.catalog);
  json('bgs-stock-products', d.products.stockProducts);
  json('bgs-stock-location-codes', d.stockRoomLocations);
  json('bgs_product_meta_overrides', d.products.metadataOverrides);
  json('bgs_add_product_refill_history', d.inventoryOperations.refillAndDeductHistory || []);
  json('refill_history', d.inventoryOperations.legacyRefillHistory || []);
  json('audit_logs', d.inventoryOperations.auditLogs || []);
  json('store_mapping_audit_posts_v3', d.inventoryOperations.auditLogs || []);
  json('bgs_serial_records', d.inventoryOperations.serialRecords || []);
  json('company_settings', d.configuration.companySettings);
  json('bg_outlets_cache', d.configuration.outletsCache || []);
  json('store_mapping_scopes_fallback', d.configuration.floorScopes);
  // Identity and permissions remain owned by the current installation, never by an uploaded file.
  entries.delete('store_mapping_local_users');
  entries.delete('store_mapping_custom_roles');
  return entries;
}

export function restoreBrowserBackup(payload, storage = localStorage) {
  const entries = backupStorageEntries(payload);
  const previous = new Map([...entries.keys()].map(key => [key, storage.getItem(key)]));
  try {
    for (const [key, value] of entries) storage.setItem(key, value);
  } catch (error) {
    // Remove newly written values first to free quota, then restore the original state.
    for (const key of entries.keys()) storage.removeItem(key);
    for (const [key, value] of previous) if (value !== null) storage.setItem(key, value);
    throw new Error(`Restore failed; original browser data was retained. ${error.message}`);
  }
  return validateBackup(payload);
}
