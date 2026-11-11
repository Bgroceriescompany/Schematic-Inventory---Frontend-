import { request } from './client.js';
import { saveStockCollection, loadStockCollection } from './cache.js';

// ===== ADMIN PRODUCT GROUPS (Stocks → Groups) =====
// Full product-group CRUD against /api/admin/product-groups (ROLE_ADMIN).
export const adminProductGroupAPI = {
  getAll: async () => {
    try {
      const res = await request('/admin/product-groups');
      if (res?.success !== false && Array.isArray(res?.data)) {
        saveStockCollection('product-groups', res.data);
        return res;
      }
    } catch {}
    const local = loadStockCollection('product-groups');
    return { success: true, data: local };
  },

  getById: async (id) => {
    try {
      const res = await request(`/admin/product-groups/${id}`);
      if (res && res.data) return res;
    } catch {}
    const local = loadStockCollection('product-groups');
    const found = local.find((g) => String(g.id) === String(id));
    if (!found) throw new Error('Product group not found');
    return { success: true, data: found };
  },

  create: async (data) => {
    const backendRes = await request('/admin/product-groups', { method: 'POST', body: JSON.stringify(data) });
    if (backendRes?.success === false || !backendRes?.data?.id) {
      throw new Error(backendRes?.message || 'Could not create product group');
    }
    const local = loadStockCollection('product-groups');
    const nextSeq = local.length + 1;
    const item = {
      id: backendRes?.data?.id || `pg-${Date.now()}-${nextSeq}`,
      code: data.code || `PG-${String(nextSeq).padStart(4, '0')}`,
      description: data.description || '',
      nameKh: data.nameKh || '',
      active: data.active !== false,
      favorite: !!data.favorite,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      ...backendRes?.data,
    };
    const updated = [item, ...local];
    saveStockCollection('product-groups', updated);
    return { success: true, data: item };
  },

  update: async (id, data) => {
    const backendRes = await request(`/admin/product-groups/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(data) });
    if (backendRes?.success === false || !backendRes?.data) {
      throw new Error(backendRes?.message || 'Could not update product group');
    }
    const local = loadStockCollection('product-groups');
    const updated = [backendRes.data, ...local.filter(g => String(g.id) !== String(id) && String(g.id) !== String(backendRes.data.id))];
    saveStockCollection('product-groups', updated);
    return backendRes;
  },

  delete: async (id) => {
    const response = await request(`/admin/product-groups/${encodeURIComponent(id)}`, { method: 'DELETE' });
    if (response?.success === false) {
      throw new Error(response.message || 'Could not delete product group');
    }
    const local = loadStockCollection('product-groups');
    const updated = local.filter((g) => String(g.id) !== String(id));
    saveStockCollection('product-groups', updated);
    return { success: true, data: null };
  },
};
