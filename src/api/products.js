import { request } from './client.js';

// ===== PRODUCTS =====
export const productAPI = {
  getAll: () => request('/products'),

  getById: (id) => request(`/products/${id}`),

  create: (formData) =>
    request('/products', { method: 'POST', body: formData }),

  update: (id, formData) =>
    request(`/products/${id}`, { method: 'PUT', body: formData }),

  delete: (id) =>
    request(`/products/${id}`, { method: 'DELETE' }),
}

// ===== ADMIN PRODUCTS (Stocks → Products) =====
// Full product CRUD against /api/admin/products (ROLE_ADMIN). ProductDto is the
// API contract: { id, code, barCode, name, nameKh, description, productGroup,
//   category, onHand, uom, basePrice, averageCost, standardCost, createDate,
//   country, supplier, partNumber, brand, onPo, onSo, availableStock, active,
//   serial, expiryDate, allowDiscount, tax, outOfStock, favorite, imageUrl,
//   createdAt, updatedAt }. Dates are ISO strings (yyyy-MM-dd), numbers may be
// null. Do not rename fields — the admin Add/Edit Products page depends on them.
export const adminProductAPI = {
  deleteMany: ids => request('/admin/products/bulk', { method: 'DELETE', body: JSON.stringify(ids) }),
  importStock: data => request('/admin/products/import-stock', { method: 'POST', body: JSON.stringify(data) }),
  getAll: () => request('/admin/products'),

  getById: (id) => request(`/admin/products/${id}`),

  create: (data) =>
    request('/admin/products', { method: 'POST', body: JSON.stringify(data) }),

  update: (id, data) =>
    request(`/admin/products/${id}`, { method: 'PUT', body: JSON.stringify(data) }),

  delete: (id) =>
    request(`/admin/products/${id}`, { method: 'DELETE' }),
}

// ===== ADMIN ATTRIBUTES (Stocks → Attribute) =====
// Full attribute CRUD against /api/admin/attributes (ROLE_ADMIN).
// AttributeDto is the API contract: { id, code, description, nameKh, type,
//   values, active, createdAt, updatedAt }. `code` may be sent
// blank/undefined on create — the backend auto-generates AT-0001, AT-0002…
// `description` is the required attribute name (e.g. "Color"); `values`
// holds the comma-separated allowed values ("Small, Medium, Large").
// Do not rename fields.
export const adminAttributeAPI = {
  getAll: () => request('/admin/attributes'),

  getById: (id) => request(`/admin/attributes/${id}`),

  create: (data) =>
    request('/admin/attributes', { method: 'POST', body: JSON.stringify(data) }),

  update: (id, data) =>
    request(`/admin/attributes/${id}`, { method: 'PUT', body: JSON.stringify(data) }),

  delete: (id) =>
    request(`/admin/attributes/${id}`, { method: 'DELETE' }),
}

// ===== STOCKS TOOLS: PRODUCT SCALE / PLU (Stocks → Product Scale) =====
export const adminProductScaleAPI = {
  getAll: (productId) => {
    const qs = productId ? `?productId=${encodeURIComponent(productId)}` : ''
    return request(`/admin/stocks/scales${qs}`)
  },
  create: (data) => request('/admin/stocks/scales', { method: 'POST', body: JSON.stringify(data) }),
  update: (id, data) => request(`/admin/stocks/scales/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  delete: (id) => request(`/admin/stocks/scales/${id}`, { method: 'DELETE' }),
}

// ===== STOCKS TOOLS: PRICE HISTORY (Stocks → Products Prices) =====
export const adminPriceHistoryAPI = {
  getAll: (productId) => {
    const qs = productId ? `?productId=${encodeURIComponent(productId)}` : ''
    return request(`/admin/stocks/price-history${qs}`)
  },
  create: (data) => request('/admin/stocks/price-history', { method: 'POST', body: JSON.stringify(data) }),
  update: (id, data) => request(`/admin/stocks/price-history/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  delete: (id) => request(`/admin/stocks/price-history/${id}`, { method: 'DELETE' }),
}

// ===== STOCKS TOOLS: COST CHANGE LOGS (Stocks → Cost Change) =====
export const adminCostChangeLogAPI = {
  getAll: (productId) => {
    const qs = productId ? `?productId=${encodeURIComponent(productId)}` : ''
    return request(`/admin/stocks/cost-change-logs${qs}`)
  },
  create: (data) => request('/admin/stocks/cost-change-logs', { method: 'POST', body: JSON.stringify(data) }),
  update: (id, data) => request(`/admin/stocks/cost-change-logs/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  delete: (id) => request(`/admin/stocks/cost-change-logs/${id}`, { method: 'DELETE' }),
}

// ===== STOCKS TOOLS: ATTRIBUTE CHANGE LOGS (Stocks → Change Attribute) =====
export const adminAttributeChangeLogAPI = {
  getAll: (productId) => {
    const qs = productId ? `?productId=${encodeURIComponent(productId)}` : ''
    return request(`/admin/stocks/attribute-change-logs${qs}`)
  },
  create: (data) => request('/admin/stocks/attribute-change-logs', { method: 'POST', body: JSON.stringify(data) }),
  update: (id, data) => request(`/admin/stocks/attribute-change-logs/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  delete: (id) => request(`/admin/stocks/attribute-change-logs/${id}`, { method: 'DELETE' }),
}

// ===== STOCKS TOOLS: PRODUCT SUPPLIER LINKS (Stocks → Products Supplier) =====
export const adminProductSupplierLinkAPI = {
  getAll: (productId) => {
    const qs = productId ? `?productId=${encodeURIComponent(productId)}` : ''
    return request(`/admin/stocks/supplier-links${qs}`)
  },
  create: (data) => request('/admin/stocks/supplier-links', { method: 'POST', body: JSON.stringify(data) }),
  update: (id, data) => request(`/admin/stocks/supplier-links/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  delete: (id) => request(`/admin/stocks/supplier-links/${id}`, { method: 'DELETE' }),
}

// ===== STOCKS TOOLS: SERIAL / BATCH NUMBERS (Stocks → Serial Information) =====
export const adminSerialNumberAPI = {
  getAll: (productId) => {
    const qs = productId ? `?productId=${encodeURIComponent(productId)}` : ''
    return request(`/admin/stocks/serials${qs}`)
  },
  create: (data) => request('/admin/stocks/serials', { method: 'POST', body: JSON.stringify(data) }),
  update: (id, data) => request(`/admin/stocks/serials/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  delete: (id) => request(`/admin/stocks/serials/${id}`, { method: 'DELETE' }),
}
