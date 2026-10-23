/**
 * Database Backup & Automated Snapshot Utilities for B'Groceries
 * Provides comprehensive export of all system data and automated backup management.
 */

const STORAGE_KEYS = {
  AUTO_BACKUP_ENABLED: 'bgs_auto_backup_enabled',
  AUTO_BACKUP_FREQUENCY: 'bgs_auto_backup_frequency',
  AUTO_BACKUP_LATEST: 'bgs_auto_backup_latest',
  LAST_AUTO_BACKUP_TIMESTAMP: 'bgs_last_auto_backup_timestamp',
};

/**
 * Safely parse JSON from localStorage with a fallback value.
 */
function safeParseStorage(key, fallback = null) {
  try {
    if (typeof localStorage === 'undefined') return fallback;
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw);
  } catch (err) {
    console.warn(`[Backup] Failed to parse localStorage key "${key}":`, err);
    return fallback;
  }
}

/**
 * Collect all data from the database, local storage, and active state
 * into a single unified JSON backup package.
 *
 * @param {Object} currentDb - Active store state from useStore() or fallback
 * @param {Object} currentUser - Currently logged in user with role details
 * @returns {Object} Full database backup payload
 */
export function collectFullDatabaseBackup(currentDb = null, currentUser = null) {
  // 1. Planogram & Floor Plan Database
  const planogramDb =
    currentDb && Array.isArray(currentDb.zones)
      ? currentDb
      : safeParseStorage('store-mapping-db-v2', safeParseStorage('store_mapping_db', {}));

  // 2. Stock Room Location Codes & Linked Main Store mappings
  const stockLocationCodes = safeParseStorage('bgs-stock-location-codes', []);

  // 3. Products & Metadata Overrides
  const products =
    (planogramDb && Array.isArray(planogramDb.products) && planogramDb.products.length > 0
      ? planogramDb.products
      : safeParseStorage('store_mapping_products', safeParseStorage('bgs_products', []))) || [];
  const stockProducts = safeParseStorage('bgs-stock-products', []);
  const productMetaOverrides = safeParseStorage('bgs_product_meta_overrides', {});

  // 4. Refill & Deduct Inventory Operation History (with photo proof URLs/data)
  const refillAndDeductHistory = safeParseStorage('bgs_add_product_refill_history', []);
  const legacyRefillHistory = safeParseStorage('refill_history', []);
  const auditLogs = safeParseStorage('audit_logs', safeParseStorage('store_mapping_audit_posts_v3', []));

  // 5. Serial Number Tracking Records
  const serialRecords = safeParseStorage('bgs_serial_records', []);

  // 6. Security, Local Users Directory & Custom Roles Matrix
  const localUsers = safeParseStorage('store_mapping_local_users', []);
  const customRoles = safeParseStorage('store_mapping_custom_roles', []);

  // 7. Store, Company & Layout Configuration
  const companySettings = safeParseStorage('company_settings', {});
  const outletsCache = safeParseStorage('bg_outlets_cache', []);
  const floorScopes = safeParseStorage('store_mapping_scopes_fallback', null);
  const selectedOutlet = typeof localStorage !== 'undefined' ? localStorage.getItem('selectedOutlet') : null;
  const navLayout = typeof localStorage !== 'undefined' ? localStorage.getItem('bgs_nav_layout') || localStorage.getItem('store_mapping_nav_layout') : null;

  // 8. Collect all other dynamic application keys
  const extraCollections = {};
  if (typeof localStorage !== 'undefined') {
    const knownKeys = new Set([
      'store-mapping-db-v2',
      'store_mapping_db',
      'bgs-stock-location-codes',
      'bgs_add_product_refill_history',
      'refill_history',
      'audit_logs',
      'store_mapping_audit_posts_v3',
      'store_mapping_local_users',
      'store_mapping_custom_roles',
      'company_settings',
      'bg_outlets_cache',
      'bgs_serial_records',
      'store_mapping_scopes_fallback',
      'bgs_product_meta_overrides',
      'bgs-stock-products',
      'store_mapping_products',
      'bgs_products',
      'token',
      'store_mapping_token',
      'user',
      'store_mapping_user',
      STORAGE_KEYS.AUTO_BACKUP_LATEST,
    ]);

    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k || knownKeys.has(k)) continue;
      if (
        k.startsWith('bgs_') ||
        k.startsWith('bgs-') ||
        k.startsWith('store_mapping_') ||
        k.startsWith('store-mapping-') ||
        k.startsWith('bg_')
      ) {
        try {
          extraCollections[k] = JSON.parse(localStorage.getItem(k));
        } catch {
          extraCollections[k] = localStorage.getItem(k);
        }
      }
    }
  }

  const now = new Date();
  const timestamp = now.toISOString();

  // Compute record counts
  const zonesCount = Array.isArray(planogramDb?.zones) ? planogramDb.zones.length : 0;
  const tablesCount = Array.isArray(planogramDb?.tables) ? planogramDb.tables.length : 0;
  const floorsCount = Array.isArray(planogramDb?.floors) ? planogramDb.floors.length : 0;
  const blocksCount = Array.isArray(planogramDb?.blocks) ? planogramDb.blocks.length : 0;
  const mappingsCount = Array.isArray(planogramDb?.mappings) ? planogramDb.mappings.length : 0;
  const mainLocationCodesCount = Array.isArray(planogramDb?.locationCodes) ? planogramDb.locationCodes.length : 0;
  const stockLocationCodesCount = Array.isArray(stockLocationCodes) ? stockLocationCodes.length : 0;
  const productsCount = Array.isArray(products) ? products.length : 0;
  const refillRecordsCount = Array.isArray(refillAndDeductHistory) ? refillAndDeductHistory.length : 0;
  const usersCount = Array.isArray(localUsers) ? localUsers.length : 0;
  const rolesCount = Array.isArray(customRoles) ? customRoles.length : 0;
  const auditLogsCount = Array.isArray(auditLogs) ? auditLogs.length : 0;

  return {
    backupMetadata: {
      system: "B'Groceries Store Location Mapping & Refill System",
      systemVersion: '2.0.0',
      backupType: 'FULL_DATABASE_BACKUP',
      schemaVersion: '2.0',
      exportedAt: timestamp,
      exportedAtFormatted: now.toLocaleString(),
      exportedBy: {
        username: currentUser?.username || 'admin',
        fullName: currentUser?.fullName || 'System Administrator',
        role: currentUser?.role || 'STORE_MANAGER',
      },
      counts: {
        totalZones: zonesCount,
        totalTables: tablesCount,
        totalFloors: floorsCount,
        totalBlocks: blocksCount,
        totalMappings: mappingsCount,
        mainStoreLocations: mainLocationCodesCount,
        stockRoomLocations: stockLocationCodesCount,
        totalProducts: productsCount,
        refillAndDeductRecords: refillRecordsCount,
        auditLogEntries: auditLogsCount,
        userAccounts: usersCount,
        customRoles: rolesCount,
      },
    },
    database: {
      // Store Floor Plan & Planograms
      planogram: {
        zones: planogramDb?.zones || [],
        tables: planogramDb?.tables || [],
        floors: planogramDb?.floors || [],
        blocks: planogramDb?.blocks || [],
        mappings: planogramDb?.mappings || [],
        locationCodes: planogramDb?.locationCodes || [],
      },
      // Stock Room Locations & Links
      stockRoomLocations: stockLocationCodes,
      // Product Catalog & Metadata
      products: {
        catalog: products,
        stockProducts,
        metadataOverrides: productMetaOverrides,
      },
      // Refill & Deduct Transactions, Audit Logs, and Proof Photos
      inventoryOperations: {
        refillAndDeductHistory,
        legacyRefillHistory,
        auditLogs,
        serialRecords,
      },
      // Security, Access Control & User Directory
      securityAndAccess: {
        users: localUsers,
        roles: customRoles,
      },
      // Application & Outlet Settings
      configuration: {
        companySettings,
        selectedOutlet,
        outletsCache,
        floorScopes,
        navLayout,
        extraCollections,
      },
    },
  };
}

/**
 * Triggers a browser file download of the backup object in JSON format.
 *
 * @param {Object} backupPayload - Complete database backup object
 * @param {string} filenamePrefix - Prefix for downloaded file name
 * @returns {string} Downloaded filename
 */
export function downloadBackupFile(backupPayload, filenamePrefix = 'BGroceries_Full_Database_Backup') {
  const dateStr = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const filename = `${filenamePrefix}_${dateStr}.json`;

  const jsonString = JSON.stringify(backupPayload, null, 2);
  const blob = new Blob([jsonString], { type: 'application/json;charset=utf-8;' });
  const url = URL.createObjectURL(blob);

  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);

  return filename;
}

/**
 * Get current Auto-Backup configuration from localStorage.
 */
export function getAutoBackupConfig() {
  if (typeof localStorage === 'undefined') {
    return { enabled: true, frequency: 'daily' };
  }
  const enabledRaw = localStorage.getItem(STORAGE_KEYS.AUTO_BACKUP_ENABLED);
  const enabled = enabledRaw === null ? true : enabledRaw === 'true';
  const frequency = localStorage.getItem(STORAGE_KEYS.AUTO_BACKUP_FREQUENCY) || 'daily';

  return { enabled, frequency };
}

/**
 * Save Auto-Backup configuration to localStorage.
 */
export function saveAutoBackupConfig({ enabled, frequency }) {
  if (typeof localStorage === 'undefined') return;
  if (enabled !== undefined) {
    localStorage.setItem(STORAGE_KEYS.AUTO_BACKUP_ENABLED, String(enabled));
  }
  if (frequency !== undefined) {
    localStorage.setItem(STORAGE_KEYS.AUTO_BACKUP_FREQUENCY, String(frequency));
  }
}


// Full snapshot payloads use IndexedDB, outside localStorage's small quota.
function snapshotStore(mode, operation) {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') { reject(new Error('Browser snapshot storage is unavailable. Download a backup file instead.')); return; }
    const request = indexedDB.open('bgroceries-backups', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('snapshots');
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      const tx = db.transaction('snapshots', mode);
      const action = operation(tx.objectStore('snapshots'));
      tx.oncomplete = () => { db.close(); resolve(action.result); };
      tx.onabort = tx.onerror = () => { db.close(); reject(tx.error || new Error('Snapshot could not be saved')); };
    };
  });
}
export async function getLatestAutoBackupSnapshot() {
  const data = await snapshotStore('readonly', store => store.get('latest'));
  if (!data?.database) return null; // Legacy metadata is not a restorable snapshot.
  const sizeBytes = new Blob([JSON.stringify(data)]).size;
  return { data, timestamp: data.backupMetadata.exportedAt, formattedTime: data.backupMetadata.exportedAtFormatted,
    counts: data.backupMetadata.counts, sizeBytes, sizeFormatted: (sizeBytes / 1048576).toFixed(2) + ' MB' };
}
export async function createAutoBackupSnapshot(currentDb = null, currentUser = null) {
  try {
    const data = collectFullDatabaseBackup(currentDb, currentUser);
    data.backupMetadata.backupType = 'AUTOMATED_LOCAL_SNAPSHOT';
    await snapshotStore('readwrite', store => store.put(data, 'latest'));
    localStorage.setItem(STORAGE_KEYS.LAST_AUTO_BACKUP_TIMESTAMP, data.backupMetadata.exportedAt);
    localStorage.removeItem(STORAGE_KEYS.AUTO_BACKUP_LATEST);
    return { success: true, ...(await getLatestAutoBackupSnapshot()) };
  } catch (error) { return { success: false, error: error.message }; }
}
let sessionCaptured = false;
export async function checkAndRunAutoBackup(currentDb = null, currentUser = null) {
  const { enabled, frequency } = getAutoBackupConfig();
  if (!enabled) return null;
  const last = Date.parse(localStorage.getItem(STORAGE_KEYS.LAST_AUTO_BACKUP_TIMESTAMP) || '');
  const due = frequency === 'every_session' ? !sessionCaptured : !Number.isFinite(last) || Date.now() - last >= (frequency === 'hourly' ? 3600000 : 86400000);
  if (!due) return null;
  const result = await createAutoBackupSnapshot(currentDb, currentUser);
  if (result.success) sessionCaptured = true;
  return result;
}
