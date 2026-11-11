import { request } from '../client.js';

// ===== ADMIN ADJUSTMENT DOCUMENTS (Stocks → Adjustment Products) =====
export const adminAdjustmentDocAPI = {
  getAll: () => request('/admin/adjustment-documents'),
  getById: (id) => request(`/admin/adjustment-documents/${id}`),
  create: (data) => request('/admin/adjustment-documents', { method: 'POST', body: JSON.stringify(data) }),
  delete: (id) => request(`/admin/adjustment-documents/${id}`, { method: 'DELETE' }),
}

// ===== PHASE 4: RECEIVING, EXPIRY, CYCLE COUNTS, REPORTS, SALE INTEGRATION =====

export const receivingAPI = {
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
