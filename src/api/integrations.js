import { request } from './client.js';

// ===== MAIL CONFIGURATION / EMAIL API =====
export const mailConfigAPI = {
  getAll: (params = {}) => {
    const query = new URLSearchParams()
    if (params.search) query.append('search', params.search)
    if (params.searchBy) query.append('searchBy', params.searchBy)
    if (params.status && params.status !== 'ALL' && params.status !== 'All') query.append('status', params.status)
    const qs = query.toString()
    return request(`/admin/mail-configurations${qs ? `?${qs}` : ''}`)
  },
  getById: (id) => request(`/admin/mail-configurations/${id}`),
  create: (data) => request('/admin/mail-configurations', { method: 'POST', body: JSON.stringify(data) }),
  update: (id, data) => request(`/admin/mail-configurations/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  delete: (id) => request(`/admin/mail-configurations/${id}`, { method: 'DELETE' }),
  getNextCode: () => request('/admin/mail-configurations/next-code'),
  toggleStatus: (id, active) =>
    request(`/admin/mail-configurations/${id}/status`, { method: 'PATCH', body: JSON.stringify({ active }) }),
}

// ===== PAYMENT GATEWAY API =====
export const paymentGatewayAPI = {
  getAll: (params = {}) => {
    const query = new URLSearchParams()
    if (params.search) query.append('search', params.search)
    if (params.searchBy) query.append('searchBy', params.searchBy)
    if (params.status && params.status !== 'ALL' && params.status !== 'All') query.append('status', params.status)
    const qs = query.toString()
    return request(`/admin/payment-gateways${qs ? `?${qs}` : ''}`)
  },
  getById: (id) => request(`/admin/payment-gateways/${id}`),
  create: (data) => request('/admin/payment-gateways', { method: 'POST', body: JSON.stringify(data) }),
  update: (id, data) => request(`/admin/payment-gateways/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  delete: (id) => request(`/admin/payment-gateways/${id}`, { method: 'DELETE' }),
  getNextCode: () => request('/admin/payment-gateways/next-code'),
  toggleStatus: (id, active) =>
    request(`/admin/payment-gateways/${id}/status`, { method: 'PATCH', body: JSON.stringify({ active }) }),
}

// ===== TEMPLATE API =====
export const templateAPI = {
  getAll: (params = {}) => {
    const query = new URLSearchParams()
    if (params.search) query.append('search', params.search)
    if (params.searchBy) query.append('searchBy', params.searchBy)
    const qs = query.toString()
    return request(`/admin/templates${qs ? `?${qs}` : ''}`)
  },
  getById: (id) => request(`/admin/templates/${id}`),
  create: (data) => request('/admin/templates', { method: 'POST', body: JSON.stringify(data) }),
  update: (id, data) => request(`/admin/templates/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  delete: (id) => request(`/admin/templates/${id}`, { method: 'DELETE' }),
  getNextCode: () => request('/admin/templates/next-code'),
}

// ===== API KEY API =====
export const apiKeyAPI = {
  getAll: (params = {}) => {
    const query = new URLSearchParams()
    if (params.search) query.append('search', params.search)
    if (params.searchBy) query.append('searchBy', params.searchBy)
    const qs = query.toString()
    return request(`/admin/api-keys${qs ? `?${qs}` : ''}`)
  },
  getById: (id) => request(`/admin/api-keys/${id}`),
  create: (data) => request('/admin/api-keys', { method: 'POST', body: JSON.stringify(data) }),
  update: (id, data) => request(`/admin/api-keys/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  delete: (id) => request(`/admin/api-keys/${id}`, { method: 'DELETE' }),
  generateKey: () => request('/admin/api-keys/generate'),
  toggleStatus: (id, active) =>
    request(`/admin/api-keys/${id}`, { method: 'PUT', body: JSON.stringify({ active }) }),
}

// ===== STATION INFO API =====
export const stationAPI = {
  getAll: (params = {}) => {
    const query = new URLSearchParams()
    if (params.search) query.append('search', params.search)
    if (params.searchBy) query.append('searchBy', params.searchBy)
    if (params.outlet && params.outlet !== 'All' && params.outlet !== 'ALL' && params.outlet !== 'Any') {
      query.append('outlet', params.outlet)
    }
    const qs = query.toString()
    return request(`/admin/stations${qs ? `?${qs}` : ''}`)
  },
  getById: (id) => request(`/admin/stations/${id}`),
  create: (data) => request('/admin/stations', { method: 'POST', body: JSON.stringify(data) }),
  update: (id, data) => request(`/admin/stations/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  delete: (id) => request(`/admin/stations/${id}`, { method: 'DELETE' }),
  getNextCode: () => request('/admin/stations/next-code'),
  toggleStatus: (id, active) =>
    request(`/admin/stations/${id}`, { method: 'PUT', body: JSON.stringify({ active }) }),
}

// ===== SYNC NOTIFICATION API =====
export const syncNotificationAPI = {
  getConfig: () => request('/admin/sync-notifications'),
  updateOptions: (options) =>
    request('/admin/sync-notifications/options', {
      method: 'PUT',
      body: JSON.stringify(options),
    }),
  addUser: (entityType, user) =>
    request(`/admin/sync-notifications/${entityType}/users`, {
      method: 'POST',
      body: JSON.stringify(user),
    }),
  removeUser: (entityType, usernameOrId) =>
    request(`/admin/sync-notifications/${entityType}/users/${usernameOrId}`, {
      method: 'DELETE',
    }),
}

// ===== COMMUNICATION (TELEGRAM) API =====
export const communicationAPI = {
  getTelegramConfig: () => request('/admin/communication/telegram'),
  updateBotApiKey: (botApiKey) =>
    request('/admin/communication/telegram', {
      method: 'PUT',
      body: JSON.stringify({ botApiKey }),
    }),
  requestModuleGroupKey: () =>
    request('/admin/communication/telegram/request-key', {
      method: 'POST',
    }),
}

// ===== INVOICE FORMAT & SEQUENCE BUILDER API =====
export const invoiceFormatAPI = {
  get: () => request('/admin/integration/invoice-format'),
  save: (data) =>
    request('/admin/integration/invoice-format', {
      method: 'PUT',
      body: JSON.stringify(data),
    }),
}

// ===== DUAL DISPLAY API =====
export const dualDisplayAPI = {
  getConfig: () => request('/admin/integration/dual-display'),
  getSlides: (mode, warehouse) => {
    const query = new URLSearchParams()
    if (mode) query.append('mode', mode)
    if (warehouse) query.append('warehouse', warehouse)
    const qs = query.toString()
    return request(`/admin/integration/dual-display/slides${qs ? `?${qs}` : ''}`)
  },
  addSlide: (slide) =>
    request('/admin/integration/dual-display/slides', {
      method: 'POST',
      body: JSON.stringify(slide),
    }),
  deleteSlide: (id) =>
    request(`/admin/integration/dual-display/slides/${id}`, {
      method: 'DELETE',
    }),
  updateSettings: (dualByCompany) =>
    request('/admin/integration/dual-display/settings', {
      method: 'PUT',
      body: JSON.stringify({ dualByCompany }),
    }),
}
