import { request } from './client.js';

// ===== REFILL & REPLENISHMENT API =====
export const refillAPI = {
  getAll: (params = {}) => {
    const query = new URLSearchParams()
    if (params.locationCode) query.append('locationCode', params.locationCode)
    if (params.sku) query.append('sku', params.sku)
    if (params.area) query.append('area', params.area)
    if (params.query) query.append('query', params.query)
    const qs = query.toString()
    return request(`/refill${qs ? `?${qs}` : ''}`)
  },
  getById: (id) => request(`/refill/${id}`),
  getByLocation: (locationCode) => request(`/refill/by-location/${encodeURIComponent(locationCode)}`),
  complete: (data) =>
    request('/refill/complete', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  verify: (id, status = 'VERIFIED') =>
    request(`/refill/${id}/verify?status=${encodeURIComponent(status)}`, {
      method: 'PUT',
    }),
  delete: (id) =>
    request(`/refill/${id}`, {
      method: 'DELETE',
    }),
}

// ===== REPLENISHMENT TASKS & SUGGESTIONS API (Phase 2) =====
export const replenishAPI = {
  getSuggestions: () => request('/replenish/suggestions'),
  getTasks: (params = {}) => {
    const query = new URLSearchParams()
    if (params.status) query.append('status', params.status)
    if (params.assignedTo) query.append('assignedTo', params.assignedTo)
    if (params.productId) query.append('productId', params.productId)
    if (params.shelfLocId) query.append('shelfLocId', params.shelfLocId)
    const qs = query.toString()
    return request(`/replenish/tasks${qs ? `?${qs}` : ''}`)
  },
  createTask: (data) =>
    request('/replenish/tasks', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  assignTask: (id, assignedTo) =>
    request(`/replenish/tasks/${id}/assign?assignedTo=${encodeURIComponent(assignedTo)}`, {
      method: 'POST',
    }),
  startTask: (id, operator = 'Stock Staff') =>
    request(`/replenish/tasks/${id}/start?operator=${encodeURIComponent(operator)}`, {
      method: 'POST',
    }),
  scanSourceRack: (id, scannedCode) =>
    request(`/replenish/tasks/${id}/scan-source`, {
      method: 'POST',
      body: JSON.stringify({ scannedCode }),
    }),
  scanShelfLabel: (id, scannedCode) =>
    request(`/replenish/tasks/${id}/scan-shelf`, {
      method: 'POST',
      body: JSON.stringify({ scannedCode }),
    }),
  completeTask: (id, data = {}) =>
    request(`/replenish/tasks/${id}/complete`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  cancelTask: (id, reason = 'Cancelled by user') =>
    request(`/replenish/tasks/${id}/cancel?reason=${encodeURIComponent(reason)}`, {
      method: 'POST',
    }),
}
