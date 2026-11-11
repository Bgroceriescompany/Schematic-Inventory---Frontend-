import { request } from './client.js';

// Admin Customer Deposits API
export const adminCustomerDepositAPI = {
  getAll: (params = {}) => {
    const qs = new URLSearchParams()
    if (params.search) qs.set('search', params.search)
    if (params.searchBy) qs.set('searchBy', params.searchBy)
    if (params.status && params.status !== 'ALL') qs.set('status', params.status)
    if (params.startDate) qs.set('startDate', params.startDate)
    if (params.endDate) qs.set('endDate', params.endDate)
    const qStr = qs.toString()
    return request(qStr ? `/admin/customer-deposits?${qStr}` : '/admin/customer-deposits')
  },
  getById: (id) => request(`/admin/customer-deposits/${id}`),
  create: (data) => request('/admin/customer-deposits', { method: 'POST', body: JSON.stringify(data) }),
  update: (id, data) => request(`/admin/customer-deposits/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  updateStatus: (id, status) => request(`/admin/customer-deposits/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
  delete: (id) => request(`/admin/customer-deposits/${id}`, { method: 'DELETE' }),
  getNextCode: () => request('/admin/customer-deposits/next-code'),
}

// Admin AR Collections API
export const adminArCollectionAPI = {
  getAll: (params = {}) => {
    const qs = new URLSearchParams()
    if (params.search) qs.set('search', params.search)
    if (params.searchBy) qs.set('searchBy', params.searchBy)
    if (params.status && params.status !== 'ALL') qs.set('status', params.status)
    if (params.startDate) qs.set('startDate', params.startDate)
    if (params.endDate) qs.set('endDate', params.endDate)
    const qStr = qs.toString()
    return request(qStr ? `/admin/ar-collections?${qStr}` : '/admin/ar-collections')
  },
  getById: (id) => request(`/admin/ar-collections/${id}`),
  create: (data) => request('/admin/ar-collections', { method: 'POST', body: JSON.stringify(data) }),
  update: (id, data) => request(`/admin/ar-collections/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  updateStatus: (id, status) => request(`/admin/ar-collections/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
  delete: (id) => request(`/admin/ar-collections/${id}`, { method: 'DELETE' }),
  getNextCode: () => request('/admin/ar-collections/next-code'),
}

// Admin Customer Refunds API
export const adminCustomerRefundAPI = {
  getAll: (params = {}) => {
    const qs = new URLSearchParams()
    if (params.search) qs.set('search', params.search)
    if (params.searchBy) qs.set('searchBy', params.searchBy)
    if (params.status && params.status !== 'ALL') qs.set('status', params.status)
    if (params.startDate) qs.set('startDate', params.startDate)
    if (params.endDate) qs.set('endDate', params.endDate)
    const qStr = qs.toString()
    return request(qStr ? `/admin/customer-refunds?${qStr}` : '/admin/customer-refunds')
  },
  getById: (id) => request(`/admin/customer-refunds/${id}`),
  create: (data) => request('/admin/customer-refunds', { method: 'POST', body: JSON.stringify(data) }),
  update: (id, data) => request(`/admin/customer-refunds/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  updateStatus: (id, status) => request(`/admin/customer-refunds/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
  delete: (id) => request(`/admin/customer-refunds/${id}`, { method: 'DELETE' }),
  getNextCode: () => request('/admin/customer-refunds/next-code'),
}

// Admin Aging Invoices API
export const adminAgingInvoiceAPI = {
  getAll: (params = {}) => {
    const qs = new URLSearchParams()
    if (params.search) qs.set('search', params.search)
    if (params.searchBy && params.searchBy !== 'any') qs.set('searchBy', params.searchBy)
    if (params.agingType && params.agingType !== 'ALL') qs.set('agingType', params.agingType)
    if (params.salesperson && params.salesperson !== 'all') qs.set('salesperson', params.salesperson)
    if (params.customer && params.customer !== 'all') qs.set('customer', params.customer)
    if (params.customerGroup && params.customerGroup !== 'all') qs.set('customerGroup', params.customerGroup)
    const qStr = qs.toString()
    return request(qStr ? `/admin/aging-invoices?${qStr}` : '/admin/aging-invoices')
  },
  getById: (id) => request(`/admin/aging-invoices/${id}`),
  getSummary: () => request('/admin/aging-invoices/summary'),
}
