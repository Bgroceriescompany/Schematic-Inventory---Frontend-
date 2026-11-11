import { request } from '../client.js';

// ===== ADMIN BRANDS (Stocks → Brands) =====
// Full brand CRUD against /api/admin/brands (ROLE_ADMIN).
// BrandDto is the API contract: { id, code, description, nameKh, active,
//   createdAt, updatedAt }. `code` may be sent blank/undefined on create —
// the backend auto-generates BR-0001, BR-0002… Do not rename fields.
export const adminBrandAPI = {
  getAll: () => request('/admin/brands'),

  getById: (id) => request(`/admin/brands/${id}`),

  create: (data) =>
    request('/admin/brands', { method: 'POST', body: JSON.stringify(data) }),

  update: (id, data) =>
    request(`/admin/brands/${id}`, { method: 'PUT', body: JSON.stringify(data) }),

  delete: (id) =>
    request(`/admin/brands/${id}`, { method: 'DELETE' }),
}
