import { loadStockCollection, saveStockCollection } from './cache.js';
import { request } from './client.js';

// ===== ADMIN BRANDS (Stocks → Brands) =====
// Full brand CRUD against /api/admin/brands (ROLE_ADMIN).
export const adminBrandAPI = {
  getAll: async () => {
    const local = loadStockCollection('brands');
    try {
      const res = await request('/admin/brands');
      if (res && Array.isArray(res.data)) {
        const backendDesc = new Set(res.data.map((b) => (b.description || '').trim().toLowerCase()));
        const missing = local.filter((b) => b.description && !backendDesc.has(b.description.trim().toLowerCase()));
        const merged = [...res.data, ...missing];
        saveStockCollection('brands', merged);
        return { ...res, data: merged };
      }
    } catch {}
    return { success: true, data: local };
  },

  getById: async (id) => {
    try {
      const res = await request(`/admin/brands/${id}`);
      if (res && res.data) return res;
    } catch {}
    const local = loadStockCollection('brands');
    const found = local.find((b) => String(b.id) === String(id));
    if (!found) throw new Error('Brand not found');
    return { success: true, data: found };
  },

  create: async (data) => {
    let backendRes = null;
    try {
      backendRes = await request('/admin/brands', { method: 'POST', body: JSON.stringify(data) });
    } catch {}
    const local = loadStockCollection('brands');
    const nextSeq = local.length + 1;
    const item = {
      id: backendRes?.data?.id || `br-${Date.now()}-${nextSeq}`,
      code: data.code || `BR-${String(nextSeq).padStart(4, '0')}`,
      description: data.description || '',
      nameKh: data.nameKh || '',
      active: data.active !== false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      ...backendRes?.data,
    };
    const updated = [item, ...local];
    saveStockCollection('brands', updated);
    return { success: true, data: item };
  },

  update: async (id, data) => {
    let backendRes = null;
    try {
      backendRes = await request(`/admin/brands/${id}`, { method: 'PUT', body: JSON.stringify(data) });
    } catch {}
    const local = loadStockCollection('brands');
    const updated = local.map((b) => (String(b.id) === String(id) ? { ...b, ...data, updatedAt: new Date().toISOString() } : b));
    saveStockCollection('brands', updated);
    return { success: true, data: updated.find((b) => String(b.id) === String(id)) };
  },

  delete: async (id) => {
    try {
      await request(`/admin/brands/${id}`, { method: 'DELETE' });
    } catch {}
    const local = loadStockCollection('brands');
    const updated = local.filter((b) => String(b.id) !== String(id));
    saveStockCollection('brands', updated);
    return { success: true, data: null };
  },
};
