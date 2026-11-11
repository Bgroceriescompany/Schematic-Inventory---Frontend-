import { request } from '../client.js';

// ===== ADMIN UNITS OF MEASURE (Stocks → Unit of Measure) =====
// Full unit CRUD against /api/admin/unit-of-measures (ROLE_ADMIN).
// UnitOfMeasureDto is the API contract: { id, code, description, nameKh,
//   factor, active, createdAt, updatedAt }. `code` may be sent
// blank/undefined on create — the backend auto-generates UN-0001, UN-0002…
// `factor` is the optional conversion factor relative to the base unit
// (e.g. kg = 1000). Do not rename fields.
export const adminUnitAPI = {
  getAll: () => request('/admin/unit-of-measures'),

  getById: (id) => request(`/admin/unit-of-measures/${id}`),

  create: (data) =>
    request('/admin/unit-of-measures', { method: 'POST', body: JSON.stringify(data) }),

  update: (id, data) =>
    request(`/admin/unit-of-measures/${id}`, { method: 'PUT', body: JSON.stringify(data) }),

  delete: (id) =>
    request(`/admin/unit-of-measures/${id}`, { method: 'DELETE' }),
}
