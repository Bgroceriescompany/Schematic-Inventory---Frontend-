import { request } from './client.js';
import { loadStockCollection, saveStockCollection } from './cache.js';

// ===== ADMIN RECEIVE DOCUMENTS (Stocks → Receive Products) =====
export const adminReceiveDocAPI = {
  getAll: () => request('/admin/receive-documents'),
  getById: (id) => request(`/admin/receive-documents/${id}`),
  create: (data) => request('/admin/receive-documents', { method: 'POST', body: JSON.stringify(data) }),
  delete: (id) => request(`/admin/receive-documents/${id}`, { method: 'DELETE' }),
}

// ===== RECEIVING & STAGING API =====
export const receivingAPI = {
  receiveBatchIntoStaging: data => request('/receiving/staging/batch', { method: 'POST', body: JSON.stringify(data) }),
  receiveIntoStaging: (data) =>
    request('/receiving/staging', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  getStagingInventory: () => request('/receiving/staging'),
  getPutAwaySuggestions: (productId, batchNo = '') =>
    request(`/receiving/put-away-suggestions?productId=${encodeURIComponent(productId)}${batchNo ? `&batchNo=${encodeURIComponent(batchNo)}` : ''}`),
  confirmPutAway: (data) =>
    request('/receiving/confirm-put-away', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
}

// ===== ADMIN ISSUE DOCUMENTS (Stocks → Issue Products) =====
export const adminIssueDocAPI = {
  getAll: () => request('/admin/issue-documents'),
  getById: (id) => request(`/admin/issue-documents/${id}`),
  create: (data) => request('/admin/issue-documents', { method: 'POST', body: JSON.stringify(data) }),
  delete: (id) => request(`/admin/issue-documents/${id}`, { method: 'DELETE' }),
}

// ===== ADMIN ADJUSTMENT DOCUMENTS (Stocks → Adjustment Products) =====
export const adminAdjustmentDocAPI = {
  getAll: async () => {
    const local = loadStockCollection('ledger-adjustment-products');
    try {
      const res = await request('/admin/adjustment-documents');
      if (res && Array.isArray(res.data)) {
        const backendIds = new Set(res.data.map((d) => String(d.id || d.code)));
        const missing = local.filter((d) => !backendIds.has(String(d.id || d.code)));
        const merged = [...res.data, ...missing];
        saveStockCollection('ledger-adjustment-products', merged);
        return { ...res, data: merged };
      }
    } catch {}
    return { success: true, data: local };
  },
  getById: async (id) => {
    try {
      return await request(`/admin/adjustment-documents/${id}`);
    } catch {}
    const local = loadStockCollection('ledger-adjustment-products');
    const found = local.find((d) => String(d.id) === String(id) || d.code === id);
    return { success: true, data: found };
  },
  create: async (data) => {
    let backendRes = null;
    try {
      backendRes = await request('/admin/adjustment-documents', { method: 'POST', body: JSON.stringify(data) });
    } catch {}
    const local = loadStockCollection('ledger-adjustment-products');
    const doc = {
      id: backendRes?.data?.id || `adj-${Date.now()}`,
      createdAt: new Date().toISOString(),
      ...data,
      ...backendRes?.data,
    };
    saveStockCollection('ledger-adjustment-products', [doc, ...local]);
    return { success: true, data: doc };
  },
  delete: async (id) => {
    try {
      await request(`/admin/adjustment-documents/${id}`, { method: 'DELETE' });
    } catch {}
    const local = loadStockCollection('ledger-adjustment-products');
    const updated = local.filter((d) => String(d.id) !== String(id) && d.code !== id);
    saveStockCollection('ledger-adjustment-products', updated);
    return { success: true, data: null };
  },
}

// ===== ADMIN STOCK DOCUMENTS (Unified / Fallback) =====
export const adminStockDocAPI = {
  getAll: (docType) => {
    if (docType === 'RECEIVE') return adminReceiveDocAPI.getAll()
    if (docType === 'ISSUE') return adminIssueDocAPI.getAll()
    if (docType === 'ADJUST') return adminAdjustmentDocAPI.getAll()
    const qs = docType ? `?docType=${encodeURIComponent(docType)}` : ''
    return request(`/admin/stock-documents${qs}`)
  },
  getByProduct: (productId) => request(`/admin/stock-documents/by-product/${productId}`),
  create: (data) => {
    if (data.docType === 'RECEIVE') return adminReceiveDocAPI.create(data)
    if (data.docType === 'ISSUE') return adminIssueDocAPI.create(data)
    if (data.docType === 'ADJUST') return adminAdjustmentDocAPI.create(data)
    return request('/admin/stock-documents', { method: 'POST', body: JSON.stringify(data) })
  },
  delete: (id) => request(`/admin/stock-documents/${id}`, { method: 'DELETE' }),
}

// ===== ADMIN TRANSFERS (Stocks → Request Transfer / Ship / Transfer Products) =====
export const adminTransferAPI = {
  getAll: (filters = {}) => {
    const params = new URLSearchParams()
    if (filters.docType) params.set('docType', filters.docType)
    if (filters.status) params.set('status', filters.status)
    const qs = params.toString()
    return request(qs ? `/admin/transfers?${qs}` : '/admin/transfers')
  },
  getById: (id) => request(`/admin/transfers/${id}`),
  create: (data) => request('/admin/transfers', { method: 'POST', body: JSON.stringify(data) }),
  updateStatus: (id, data) => request(`/admin/transfers/${id}/status`, { method: 'PUT', body: JSON.stringify(data) }),
  shipBulk: (data = {}) => request('/admin/transfers/ship-bulk', { method: 'POST', body: JSON.stringify(data) }),
  delete: (id) => request(`/admin/transfers/${id}`, { method: 'DELETE' }),
}
