// ===== STOCK LOCAL PERSISTENCE HELPERS =====
const STOCK_PREFIX = 'bgs-stock-';

export const loadStockCollection = (key) => {
  try {
    const raw = localStorage.getItem(STOCK_PREFIX + key);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {}
  return [];
};

export const saveStockCollection = (key, items) => {
  try {
    localStorage.setItem(STOCK_PREFIX + key, JSON.stringify(items));
  } catch {}
};
