export function readThemePreference(storage) {
  try {
    for (const key of ['app-theme', 'store_mapping_theme']) {
      const value = storage.getItem(key);
      if (value === 'dark' || value === 'light') return value;
    }
  } catch {}
  return null;
}

export function saveThemePreference(storage, theme) {
  try {
    for (const key of ['app-theme', 'store_mapping_theme']) {
      if (theme === 'light' || theme === 'dark') storage.setItem(key, theme);
      else storage.removeItem(key);
    }
  } catch { /* The chosen theme still works when browser storage is unavailable. */ }
}
