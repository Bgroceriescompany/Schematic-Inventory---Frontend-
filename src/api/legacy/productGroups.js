import { request } from '../client.js';

// ===== ADMIN PRODUCT GROUPS (Stocks → Groups) =====
// Full product-group CRUD against /api/admin/product-groups (ROLE_ADMIN).
// ProductGroupDto is the API contract: { id, code, name, nameKh, active,
//   favorite, createdAt, updatedAt }. `code` may be sent blank/undefined on
// create — the backend auto-generates PG-0001, PG-0002… Do not rename fields.
export const adminProductGroupAPI = {
  getAll: () => request('/admin/product-groups'),

  getById: (id) => request(`/admin/product-groups/${id}`),

  create: (data) =>
    request('/admin/product-groups', { method: 'POST', body: JSON.stringify(data) }),

  update: (id, data) =>
    request(`/admin/product-groups/${id}`, { method: 'PUT', body: JSON.stringify(data) }),

  delete: (id) =>
    request(`/admin/product-groups/${id}`, { method: 'DELETE' }),
}
