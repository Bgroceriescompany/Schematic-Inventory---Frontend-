const PRIMARY_KEY = 'store-mapping-db-v2';
const LEGACY_KEY = 'store_mapping_db';
const isQuotaError = error => error?.name === 'QuotaExceededError' || error?.name === 'NS_ERROR_DOM_QUOTA_REACHED' || error?.code === 22 || error?.code === 1014;

// The legacy key is a compatibility copy, never a second required commit.
// Keep the authoritative snapshot even if there is no room to duplicate it.
export function saveMappingCache(db) {
  const serialized = JSON.stringify(db);
  try {
    localStorage.setItem(PRIMARY_KEY, serialized);
  } catch (error) {
    const primary = localStorage.getItem(PRIMARY_KEY);
    if (!isQuotaError(error) || !primary || localStorage.getItem(LEGACY_KEY) !== primary) throw error;
    localStorage.removeItem(LEGACY_KEY);
    localStorage.setItem(PRIMARY_KEY, serialized);
  }
  try {
    localStorage.setItem(LEGACY_KEY, serialized);
  } catch (error) {
    // PRIMARY_KEY has already been saved. An out-of-date optional copy must
    // not turn a successful server operation into a failed deletion.
    if (!isQuotaError(error)) throw error;
    localStorage.removeItem(LEGACY_KEY);
  }
}
