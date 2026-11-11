import { request } from './client.js';

export const saleAPI = {
  processSale: (data) =>
    request('/stock/sale', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
}

export const expiryAPI = {
  getExpiryReport: (days = 30) =>
    request(`/stock/expiry-report?days=${days}`),
}

export const cycleCountAPI = {
  createSession: (data) =>
    request('/cycle-counts', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  listSessions: () => request('/cycle-counts'),
  getSession: (id) => request(`/cycle-counts/${id}`),
  startCounting: (id) =>
    request(`/cycle-counts/${id}/start`, { method: 'POST' }),
  recordCounts: (id, counts, notes = '') =>
    request(`/cycle-counts/${id}/record`, {
      method: 'POST',
      body: JSON.stringify({ counts, notes }),
    }),
  submitReview: (id) =>
    request(`/cycle-counts/${id}/submit-review`, { method: 'POST' }),
  approve: (id, approvedBy = 'Manager', notes = '') =>
    request(`/cycle-counts/${id}/approve?approvedBy=${encodeURIComponent(approvedBy)}&notes=${encodeURIComponent(notes)}`, {
      method: 'POST',
    }),
  deleteSession: (id) =>
    request(`/cycle-counts/${id}`, { method: 'DELETE' }),
}
