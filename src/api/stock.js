import { request } from './client.js';

// ===== STOCK & MOVEMENT LEDGER API (Phase 1) =====
export const stockAPI = {
  deductBatch: (data, writeOff = false) => request(`/stock/deduct/batch?writeOff=${writeOff}`, { method: 'POST', body: JSON.stringify(data) }),
  deduct: data => request('/stock/deduct', { method: 'POST', body: JSON.stringify(data) }),
  // Query stock on hand per location: GET /api/stock?productId=...&locationId=...&page=...&size=...
  getOnHand: (params = {}) => {
    const query = new URLSearchParams()
    if (params.productId) query.append('productId', params.productId)
    if (params.locationId) query.append('locationId', params.locationId)
    if (params.page !== undefined) query.append('page', params.page)
    if (params.size !== undefined) query.append('size', params.size)
    const qs = query.toString()
    return request(`/stock${qs ? `?${qs}` : ''}`)
  },

  // Goods receipt into a location: POST /api/stock/receive
  receive: (data) =>
    request('/stock/receive', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  // Put away stock from receiving/staging to storage slot: POST /api/stock/putaway
  putAway: (data) =>
    request('/stock/putaway', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  postDocumentBatch: data => request('/stock/documents/batch', { method: 'POST', body: JSON.stringify(data) }),

  transferBatch: data => request('/stock/transfer/batch', { method: 'POST', body: JSON.stringify(data) }),

  // Transfer stock between locations / replenish shelf: POST /api/stock/transfer
  transfer: (data) =>
    request('/stock/transfer', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  // Cycle count or audit adjustment: POST /api/stock/adjust
  adjust: (data) =>
    request('/stock/adjust', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  // Damage / expired write-off: POST /api/stock/damage
  damage: (data) =>
    request('/stock/damage', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  // Append-only movement ledger: GET /api/stock/movements
  getMovements: (params = {}) => {
    const query = new URLSearchParams()
    if (params.productId) query.append('productId', params.productId)
    if (params.locationId) query.append('locationId', params.locationId)
    if (params.type) query.append('type', params.type)
    if (params.page !== undefined) query.append('page', params.page)
    if (params.size !== undefined) query.append('size', params.size)
    const qs = query.toString()
    return request(`/stock/movements${qs ? `?${qs}` : ''}`)
  },
}
