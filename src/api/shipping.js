import { request } from './client.js';

// Admin Shipments API
export const adminShipmentAPI = {
  getAll: (params = {}) => {
    const qs = new URLSearchParams()
    if (params.search) qs.set('search', params.search)
    if (params.searchBy) qs.set('searchBy', params.searchBy)
    if (params.status && params.status !== 'ALL') qs.set('status', params.status)
    if (params.outlet && params.outlet !== 'ALL') qs.set('outlet', params.outlet)
    if (params.startDate) qs.set('startDate', params.startDate)
    if (params.endDate) qs.set('endDate', params.endDate)
    const qStr = qs.toString()
    return request(qStr ? `/admin/shipments?${qStr}` : '/admin/shipments')
  },
  getById: (id) => request(`/admin/shipments/${id}`),
  create: (data) => request('/admin/shipments', { method: 'POST', body: JSON.stringify(data) }),
  update: (id, data) => request(`/admin/shipments/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  delete: (id) => request(`/admin/shipments/${id}`, { method: 'DELETE' }),
  getNextCode: () => request('/admin/shipments/next-code'),
}

// Admin Return Shipments API
export const adminReturnShipmentAPI = {
  getAll: (params = {}) => {
    const qs = new URLSearchParams()
    if (params.search) qs.set('search', params.search)
    if (params.searchBy) qs.set('searchBy', params.searchBy)
    if (params.status && params.status !== 'ALL') qs.set('status', params.status)
    if (params.outlet && params.outlet !== 'ALL') qs.set('outlet', params.outlet)
    if (params.startDate) qs.set('startDate', params.startDate)
    if (params.endDate) qs.set('endDate', params.endDate)
    const qStr = qs.toString()
    return request(qStr ? `/admin/return-shipments?${qStr}` : '/admin/return-shipments')
  },
  getById: (id) => request(`/admin/return-shipments/${id}`),
  create: (data) => request('/admin/return-shipments', { method: 'POST', body: JSON.stringify(data) }),
  update: (id, data) => request(`/admin/return-shipments/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  delete: (id) => request(`/admin/return-shipments/${id}`, { method: 'DELETE' }),
  getNextCode: () => request('/admin/return-shipments/next-code'),
}

// Admin Shipment Tariff API (Freight Management Hub)
export const adminShipmentTariffAPI = {
  getAll: (params = {}) => {
    const qs = new URLSearchParams()
    if (params.search) qs.set('search', params.search)
    if (params.searchBy && params.searchBy !== 'any') qs.set('searchBy', params.searchBy)
    if (params.status && params.status !== 'ALL' && params.status !== 'all') qs.set('status', params.status)
    const qStr = qs.toString()
    return request(qStr ? `/admin/shipment-tariffs?${qStr}` : '/admin/shipment-tariffs')
  },
  getById: (id) => request(`/admin/shipment-tariffs/${id}`),
  create: (data) => request('/admin/shipment-tariffs', { method: 'POST', body: JSON.stringify(data) }),
  update: (id, data) => request(`/admin/shipment-tariffs/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  updateStatus: (id, active) => request(`/admin/shipment-tariffs/${id}/status`, { method: 'PATCH', body: JSON.stringify({ active }) }),
  delete: (id) => request(`/admin/shipment-tariffs/${id}`, { method: 'DELETE' }),
  getNextCode: () => request('/admin/shipment-tariffs/next-code'),
}

// Admin Shipment Method API (Freight Management Hub)
export const adminShipmentMethodAPI = {
  getAll: (params = {}) => {
    const qs = new URLSearchParams()
    if (params.search) qs.set('search', params.search)
    if (params.searchBy && params.searchBy !== 'any') qs.set('searchBy', params.searchBy)
    if (params.status && params.status !== 'ALL' && params.status !== 'all') qs.set('status', params.status)
    const qStr = qs.toString()
    return request(qStr ? `/admin/shipment-methods?${qStr}` : '/admin/shipment-methods')
  },
  getById: (id) => request(`/admin/shipment-methods/${id}`),
  create: (data) => request('/admin/shipment-methods', { method: 'POST', body: JSON.stringify(data) }),
  update: (id, data) => request(`/admin/shipment-methods/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  updateStatus: (id, active) => request(`/admin/shipment-methods/${id}/status`, { method: 'PATCH', body: JSON.stringify({ active }) }),
  delete: (id) => request(`/admin/shipment-methods/${id}`, { method: 'DELETE' }),
  getNextCode: () => request('/admin/shipment-methods/next-code'),
}
