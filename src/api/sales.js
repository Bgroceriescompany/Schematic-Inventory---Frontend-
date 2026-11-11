import { request } from './client.js';

// ===== ADMIN SALE INVOICES (Sale Dashboard → Sale Invoice) =====
export const adminSaleInvoiceAPI = {
  getAll: (params = {}) => {
    const qs = new URLSearchParams()
    if (params.search) qs.set('search', params.search)
    if (params.searchBy && params.searchBy !== 'any') qs.set('searchBy', params.searchBy)
    if (params.status && params.status !== 'all' && params.status !== 'ALL') qs.set('status', params.status)
    if (params.outlet && params.outlet !== 'all') qs.set('outlet', params.outlet)
    if (params.startDate) qs.set('startDate', params.startDate)
    if (params.endDate) qs.set('endDate', params.endDate)
    const qStr = qs.toString()
    return request(qStr ? `/admin/sale-invoices?${qStr}` : '/admin/sale-invoices')
  },
  getById: (id) => request(`/admin/sale-invoices/${id}`),
  getByCode: (code) => request(`/admin/sale-invoices/by-code/${encodeURIComponent(code)}`),
  create: (data) => request('/admin/sale-invoices', { method: 'POST', body: JSON.stringify(data) }),
  update: (id, data) => request(`/admin/sale-invoices/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  delete: (id) => request(`/admin/sale-invoices/${id}`, { method: 'DELETE' }),
  recordPayment: (id, paymentData) => request(`/admin/sale-invoices/${id}/payments`, { method: 'POST', body: JSON.stringify(paymentData) }),
  getNextCode: () => request('/admin/sale-invoices/next-code'),
  getStats: () => request('/admin/sale-invoices/stats'),
}

// Return Invoices Management API
export const adminReturnInvoiceAPI = {
  getAll: (params = {}) => {
    const qs = new URLSearchParams()
    if (params.search) qs.set('search', params.search)
    if (params.searchBy && params.searchBy !== 'any') qs.set('searchBy', params.searchBy)
    if (params.outlet && params.outlet !== 'all') qs.set('outlet', params.outlet)
    if (params.startDate) qs.set('startDate', params.startDate)
    if (params.endDate) qs.set('endDate', params.endDate)
    const qStr = qs.toString()
    return request(qStr ? `/admin/return-invoices?${qStr}` : '/admin/return-invoices')
  },
  getById: (id) => request(`/admin/return-invoices/${id}`),
  getByCode: (code) => request(`/admin/return-invoices/by-code/${encodeURIComponent(code)}`),
  create: (data) => request('/admin/return-invoices', { method: 'POST', body: JSON.stringify(data) }),
  update: (id, data) => request(`/admin/return-invoices/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  delete: (id) => request(`/admin/return-invoices/${id}`, { method: 'DELETE' }),
  getNextCode: () => request('/admin/return-invoices/next-code'),
}

// Sale Promotions Management API
export const adminSalePromotionAPI = {
  getAll: (params = {}) => {
    const qs = new URLSearchParams()
    if (params.search) qs.set('search', params.search)
    if (params.searchBy && params.searchBy !== 'any') qs.set('searchBy', params.searchBy)
    if (params.activeOnly !== undefined) qs.set('activeOnly', params.activeOnly)
    const qStr = qs.toString()
    return request(qStr ? `/admin/promotions?${qStr}` : '/admin/promotions')
  },
  getById: (id) => request(`/admin/promotions/${id}`),
  getByCode: (code) => request(`/admin/promotions/by-code/${encodeURIComponent(code)}`),
  create: (data) => request('/admin/promotions', { method: 'POST', body: JSON.stringify(data) }),
  update: (id, data) => request(`/admin/promotions/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  toggleActive: (id) => request(`/admin/promotions/${id}/toggle-active`, { method: 'PATCH' }),
  delete: (id) => request(`/admin/promotions/${id}`, { method: 'DELETE' }),
  getNextCode: () => request('/admin/promotions/next-code'),
}

// Quotation Management API
export const adminQuotationAPI = {
  getAll: (params = {}) => {
    const qs = new URLSearchParams()
    if (params.search) qs.set('search', params.search)
    if (params.searchBy && params.searchBy !== 'any') qs.set('searchBy', params.searchBy)
    if (params.status && params.status !== 'all' && params.status !== 'ALL') qs.set('status', params.status)
    if (params.outlet && params.outlet !== 'all') qs.set('outlet', params.outlet)
    if (params.customer) qs.set('customer', params.customer)
    if (params.salesperson) qs.set('salesperson', params.salesperson)
    if (params.startDate) qs.set('startDate', params.startDate)
    if (params.endDate) qs.set('endDate', params.endDate)
    const qStr = qs.toString()
    return request(qStr ? `/admin/quotations?${qStr}` : '/admin/quotations')
  },
  getById: (id) => request(`/admin/quotations/${id}`),
  getByCode: (code) => request(`/admin/quotations/by-code/${encodeURIComponent(code)}`),
  create: (data) => request('/admin/quotations', { method: 'POST', body: JSON.stringify(data) }),
  update: (id, data) => request(`/admin/quotations/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  updateStatus: (id, status) => request(`/admin/quotations/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
  delete: (id) => request(`/admin/quotations/${id}`, { method: 'DELETE' }),
  getNextCode: () => request('/admin/quotations/next-code'),
}

// Admin Sale Orders API
export const adminSaleOrderAPI = {
  getAll: (params = {}) => {
    const qs = new URLSearchParams()
    if (params.search) qs.set('search', params.search)
    if (params.searchBy) qs.set('searchBy', params.searchBy)
    if (params.status && params.status !== 'ALL') qs.set('status', params.status)
    if (params.outlet && params.outlet !== 'ALL') qs.set('outlet', params.outlet)
    if (params.startDate) qs.set('startDate', params.startDate)
    if (params.endDate) qs.set('endDate', params.endDate)
    const qStr = qs.toString()
    return request(qStr ? `/admin/sale-orders?${qStr}` : '/admin/sale-orders')
  },
  getById: (id) => request(`/admin/sale-orders/${id}`),
  create: (data) => request('/admin/sale-orders', { method: 'POST', body: JSON.stringify(data) }),
  update: (id, data) => request(`/admin/sale-orders/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  delete: (id) => request(`/admin/sale-orders/${id}`, { method: 'DELETE' }),
  getNextCode: () => request('/admin/sale-orders/next-code'),
}

// Admin Web Orders API
export const adminWebOrderAPI = {
  getAll: (params = {}) => {
    const qs = new URLSearchParams()
    if (params.search) qs.set('search', params.search)
    if (params.searchBy) qs.set('searchBy', params.searchBy)
    if (params.status && params.status !== 'ALL') qs.set('status', params.status)
    if (params.outlet && params.outlet !== 'ALL') qs.set('outlet', params.outlet)
    if (params.startDate) qs.set('startDate', params.startDate)
    if (params.endDate) qs.set('endDate', params.endDate)
    const qStr = qs.toString()
    return request(qStr ? `/admin/web-orders?${qStr}` : '/admin/web-orders')
  },
  getById: (id) => request(`/admin/web-orders/${id}`),
  create: (data) => request('/admin/web-orders', { method: 'POST', body: JSON.stringify(data) }),
  update: (id, data) => request(`/admin/web-orders/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  delete: (id) => request(`/admin/web-orders/${id}`, { method: 'DELETE' }),
  getNextCode: () => request('/admin/web-orders/next-code'),
}

// Admin Consignments API
export const adminConsignmentAPI = {
  getAll: (params = {}) => {
    const qs = new URLSearchParams()
    if (params.search) qs.set('search', params.search)
    if (params.searchBy) qs.set('searchBy', params.searchBy)
    if (params.status && params.status !== 'ALL') qs.set('status', params.status)
    if (params.outlet && params.outlet !== 'ALL') qs.set('outlet', params.outlet)
    if (params.customer && params.customer !== 'ALL') qs.set('customer', params.customer)
    if (params.salesperson && params.salesperson !== 'ALL') qs.set('salesperson', params.salesperson)
    if (params.startDate) qs.set('startDate', params.startDate)
    if (params.endDate) qs.set('endDate', params.endDate)
    const qStr = qs.toString()
    return request(qStr ? `/admin/consignments?${qStr}` : '/admin/consignments')
  },
  getById: (id) => request(`/admin/consignments/${id}`),
  getByCode: (code) => request(`/admin/consignments/by-code/${code}`),
  create: (data) => request('/admin/consignments', { method: 'POST', body: JSON.stringify(data) }),
  update: (id, data) => request(`/admin/consignments/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  updateStatus: (id, status) => request(`/admin/consignments/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
  delete: (id) => request(`/admin/consignments/${id}`, { method: 'DELETE' }),
  getNextCode: () => request('/admin/consignments/next-code'),
}
