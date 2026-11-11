import { request } from '../client.js';

// ===== ADMIN CATEGORIES (Stocks → Categories) =====
// Full category CRUD against /api/admin/categories (ROLE_ADMIN).
// CategoryDto is the API contract: { id, code, description, nameKh, active,
//   createdAt, updatedAt }. `code` may be sent blank/undefined on create —
// the backend auto-generates CT-0001, CT-0002… Do not rename fields.
export const adminCategoryAPI = {
  getAll: (params) => {
    let qs = ''
    if (typeof params === 'string') {
      qs = `?type=${encodeURIComponent(params)}`
    } else if (params && typeof params === 'object') {
      const sp = new URLSearchParams()
      if (params.type) sp.set('type', params.type)
      if (params.categoryType) sp.set('type', params.categoryType)
      if (params.activeOnly !== undefined) sp.set('activeOnly', params.activeOnly)
      qs = sp.toString() ? `?${sp.toString()}` : ''
    }
    return request(`/admin/categories${qs}`)
  },

  getById: (id) => request(`/admin/categories/${id}`),

  create: (data) =>
    request('/admin/categories', { method: 'POST', body: JSON.stringify(data) }),

  update: (id, data) =>
    request(`/admin/categories/${id}`, { method: 'PUT', body: JSON.stringify(data) }),

  delete: (id) =>
    request(`/admin/categories/${id}`, { method: 'DELETE' }),
}
