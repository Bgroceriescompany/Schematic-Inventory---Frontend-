import { request } from './client.js';

// Admin Bank Accounts API
export const adminBankAccountAPI = {
  getAll: (params = {}) => {
    const qs = new URLSearchParams()
    if (params.search) qs.set('search', params.search)
    if (params.searchBy) qs.set('searchBy', params.searchBy)
    if (params.status && params.status !== 'ALL') qs.set('status', params.status)
    const qStr = qs.toString()
    return request(qStr ? `/admin/bank-accounts?${qStr}` : '/admin/bank-accounts')
  },
  getById: (id) => request(`/admin/bank-accounts/${id}`),
  create: (data) => request('/admin/bank-accounts', { method: 'POST', body: JSON.stringify(data) }),
  update: (id, data) => request(`/admin/bank-accounts/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  updateStatus: (id, active) => request(`/admin/bank-accounts/${id}/status`, { method: 'PATCH', body: JSON.stringify({ active }) }),
  delete: (id) => request(`/admin/bank-accounts/${id}`, { method: 'DELETE' }),
  getNextCode: () => request('/admin/bank-accounts/next-code'),
}

// Admin Cash Operation / Cash In & Out API (Cash Book)
export const adminCashOperationAPI = {
  getAll: (params = {}) => {
    const qs = new URLSearchParams()
    if (params.search) qs.set('search', params.search)
    if (params.searchBy && params.searchBy !== 'any' && params.searchBy !== 'Any') qs.set('searchBy', params.searchBy)
    if (params.type && params.type !== 'any' && params.type !== 'Any' && params.type !== 'All' && params.type !== 'all') qs.set('type', params.type)
    if (params.outlet && params.outlet !== 'all' && params.outlet !== 'any') qs.set('outlet', params.outlet)
    if (params.status && params.status !== 'all' && params.status !== 'any' && params.status !== 'All') qs.set('status', params.status)
    if (params.fromDate) qs.set('fromDate', params.fromDate)
    if (params.toDate) qs.set('toDate', params.toDate)
    const qStr = qs.toString()
    return request(qStr ? `/admin/cash-operations?${qStr}` : '/admin/cash-operations')
  },
  getById: (id) => request(`/admin/cash-operations/${id}`),
  create: (data) => request('/admin/cash-operations', { method: 'POST', body: JSON.stringify(data) }),
  void: (id) => request(`/admin/cash-operations/${id}/void`, { method: 'POST' }),
  getNextCode: (type) => request(`/admin/cash-operations/next-code${type ? `?type=${encodeURIComponent(type)}` : ''}`),
}

// ===== ADMIN CASH CATEGORIES (Cash Book → Cash Category) =====
export const adminCashCategoryAPI = {
  getAll: (params = {}) => {
    const qs = new URLSearchParams()
    if (params.search) qs.set('search', params.search)
    if (params.type && params.type !== 'All' && params.type !== 'ALL') qs.set('type', params.type)
    if (params.status && params.status !== 'All' && params.status !== 'ALL' && params.status !== 'Any') qs.set('status', params.status)
    const qStr = qs.toString()
    return request(qStr ? `/admin/cash-categories?${qStr}` : '/admin/cash-categories')
  },

  getById: (id) => request(`/admin/cash-categories/${id}`),

  create: (data) =>
    request('/admin/cash-categories', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  update: (id, data) =>
    request(`/admin/cash-categories/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),

  updateStatus: (id, active) =>
    request(`/admin/cash-categories/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ active }),
    }),

  delete: (id) =>
    request(`/admin/cash-categories/${id}`, {
      method: 'DELETE',
    }),

  getNextCode: () => request('/admin/cash-categories/next-code'),
}

// ===== ADMIN BANK TRANSACTIONS (Cash Book → Bank In & Out) =====
export const adminBankTransactionAPI = {
  getAll: (params = {}) => {
    const qs = new URLSearchParams()
    if (params.search) qs.set('search', params.search)
    if (params.type && params.type !== 'All' && params.type !== 'ALL') qs.set('type', params.type)
    if (params.status && params.status !== 'All' && params.status !== 'ALL' && params.status !== 'Any') qs.set('status', params.status)
    if (params.bank && params.bank !== 'All' && params.bank !== 'ALL') qs.set('bank', params.bank)
    if (params.fromDate) qs.set('fromDate', params.fromDate)
    if (params.toDate) qs.set('toDate', params.toDate)
    const qStr = qs.toString()
    return request(qStr ? `/admin/bank-transactions?${qStr}` : '/admin/bank-transactions')
  },

  getById: (id) => request(`/admin/bank-transactions/${id}`),

  create: (data) =>
    request('/admin/bank-transactions', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  update: (id, data) =>
    request(`/admin/bank-transactions/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),

  void: (id) =>
    request(`/admin/bank-transactions/${id}/void`, {
      method: 'POST',
    }),

  delete: (id) =>
    request(`/admin/bank-transactions/${id}`, {
      method: 'DELETE',
    }),

  getNextCode: () => request('/admin/bank-transactions/next-code'),
}

// ===== ADMIN BANK TRANSFERS (Cash Book → Bank Transfer) =====
export const adminBankTransferAPI = {
  getAll: (params = {}) => {
    const qs = new URLSearchParams()
    if (params.search) qs.set('search', params.search)
    if (params.status && params.status !== 'All' && params.status !== 'ALL' && params.status !== 'Any') qs.set('status', params.status)
    if (params.fromAccount && params.fromAccount !== 'All' && params.fromAccount !== 'ALL') qs.set('fromAccount', params.fromAccount)
    if (params.toAccount && params.toAccount !== 'All' && params.toAccount !== 'ALL') qs.set('toAccount', params.toAccount)
    if (params.fromDate) qs.set('fromDate', params.fromDate)
    if (params.toDate) qs.set('toDate', params.toDate)
    const qStr = qs.toString()
    return request(qStr ? `/admin/bank-transfers?${qStr}` : '/admin/bank-transfers')
  },

  getById: (id) => request(`/admin/bank-transfers/${id}`),

  create: (data) =>
    request('/admin/bank-transfers', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  update: (id, data) =>
    request(`/admin/bank-transfers/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),

  void: (id) =>
    request(`/admin/bank-transfers/${id}/void`, {
      method: 'POST',
    }),

  delete: (id) =>
    request(`/admin/bank-transfers/${id}`, {
      method: 'DELETE',
    }),

  getNextCode: () => request('/admin/bank-transfers/next-code'),
}
