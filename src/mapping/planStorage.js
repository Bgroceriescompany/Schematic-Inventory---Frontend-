// Storage for floor plan image and visual scoping data using IndexedDB
// Ensures high-resolution Illustrator exports/images (up to 50MB+) don't exceed localStorage quota.

const DB_NAME = 'StoreMappingFloorPlanDB';
const DB_VERSION = 1;
const STORE_PLAN = 'floor_plan';
const STORE_SCOPES = 'scopes';

function openDB() {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !window.indexedDB) {
      reject(new Error('IndexedDB not supported'));
      return;
    }
    const req = window.indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_PLAN)) {
        db.createObjectStore(STORE_PLAN);
      }
      if (!db.objectStoreNames.contains(STORE_SCOPES)) {
        db.createObjectStore(STORE_SCOPES);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveFloorPlan(data) {
  try {
    const db = await openDB();
    const tx = db.transaction(STORE_PLAN, 'readwrite');
    const store = tx.objectStore(STORE_PLAN);
    if (data) {
      store.put(data, 'current');
    } else {
      store.delete('current');
    }
    return new Promise((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch (err) {
    console.warn('Failed to save floor plan to IndexedDB, fallback to memory', err);
  }
}

export async function loadFloorPlan() {
  try {
    const db = await openDB();
    const tx = db.transaction(STORE_PLAN, 'readonly');
    const store = tx.objectStore(STORE_PLAN);
    const req = store.get('current');
    return new Promise((resolve) => {
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

export async function saveScopes(pins, areas) {
  try {
    const db = await openDB();
    const tx = db.transaction(STORE_SCOPES, 'readwrite');
    const store = tx.objectStore(STORE_SCOPES);
    store.put({ pins, areas }, 'current');
    return new Promise((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Fallback to localStorage for small scope metadata
    try {
      localStorage.setItem('store_mapping_scopes_fallback', JSON.stringify({ pins, areas }));
    } catch {
      /* ignore */
    }
  }
}

export async function loadScopes() {
  try {
    const db = await openDB();
    const tx = db.transaction(STORE_SCOPES, 'readonly');
    const store = tx.objectStore(STORE_SCOPES);
    const req = store.get('current');
    return new Promise((resolve) => {
      req.onsuccess = () => {
        if (req.result && (Array.isArray(req.result.pins) || Array.isArray(req.result.areas))) {
          resolve({
            pins: req.result.pins || [],
            areas: req.result.areas || [],
          });
        } else {
          resolve(getFallbackScopes());
        }
      };
      req.onerror = () => resolve(getFallbackScopes());
    });
  } catch {
    return getFallbackScopes();
  }
}

function getFallbackScopes() {
  try {
    const raw = localStorage.getItem('store_mapping_scopes_fallback');
    if (raw) {
      const p = JSON.parse(raw);
      return { pins: p.pins || [], areas: p.areas || [] };
    }
  } catch {
    /* ignore */
  }
  return { pins: [], areas: [] };
}
