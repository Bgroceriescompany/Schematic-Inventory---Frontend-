import { request } from './client.js';

// Admin Payment Terms API
export const adminPaymentTermAPI = {
  getAll: (params = {}) => {
    const qs = new URLSearchParams()
    if (params.search) qs.set('search', params.search)
    if (params.searchBy) qs.set('searchBy', params.searchBy)
    if (params.status && params.status !== 'ALL') qs.set('status', params.status)
    const qStr = qs.toString()
    return request(qStr ? `/admin/payment-terms?${qStr}` : '/admin/payment-terms')
  },
  getById: (id) => request(`/admin/payment-terms/${id}`),
  create: (data) => request('/admin/payment-terms', { method: 'POST', body: JSON.stringify(data) }),
  update: (id, data) => request(`/admin/payment-terms/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  updateStatus: (id, active) => request(`/admin/payment-terms/${id}/status`, { method: 'PATCH', body: JSON.stringify({ active }) }),
  delete: (id) => request(`/admin/payment-terms/${id}`, { method: 'DELETE' }),
  getNextCode: () => request('/admin/payment-terms/next-code'),
}

// Admin Term Conditions API
export const adminTermConditionAPI = {
  getAll: (params = {}) => {
    const qs = new URLSearchParams()
    if (params.search) qs.set('search', params.search)
    if (params.searchBy) qs.set('searchBy', params.searchBy)
    if (params.status && params.status !== 'ALL') qs.set('status', params.status)
    const qStr = qs.toString()
    return request(qStr ? `/admin/terms-conditions?${qStr}` : '/admin/terms-conditions')
  },
  getById: (id) => request(`/admin/terms-conditions/${id}`),
  create: (data) => request('/admin/terms-conditions', { method: 'POST', body: JSON.stringify(data) }),
  update: (id, data) => request(`/admin/terms-conditions/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  updateStatus: (id, active) => request(`/admin/terms-conditions/${id}/status`, { method: 'PATCH', body: JSON.stringify({ active }) }),
  delete: (id) => request(`/admin/terms-conditions/${id}`, { method: 'DELETE' }),
  getNextCode: () => request('/admin/terms-conditions/next-code'),
}

// ===== TAX API =====
export const taxAPI = {
  getAll: (params = {}) => {
    const query = new URLSearchParams()
    if (params.search) query.append('search', params.search)
    if (params.searchBy) query.append('searchBy', params.searchBy)
    if (params.status && params.status !== 'ALL' && params.status !== 'All') query.append('status', params.status)
    if (params.taxScope && params.taxScope !== 'ALL' && params.taxScope !== 'All') query.append('taxScope', params.taxScope)
    const qs = query.toString()
    return request(`/admin/taxes${qs ? `?${qs}` : ''}`)
  },
  getById: (id) => request(`/admin/taxes/${id}`),
  create: (data) => request('/admin/taxes', { method: 'POST', body: JSON.stringify(data) }),
  update: (id, data) => request(`/admin/taxes/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  delete: (id) => request(`/admin/taxes/${id}`, { method: 'DELETE' }),
  getNextCode: () => request('/admin/taxes/next-code'),
  toggleStatus: (id, active) =>
    request(`/admin/taxes/${id}/status`, { method: 'PATCH', body: JSON.stringify({ active }) }),
}

// ===== CURRENCY API =====
export const currencyAPI = {
  getAll: (params = {}) => {
    const query = new URLSearchParams()
    if (params.search) query.append('search', params.search)
    if (params.searchBy) query.append('searchBy', params.searchBy)
    if (params.status && params.status !== 'ALL' && params.status !== 'All') query.append('status', params.status)
    const qs = query.toString()
    return request(`/admin/currencies${qs ? `?${qs}` : ''}`)
  },
  getById: (id) => request(`/admin/currencies/${id}`),
  create: (data) => request('/admin/currencies', { method: 'POST', body: JSON.stringify(data) }),
  update: (id, data) => request(`/admin/currencies/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  delete: (id) => request(`/admin/currencies/${id}`, { method: 'DELETE' }),
  getNextCode: () => request('/admin/currencies/next-code'),
  toggleStatus: (id, active) =>
    request(`/admin/currencies/${id}/status`, { method: 'PATCH', body: JSON.stringify({ active }) }),
  setChangeAmount: (id, enable, amount) =>
    request(`/admin/currencies/${id}/change-amount`, { method: 'PATCH', body: JSON.stringify({ enable, amount }) }),
}

// ===== PRICE BOOK API =====
export const priceBookAPI = {
  getAll: (params = {}) => {
    const query = new URLSearchParams()
    if (params.search) query.append('search', params.search)
    if (params.searchBy) query.append('searchBy', params.searchBy)
    if (params.status && params.status !== 'ALL' && params.status !== 'All') query.append('status', params.status)
    const qs = query.toString()
    return request(`/admin/price-books${qs ? `?${qs}` : ''}`)
  },
  getById: (id) => request(`/admin/price-books/${id}`),
  create: (data) => request('/admin/price-books', { method: 'POST', body: JSON.stringify(data) }),
  update: (id, data) => request(`/admin/price-books/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  delete: (id) => request(`/admin/price-books/${id}`, { method: 'DELETE' }),
  getNextCode: () => request('/admin/price-books/next-code'),
  toggleStatus: (id, active) =>
    request(`/admin/price-books/${id}/status`, { method: 'PATCH', body: JSON.stringify({ active }) }),
}

// ===== APPROVAL TYPE API =====
export const approvalTypeAPI = {
  getAll: (params = {}) => {
    const query = new URLSearchParams()
    if (params.search) query.append('search', params.search)
    if (params.searchBy) query.append('searchBy', params.searchBy)
    if (params.status && params.status !== 'ALL' && params.status !== 'All') query.append('status', params.status)
    const qs = query.toString()
    return request(`/admin/approval-types${qs ? `?${qs}` : ''}`)
  },
  getById: (id) => request(`/admin/approval-types/${id}`),
  create: (data) => request('/admin/approval-types', { method: 'POST', body: JSON.stringify(data) }),
  update: (id, data) => request(`/admin/approval-types/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  delete: (id) => request(`/admin/approval-types/${id}`, { method: 'DELETE' }),
  getNextCode: () => request('/admin/approval-types/next-code'),
  toggleStatus: (id, active) =>
    request(`/admin/approval-types/${id}/status`, { method: 'PATCH', body: JSON.stringify({ active }) }),
}

// ===== PAYMENT TYPE API =====
export const paymentTypeAPI = {
  getAll: (params = {}) => {
    const query = new URLSearchParams()
    if (params.search) query.append('search', params.search)
    if (params.searchBy) query.append('searchBy', params.searchBy)
    if (params.status && params.status !== 'ALL' && params.status !== 'All') query.append('status', params.status)
    const qs = query.toString()
    return request(`/admin/payment-types${qs ? `?${qs}` : ''}`)
  },
  getById: (id) => request(`/admin/payment-types/${id}`),
  create: (data) => request('/admin/payment-types', { method: 'POST', body: JSON.stringify(data) }),
  update: (id, data) => request(`/admin/payment-types/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  delete: (id) => request(`/admin/payment-types/${id}`, { method: 'DELETE' }),
  getNextCode: () => request('/admin/payment-types/next-code'),
  toggleStatus: (id, active) =>
    request(`/admin/payment-types/${id}/status`, { method: 'PATCH', body: JSON.stringify({ active }) }),
}

export const termsConditionAPI = {
  getAll: (params = {}) => {
    const query = new URLSearchParams()
    if (params.search) query.append('search', params.search)
    if (params.searchBy) query.append('searchBy', params.searchBy)
    if (params.status && params.status !== 'ALL' && params.status !== 'All') query.append('status', params.status)
    const qs = query.toString()
    return request(`/admin/terms-conditions${qs ? `?${qs}` : ''}`)
  },
  getById: (id) => request(`/admin/terms-conditions/${id}`),
  create: (data) => request('/admin/terms-conditions', { method: 'POST', body: JSON.stringify(data) }),
  update: (id, data) => request(`/admin/terms-conditions/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  delete: (id) => request(`/admin/terms-conditions/${id}`, { method: 'DELETE' }),
  getNextCode: () => request('/admin/terms-conditions/next-code'),
  toggleStatus: (id, active) =>
    request(`/admin/terms-conditions/${id}/status`, { method: 'PATCH', body: JSON.stringify({ active }) }),
}
