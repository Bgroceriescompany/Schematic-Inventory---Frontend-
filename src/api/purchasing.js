import { request } from './client.js';

// Admin Requisition API (Purchase Management Hub)
export const adminRequisitionAPI = {
  getAll: (params = {}) => {
    const qs = new URLSearchParams()
    if (params.search) qs.set('search', params.search)
    if (params.searchBy && params.searchBy !== 'any') qs.set('searchBy', params.searchBy)
    if (params.status && params.status !== 'ALL') qs.set('status', params.status)
    if (params.fromDate) qs.set('fromDate', params.fromDate)
    if (params.toDate) qs.set('toDate', params.toDate)
    const qStr = qs.toString()
    return request(qStr ? `/admin/requisitions?${qStr}` : '/admin/requisitions')
  },
  getById: (id) => request(`/admin/requisitions/${id}`),
  create: (data) => request('/admin/requisitions', { method: 'POST', body: JSON.stringify(data) }),
  update: (id, data) => request(`/admin/requisitions/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  updateStatus: (id, status) => request(`/admin/requisitions/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
  delete: (id) => request(`/admin/requisitions/${id}`, { method: 'DELETE' }),
  getNextCode: () => request('/admin/requisitions/next-code'),
}

// Admin Purchase Order API (Purchase Management Hub)
export const adminPurchaseOrderAPI = {
  getAll: (params = {}) => {
    const qs = new URLSearchParams()
    if (params.search) qs.set('search', params.search)
    if (params.searchBy && params.searchBy !== 'any') qs.set('searchBy', params.searchBy)
    if (params.fromDate) qs.set('fromDate', params.fromDate)
    if (params.toDate) qs.set('toDate', params.toDate)
    if (params.outlet && params.outlet !== 'all' && params.outlet !== 'any') qs.set('outlet', params.outlet)
    if (params.purchasePerson && params.purchasePerson !== 'all' && params.purchasePerson !== 'any') qs.set('purchasePerson', params.purchasePerson)
    if (params.status && params.status !== 'ALL' && params.status !== 'any') qs.set('status', params.status)
    const qStr = qs.toString()
    return request(qStr ? `/admin/purchase-orders?${qStr}` : '/admin/purchase-orders')
  },
  getById: (id) => request(`/admin/purchase-orders/${id}`),
  create: (data) => request('/admin/purchase-orders', { method: 'POST', body: JSON.stringify(data) }),
  update: (id, data) => request(`/admin/purchase-orders/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  updateStatus: (id, status) => request(`/admin/purchase-orders/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
  delete: (id) => request(`/admin/purchase-orders/${id}`, { method: 'DELETE' }),
  getNextCode: () => request('/admin/purchase-orders/next-code'),
}

// Admin Receipt PO API (Purchase Management Hub)
export const adminReceiptPOAPI = {
  getAll: (params = {}) => {
    const qs = new URLSearchParams()
    if (params.search) qs.set('search', params.search)
    if (params.searchBy && params.searchBy !== 'any') qs.set('searchBy', params.searchBy)
    if (params.fromDate) qs.set('fromDate', params.fromDate)
    if (params.toDate) qs.set('toDate', params.toDate)
    if (params.outlet && params.outlet !== 'all' && params.outlet !== 'any') qs.set('outlet', params.outlet)
    if (params.status && params.status !== 'ALL' && params.status !== 'any') qs.set('status', params.status)
    const qStr = qs.toString()
    return request(qStr ? `/admin/receipt-pos?${qStr}` : '/admin/receipt-pos')
  },
  getById: (id) => request(`/admin/receipt-pos/${id}`),
  create: (data) => request('/admin/receipt-pos', { method: 'POST', body: JSON.stringify(data) }),
  update: (id, data) => request(`/admin/receipt-pos/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  updateStatus: (id, status) => request(`/admin/receipt-pos/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
  delete: (id) => request(`/admin/receipt-pos/${id}`, { method: 'DELETE' }),
  getNextCode: () => request('/admin/receipt-pos/next-code'),
}

export const adminPendingReceiptPOAPI = adminReceiptPOAPI

// Admin Return Receipt PO API (Purchase Management Hub)
export const adminReturnReceiptPOAPI = {
  getAll: (params = {}) => {
    const qs = new URLSearchParams()
    if (params.search) qs.set('search', params.search)
    if (params.searchBy && params.searchBy !== 'any') qs.set('searchBy', params.searchBy)
    if (params.fromDate) qs.set('fromDate', params.fromDate)
    if (params.toDate) qs.set('toDate', params.toDate)
    if (params.outlet && params.outlet !== 'all' && params.outlet !== 'any') qs.set('outlet', params.outlet)
    if (params.status && params.status !== 'ALL' && params.status !== 'any') qs.set('status', params.status)
    const qStr = qs.toString()
    return request(qStr ? `/admin/return-receipt-pos?${qStr}` : '/admin/return-receipt-pos')
  },
  getById: (id) => request(`/admin/return-receipt-pos/${id}`),
  create: (data) => request('/admin/return-receipt-pos', { method: 'POST', body: JSON.stringify(data) }),
  update: (id, data) => request(`/admin/return-receipt-pos/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  updateStatus: (id, status) => request(`/admin/return-receipt-pos/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
  delete: (id) => request(`/admin/return-receipt-pos/${id}`, { method: 'DELETE' }),
  getNextCode: () => request('/admin/return-receipt-pos/next-code'),
}
