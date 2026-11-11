import { request } from './client.js';

// ===== ADMIN SUPPLIER GROUPS (Stocks → Suppliers Group) =====
// Full supplier-group CRUD against /api/admin/supplier-groups (ROLE_ADMIN).
// SupplierGroupDto is the API contract: { id, code, description, nameKh,
//   active, createdAt, updatedAt }. `code` may be sent blank/undefined on
// create — the backend auto-generates SG-0001, SG-0002… Do not rename fields.
export const adminSupplierGroupAPI = {
  getAll: () => request('/admin/supplier-groups'),

  getById: (id) => request(`/admin/supplier-groups/${id}`),

  create: (data) =>
    request('/admin/supplier-groups', { method: 'POST', body: JSON.stringify(data) }),

  update: (id, data) =>
    request(`/admin/supplier-groups/${id}`, { method: 'PUT', body: JSON.stringify(data) }),

  delete: (id) =>
    request(`/admin/supplier-groups/${id}`, { method: 'DELETE' }),
}

// ===== ADMIN SUPPLIERS (Stocks → Suppliers) =====
// Full supplier CRUD against /api/admin/suppliers (ROLE_ADMIN).
// SupplierDto is the API contract: { id, code, name, nameKh, supplierGroup,
//   taxNumber, paymentTerm, poTemplateName, shipmentMethod, purchasePerson,
//   termCondition, billTemplateName, currentBalance, debitDepositPaymentTerm,
//   contactFirstName, contactLastName, contactGender, contactDob,
//   contactPhone, contactMobile, contactEmail, contactWebsite,
//   addressDescription, addressNameKh, addressLine1, addressLine2,
//   addressCity, addressState, addressCountry, addressPhone,
//   addressPhoneExt, addressFax, addressFaxExt, addressEmail, addressWebsite,
//   active, createdAt, updatedAt }.
// `code` may be sent blank/undefined on create — the backend auto-generates
// SP-0001, SP-0002… `name` is the required field (not description). The
// dropdown-backed fields are free-text until dedicated tables exist; the
// contact*/address* columns hold the default Contact/Location row of the
// create form. Do not rename fields.
export const adminSupplierAPI = {
  getAll: () => request('/admin/suppliers'),

  getById: (id) => request(`/admin/suppliers/${id}`),

  create: (data) =>
    request('/admin/suppliers', { method: 'POST', body: JSON.stringify(data) }),

  update: (id, data) =>
    request(`/admin/suppliers/${id}`, { method: 'PUT', body: JSON.stringify(data) }),

  delete: (id) =>
    request(`/admin/suppliers/${id}`, { method: 'DELETE' }),
}
