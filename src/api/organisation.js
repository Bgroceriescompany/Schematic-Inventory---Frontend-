import { request } from './client.js';

// ===== ADMIN EMPLOYEES (Employee Directory & Management) =====
export const adminEmployeeAPI = {
  getAll: (params = {}) => {
    const qs = new URLSearchParams()
    if (params.search) qs.set('search', params.search)
    if (params.searchBy && params.searchBy !== 'Any' && params.searchBy !== 'any') qs.set('searchBy', params.searchBy)
    if (params.status && params.status !== 'All' && params.status !== 'ALL' && params.status !== 'Any') qs.set('status', params.status)
    if (params.department && params.department !== 'All' && params.department !== 'ALL') qs.set('department', params.department)
    const qStr = qs.toString()
    return request(qStr ? `/admin/employees?${qStr}` : '/admin/employees')
  },

  getById: (id) => request(`/admin/employees/${id}`),

  create: (data) =>
    request('/admin/employees', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  update: (id, data) =>
    request(`/admin/employees/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),

  updateStatus: (id, active) =>
    request(`/admin/employees/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ active }),
    }),

  delete: (id) =>
    request(`/admin/employees/${id}`, {
      method: 'DELETE',
    }),

  getNextCode: () => request('/admin/employees/next-code'),

  verifyContact: (data) =>
    request('/admin/employees/verify', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
}

// ===== ADMIN OFFICES (Employee Hub → Office) =====
export const adminOfficeAPI = {
  getAll: (params = {}) => {
    const qs = new URLSearchParams()
    if (params.search) qs.set('search', params.search)
    if (params.searchBy && params.searchBy !== 'Any' && params.searchBy !== 'any') qs.set('searchBy', params.searchBy)
    if (params.status && params.status !== 'All' && params.status !== 'ALL' && params.status !== 'Any') qs.set('status', params.status)
    const qStr = qs.toString()
    return request(qStr ? `/admin/offices?${qStr}` : '/admin/offices')
  },

  getById: (id) => request(`/admin/offices/${id}`),

  create: (data) =>
    request('/admin/offices', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  update: (id, data) =>
    request(`/admin/offices/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),

  updateStatus: (id, active) =>
    request(`/admin/offices/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ active }),
    }),

  delete: (id) =>
    request(`/admin/offices/${id}`, {
      method: 'DELETE',
    }),

  getNextCode: () => request('/admin/offices/next-code'),
}

// ===== ADMIN DEPARTMENTS (Employee Hub → Department) =====
export const adminDepartmentAPI = {
  getAll: (params = {}) => {
    const qs = new URLSearchParams()
    if (params.search) qs.set('search', params.search)
    if (params.searchBy && params.searchBy !== 'Any' && params.searchBy !== 'any') qs.set('searchBy', params.searchBy)
    if (params.status && params.status !== 'All' && params.status !== 'ALL' && params.status !== 'Any') qs.set('status', params.status)
    const qStr = qs.toString()
    return request(qStr ? `/admin/departments?${qStr}` : '/admin/departments')
  },

  getById: (id) => request(`/admin/departments/${id}`),

  create: (data) =>
    request('/admin/departments', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  update: (id, data) =>
    request(`/admin/departments/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),

  updateStatus: (id, active) =>
    request(`/admin/departments/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ active }),
    }),

  delete: (id) =>
    request(`/admin/departments/${id}`, {
      method: 'DELETE',
    }),

  getNextCode: () => request('/admin/departments/next-code'),
}

// ===== ADMIN SECTIONS (Employee Hub → Section) =====
export const adminSectionAPI = {
  getAll: (params = {}) => {
    const qs = new URLSearchParams()
    if (params.search) qs.set('search', params.search)
    if (params.searchBy && params.searchBy !== 'Any' && params.searchBy !== 'any') qs.set('searchBy', params.searchBy)
    if (params.status && params.status !== 'All' && params.status !== 'ALL' && params.status !== 'Any') qs.set('status', params.status)
    const qStr = qs.toString()
    return request(qStr ? `/admin/sections?${qStr}` : '/admin/sections')
  },

  getById: (id) => request(`/admin/sections/${id}`),

  create: (data) =>
    request('/admin/sections', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  update: (id, data) =>
    request(`/admin/sections/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),

  updateStatus: (id, active) =>
    request(`/admin/sections/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ active }),
    }),

  delete: (id) =>
    request(`/admin/sections/${id}`, {
      method: 'DELETE',
    }),

  getNextCode: () => request('/admin/sections/next-code'),
}

// ===== ADMIN POSITIONS (Employee Hub → Position) =====
export const adminPositionAPI = {
  getAll: (params = {}) => {
    const qs = new URLSearchParams()
    if (params.search) qs.set('search', params.search)
    if (params.searchBy && params.searchBy !== 'Any' && params.searchBy !== 'any') qs.set('searchBy', params.searchBy)
    if (params.status && params.status !== 'All' && params.status !== 'ALL' && params.status !== 'Any') qs.set('status', params.status)
    if (params.department && params.department !== 'All' && params.department !== 'ALL') qs.set('department', params.department)
    if (params.level && params.level !== 'All' && params.level !== 'ALL') qs.set('level', params.level)
    const qStr = qs.toString()
    return request(qStr ? `/admin/positions?${qStr}` : '/admin/positions')
  },

  getById: (id) => request(`/admin/positions/${id}`),

  create: (data) =>
    request('/admin/positions', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  update: (id, data) =>
    request(`/admin/positions/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),

  updateStatus: (id, active) =>
    request(`/admin/positions/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ active }),
    }),

  delete: (id) =>
    request(`/admin/positions/${id}`, {
      method: 'DELETE',
    }),

  getNextCode: () => request('/admin/positions/next-code'),
}

// ===== COMPANY SETTINGS API =====
export const companyAPI = {
  get: () => request('/company').catch(() => null),
  update: (data) => request('/company', { method: 'PUT', body: JSON.stringify(data) }).catch(() => null),
  checkBackend: async () => {
    try {
      const startTime = performance.now()
      const res = await fetch('/api/company', {
        headers: {
          'Content-Type': 'application/json',
          ...(localStorage.getItem('token') ? { Authorization: `Bearer ${localStorage.getItem('token')}` } : {}),
        },
      })
      const latency = Math.round(performance.now() - startTime)
      const data = await res.json().catch(() => null)
      return { ok: res.ok, status: res.status, statusText: res.statusText, latency, data }
    } catch (err) {
      return { ok: false, status: 0, statusText: 'Network Error', error: err.message }
    }
  },
}

// ===== OUTLET API =====
export const outletAPI = {
  getAll: (params = {}) => {
    const query = new URLSearchParams()
    if (params.search) query.append('search', params.search)
    if (params.searchBy) query.append('searchBy', params.searchBy)
    if (params.status && params.status !== 'ALL') query.append('status', params.status)
    const qs = query.toString()
    return request(`/admin/outlets${qs ? `?${qs}` : ''}`)
  },
  getById: (id) => request(`/admin/outlets/${id}`),
  create: (data) => request('/admin/outlets', { method: 'POST', body: JSON.stringify(data) }),
  update: (id, data) => request(`/admin/outlets/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  delete: (id) => request(`/admin/outlets/${id}`, { method: 'DELETE' }),
  getNextCode: () => request('/admin/outlets/next-code'),
  toggleStatus: (id, active) =>
    request(`/admin/outlets/${id}/status`, { method: 'PATCH', body: JSON.stringify({ active }) }),
}

// ===== LOCATION API =====
export const locationAPI = {
  getAll: (params = {}) => {
    const query = new URLSearchParams()
    if (params.search) query.append('search', params.search)
    if (params.searchBy) query.append('searchBy', params.searchBy)
    if (params.status && params.status !== 'ALL') query.append('status', params.status)
    if (params.outlet && params.outlet !== 'ALL' && params.outlet !== 'All') query.append('outlet', params.outlet)
    const qs = query.toString()
    return request(`/admin/locations${qs ? `?${qs}` : ''}`)
  },
  getById: (id) => request(`/admin/locations/${id}`),
  create: (data) => request('/admin/locations', { method: 'POST', body: JSON.stringify(data) }),
  update: (id, data) => request(`/admin/locations/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  delete: (id) => request(`/admin/locations/${id}`, { method: 'DELETE' }),
  getNextCode: () => request('/admin/locations/next-code'),
  toggleStatus: (id, active) =>
    request(`/admin/locations/${id}/status`, { method: 'PATCH', body: JSON.stringify({ active }) }),
}
