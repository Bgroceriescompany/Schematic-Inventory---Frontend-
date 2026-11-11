import { saveStockCollection, loadStockCollection } from './cache.js';
import { request } from './client.js';

/**
 * Converts planogram products or slots into the standard Stock Category schema:
 * { id, code, description, nameKh, active, department, createdAt, updatedAt }
 */
export function convertPlanogramProductsToCategories(productsOrItems) {
  if (!Array.isArray(productsOrItems)) return [];
  const map = new Map();
  let seq = 1;

  for (const item of productsOrItems) {
    const descEn = item.nameEn || item.categoryEn || item.description || item.categoryDesc || '';
    const descKm = item.nameKm || item.categoryKm || item.nameKh || descEn;
    const cleanEn = String(descEn).trim();
    const cleanKm = String(descKm).trim();
    if (!cleanEn) continue;

    const key = cleanEn.toLowerCase();
    if (!map.has(key)) {
      const code = item.code && String(item.code).startsWith('CT-')
        ? String(item.code)
        : `CT-${String(seq).padStart(4, '0')}`;
      
      map.set(key, {
        id: item.id || `cat-${seq}`,
        code,
        description: cleanEn,
        nameKh: cleanKm,
        categoryType: 'LOCATION',
        type: 'LOCATION',
        department: item.category || item.zone || '',
        active: item.active !== false,
        createdAt: item.createdAt || new Date().toISOString(),
        updatedAt: item.updatedAt || new Date().toISOString(),
      });
      seq++;
    }
  }

  return Array.from(map.values());
}

export function syncStockCategories(categories) {
  try {
    saveStockCollection('categories', categories);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('stock_categories_updated', { detail: categories }));
    }
  } catch (e) {
    console.error('Error saving stock categories:', e);
  }
}

// Only explicit imports or successful writes may populate the category cache.
export const loadStockCategories = () => loadStockCollection('categories');

// ===== ADMIN CATEGORIES (Stocks → Categories) =====
// Full category CRUD against /api/admin/categories (ROLE_ADMIN) with robust local persistence.
export const adminCategoryAPI = {
  getAll: async (params) => {
    const filterType = (typeof params === 'string' ? params : params?.type || params?.categoryType || '').trim().toUpperCase();
    const activeOnly = typeof params === 'object' && Boolean(params?.activeOnly);
    let categories;
    try {
      // Cache the complete server list; filtered results must not revive stale rows.
      const response = await request('/admin/categories');
      if (response?.success === false || !Array.isArray(response?.data)) {
        throw new Error(response?.message || 'Could not load categories');
      }
      categories = response.data.map(category => ({
        ...category,
        categoryType: (category.categoryType || category.type || 'PRODUCT').toUpperCase(),
        type: (category.categoryType || category.type || 'PRODUCT').toUpperCase(),
      }));
      // Reads do not dispatch stock_categories_updated: that event triggers refresh.
      saveStockCollection('categories', categories);
    } catch {
      categories = loadStockCategories().map(category => ({
        ...category,
        categoryType: (category.categoryType || category.type || 'PRODUCT').toUpperCase(),
        type: (category.categoryType || category.type || 'PRODUCT').toUpperCase(),
      }));
    }
    return { success: true, data: categories.filter(category =>
      (!filterType || filterType === 'ALL' || category.categoryType === filterType) &&
      (!activeOnly || category.active !== false)) };
  },

  getById: async (id) => {
    try {
      const res = await request(`/admin/categories/${id}`);
      if (res && res.data) {
        const cat = {
          ...res.data,
          categoryType: (res.data.categoryType || res.data.type || 'PRODUCT').toUpperCase(),
          type: (res.data.categoryType || res.data.type || 'PRODUCT').toUpperCase(),
        };
        return { ...res, data: cat };
      }
    } catch {}

    const local = loadStockCategories();
    const found = local.find((c) => String(c.id) === String(id));
    if (!found) throw new Error('Category not found');
    return {
      success: true,
      data: {
        ...found,
        categoryType: (found.categoryType || found.type || 'PRODUCT').toUpperCase(),
        type: (found.categoryType || found.type || 'PRODUCT').toUpperCase(),
      },
    };
  },

  create: async (data) => {
    const assignedType = (data.categoryType || data.type || 'PRODUCT').toUpperCase();
    const response = await request('/admin/categories', {
      method: 'POST', body: JSON.stringify({ ...data, categoryType: assignedType, type: assignedType }),
    });
    if (response?.success === false || !response?.data?.id) throw new Error(response?.message || 'Could not create category');
    const item = { ...response.data, categoryType: response.data.categoryType || assignedType, type: response.data.categoryType || assignedType };
    syncStockCategories([item, ...loadStockCategories().filter(category => String(category.id) !== String(item.id))]);
    return { ...response, data: item };
  },

  update: async (id, data) => {
    const assignedType = (data.categoryType || data.type || 'PRODUCT').toUpperCase();
    const response = await request('/admin/categories/' + encodeURIComponent(id), {
      method: 'PUT', body: JSON.stringify({ ...data, categoryType: assignedType, type: assignedType }),
    });
    if (response?.success === false || !response?.data?.id) throw new Error(response?.message || 'Could not update category');
    const item = { ...response.data, categoryType: response.data.categoryType || assignedType, type: response.data.categoryType || assignedType };
    syncStockCategories([item, ...loadStockCategories().filter(category => String(category.id) !== String(id) && String(category.id) !== String(item.id))]);
    return { ...response, data: item };
  },

  delete: async (id) => {
    const response = await request('/admin/categories/' + encodeURIComponent(id), { method: 'DELETE' });
    if (response?.success === false) throw new Error(response.message || 'Could not delete category');
    syncStockCategories(loadStockCategories().filter(category => String(category.id) !== String(id)));
    return response;
  },

  /**
   * Syncs categories directly from an imported Planogram DB or item list.
   * Categories are created under the LOCATION scope and merged without overwriting product categories.
   */
  syncFromPlanogram: (productsOrItems) => {
    const cats = convertPlanogramProductsToCategories(productsOrItems);
    if (cats.length > 0) {
      const existing = loadStockCategories();
      const existingByDesc = new Map(existing.map((c) => [(c.description || '').toLowerCase().trim(), c]));

      for (const cat of cats) {
        const key = (cat.description || '').toLowerCase().trim();
        if (!existingByDesc.has(key)) {
          existing.push(cat);
          existingByDesc.set(key, cat);
        } else {
          const ex = existingByDesc.get(key);
          if (!ex.categoryType || ex.categoryType === 'PRODUCT') {
            // Keep if user set it or mark location capability
          }
        }
      }

      syncStockCategories(existing);

      // Attempt backend bulk sync
      try {
        request('/admin/categories/bulk', {
          method: 'POST',
          body: JSON.stringify(cats),
        }).catch(() => {});
      } catch {}

      return cats;
    }
    return [];
  },
};
