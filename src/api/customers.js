import { request } from './client.js';

// ===== ADMIN CUSTOMERS (Sale Dashboard → Customers) =====
// Full customer CRUD against /api/admin/customers (ROLE_ADMIN).
// CustomerDto is the API contract: { id, code, customerName, secondLanguage,
//   customerGroup, saleEmployee, taxNo, paymentTerm, termsAndCondition,
//   priceBook, quoteTemplate, soTemplate, invoiceTemplate, doTemplate,
//   allowCredit, creditLimit, currentBalance, creditDeposit, balance,
//   contactFirstName, contactLastName, contactGender, contactDob,
//   contactPhone, contactMobile, contactEmail, contactWebsite,
//   addressDescription, addressSecondLanguage, addressLine1, addressLine2,
//   addressCity, addressState, addressCountry, addressPhone, addressPhoneExt,
//   addressFax, addressFaxExt, addressEmail, addressWebsite,
//   active, createdAt, updatedAt }.
// `code` may be sent blank/undefined on create — the backend auto-generates
// CU-0001, CU-0002… Do not rename fields.
export const adminCustomerAPI = {
  getAll: () => request('/admin/customers'),

  getById: (id) => request(`/admin/customers/${id}`),

  create: (data) =>
    request('/admin/customers', { method: 'POST', body: JSON.stringify(data) }),

  update: (id, data) =>
    request(`/admin/customers/${id}`, { method: 'PUT', body: JSON.stringify(data) }),

  delete: (id) =>
    request(`/admin/customers/${id}`, { method: 'DELETE' }),
}

// ===== TEAM MEMBERS =====
// Contract: ApiResponse { success, message, data }. MemberDto is one combined object:
// { id, memberCode, fullName, position, rank, department, category,
//   detail: { phoneNumber, email, address, dateOfBirth, gender,
//             emergencyContact, startDate, note } } — id is present on responses,
// absent when creating. Dates are ISO strings (yyyy-MM-dd).
export const memberAPI = {
  // Optional exact-match filters { department, category } are sent as query params.
  getAll: (filters = {}) => {
    const params = new URLSearchParams()
    if (filters.department) params.set('department', filters.department)
    if (filters.category) params.set('category', filters.category)
    const qs = params.toString()
    return request(qs ? `/members?${qs}` : '/members')
  },

  getById: (id) => request(`/members/${id}`),

  create: (data) =>
    request('/members', { method: 'POST', body: JSON.stringify(data) }),

  update: (id, data) =>
    request(`/members/${id}`, { method: 'PUT', body: JSON.stringify(data) }),

  delete: (id) =>
    request(`/members/${id}`, { method: 'DELETE' }),
}

// ===== ADMIN CUSTOMER GROUPS (Sale Dashboard → Customer Groups) =====
export const adminCustomerGroupAPI = {
  getAll: (search) => {
    const qs = search ? `?search=${encodeURIComponent(search)}` : ''
    return request(`/admin/customer-groups${qs}`)
  },
  getById: (id) => request(`/admin/customer-groups/${id}`),
  create: (data) => request('/admin/customer-groups', { method: 'POST', body: JSON.stringify(data) }),
  update: (id, data) => request(`/admin/customer-groups/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  delete: (id) => request(`/admin/customer-groups/${id}`, { method: 'DELETE' }),
}
