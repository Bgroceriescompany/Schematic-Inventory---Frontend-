import { request } from '../client.js';

// ===== ADMIN PRODUCTS (Stocks → Products) =====
// Full product CRUD against /api/admin/products (ROLE_ADMIN). ProductDto is the
// API contract: { id, code, barCode, name, nameKh, description, productGroup,
//   category, onHand, uom, basePrice, averageCost, standardCost, createDate,
//   country, supplier, partNumber, brand, onPo, onSo, availableStock, active,
//   serial, expiryDate, allowDiscount, tax, outOfStock, favorite, imageUrl,
//   createdAt, updatedAt }. Dates are ISO strings (yyyy-MM-dd), numbers may be
// null. Do not rename fields — the admin Add/Edit Products page depends on them.
export const adminProductAPI = {
  getAll: () => request('/admin/products'),

  getById: (id) => request(`/admin/products/${id}`),

  create: (data) =>
    request('/admin/products', { method: 'POST', body: JSON.stringify(data) }),

  update: (id, data) =>
    request(`/admin/products/${id}`, { method: 'PUT', body: JSON.stringify(data) }),

  delete: (id) =>
    request(`/admin/products/${id}`, { method: 'DELETE' }),
}
