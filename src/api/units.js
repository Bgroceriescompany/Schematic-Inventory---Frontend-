import { loadStockCollection, saveStockCollection } from './cache.js';
import { request } from './client.js';

// ===== ADMIN UNITS OF MEASURE (Stocks → Unit of Measure) =====
const DEFAULT_STOCK_UNITS = [
  { id: 'u-1', code: 'UN-0001', description: 'Piece (PCS)', nameKh: 'ដុំ/គ្រាប់', factor: 1, active: true },
  { id: 'u-2', code: 'UN-0002', description: 'Kilogram (KG)', nameKh: 'គីឡូក្រាម', factor: 1000, active: true },
  { id: 'u-3', code: 'UN-0003', description: 'Pack (PK)', nameKh: 'កញ្ចប់', factor: 1, active: true },
  { id: 'u-4', code: 'UN-0004', description: 'Bottle (BTL)', nameKh: 'ដប', factor: 1, active: true },
  { id: 'u-5', code: 'UN-0005', description: 'Can (CAN)', nameKh: 'កំប៉ុង', factor: 1, active: true },
  { id: 'u-6', code: 'UN-0006', description: 'Box / Carton (CTN)', nameKh: 'កេស/ប្រអប់', factor: 24, active: true },
];

export const adminUnitAPI = {
  getAll: async () => {
    let local = loadStockCollection('units');
    if (local.length === 0) {
      local = DEFAULT_STOCK_UNITS;
      saveStockCollection('units', local);
    }
    try {
      const res = await request('/admin/unit-of-measures');
      if (res && Array.isArray(res.data)) {
        const backendDesc = new Set(res.data.map((u) => (u.description || u.code || '').trim().toLowerCase()));
        const missing = local.filter((u) => (u.description || u.code) && !backendDesc.has((u.description || u.code).trim().toLowerCase()));
        const merged = [...res.data, ...missing];
        saveStockCollection('units', merged);
        return { ...res, data: merged };
      }
    } catch {}
    return { success: true, data: local };
  },

  getById: async (id) => {
    try {
      const res = await request(`/admin/unit-of-measures/${id}`);
      if (res && res.data) return res;
    } catch {}
    const local = loadStockCollection('units');
    const found = local.find((u) => String(u.id) === String(id));
    if (!found) throw new Error('Unit not found');
    return { success: true, data: found };
  },

  create: async (data) => {
    let backendRes = null;
    try {
      backendRes = await request('/admin/unit-of-measures', { method: 'POST', body: JSON.stringify(data) });
    } catch {}
    const local = loadStockCollection('units');
    const nextSeq = local.length + 1;
    const item = {
      id: backendRes?.data?.id || `un-${Date.now()}-${nextSeq}`,
      code: data.code || `UN-${String(nextSeq).padStart(4, '0')}`,
      description: data.description || '',
      nameKh: data.nameKh || '',
      factor: data.factor || 1,
      active: data.active !== false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      ...backendRes?.data,
    };
    const updated = [item, ...local];
    saveStockCollection('units', updated);
    return { success: true, data: item };
  },

  update: async (id, data) => {
    let backendRes = null;
    try {
      backendRes = await request(`/admin/unit-of-measures/${id}`, { method: 'PUT', body: JSON.stringify(data) });
    } catch {}
    const local = loadStockCollection('units');
    const updated = local.map((u) => (String(u.id) === String(id) ? { ...u, ...data, updatedAt: new Date().toISOString() } : u));
    saveStockCollection('units', updated);
    return { success: true, data: updated.find((u) => String(u.id) === String(id)) };
  },

  delete: async (id) => {
    try {
      await request(`/admin/unit-of-measures/${id}`, { method: 'DELETE' });
    } catch {}
    const local = loadStockCollection('units');
    const updated = local.filter((u) => String(u.id) !== String(id));
    saveStockCollection('units', updated);
    return { success: true, data: null };
  },
};
