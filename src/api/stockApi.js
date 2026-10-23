// ===== API CONFIG =====
// Backend runs on port 8081 (see B-backend/src/main/resources/application.yml).
// CORS is already open on the backend, so a full URL is fine.
const API_BASE = '/api'

async function request(path, options = {}) {
<<<<<<< HEAD
  const token = localStorage.getItem('store_mapping_token') || localStorage.getItem('token')
=======
  const token = localStorage.getItem('token') || localStorage.getItem('store_mapping_token')
>>>>>>> 44da3db26ead1f1006817e6ed1f5c02072001278
  const isValidToken = token && token !== 'offline-demo-token' && token !== 'null' && token !== 'undefined'
  const headers = {
    'Content-Type': 'application/json',
    ...(isValidToken ? { Authorization: `Bearer ${token}` } : {}),
    ...options.headers,
  }

  // Don't set Content-Type for FormData (file uploads)
  if (options.body instanceof FormData) {
    delete headers['Content-Type']
  }

  const res = await fetch(`${API_BASE}${path}`, { ...options, headers })
  if (!res.ok) {
    const err = await res.json().catch(() => ({ message: res.statusText }))

    // Handle session expiry on 401
<<<<<<< HEAD
    if (res.status === 401 && isValidToken && (localStorage.getItem('store_mapping_token') || localStorage.getItem('token')) === token) {
=======
    if (res.status === 401 && isValidToken) {
>>>>>>> 44da3db26ead1f1006817e6ed1f5c02072001278
      localStorage.removeItem('token')
      localStorage.removeItem('store_mapping_token')
      localStorage.removeItem('user')
      localStorage.setItem('isLoggedIn', 'false')
      localStorage.setItem('sessionExpired', 'true')
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('session_timeout'))
      }
      throw new Error(err?.message || 'Session expired. Please log in again.')
    }

    const error = new Error(err?.message || (res.status === 403 ? 'Access denied' : `Request failed with status ${res.status}`))
    // Backend errors put the payload in `data` (e.g. validation failures carry
    // { fieldName: message }) — attach it so forms can show exact reasons.
    error.data = err.data ?? null
    if (err.data && typeof err.data === 'object' && !Array.isArray(err.data)) {
      error.fields = err.data
    }
    // Validation failures carry { fieldName: message } details in `data` —
    // attach them so forms can highlight exactly which inputs are wrong.
    if (err.data && typeof err.data === 'object' && !Array.isArray(err.data)) {
      error.fields = err.data
    }
    throw error
  }
  return res.json()
}

// ===== AUTH =====
// Backend contract (B-backend AuthController): login by username / full name / email /
// telegram / facebook (identifier + password); OTP login and forgot-password are phone-based
// 3-step flows. Register requires phoneNumber (for contact) and username. All return
// ApiResponse { success, message, data }.
export const authAPI = {
  login: (identifier, password, outlet) =>
    request('/auth/login', { method: 'POST', body: JSON.stringify({ identifier, password, outlet }) }),

  // Live Outlets for Login
  getPublicOutlets: async () => {
    try {
      const res = await request('/auth/outlets')
      return res?.data || res
    } catch {
      try {
        const res2 = await request('/public/outlets')
        return res2?.data || res2
      } catch {
        const res3 = await request('/admin/outlets')
        return res3?.data || res3
      }
    }
  },

  // Check user outlet authorization (Admin vs Normal User)
  getUserOutletInfo: async (identifier) => {
    const q = encodeURIComponent(identifier || '')
    try {
      const res = await request(`/auth/user-outlet?identifier=${q}`)
      return res?.data || res
    } catch {
      try {
        const res2 = await request(`/public/auth/user-outlet?identifier=${q}`)
        return res2?.data || res2
      } catch (err) {
        return { exists: false, isAdmin: false, outlet: null }
      }
    }
  },

  // Social login / signup. With a token (provider-issued credential: Google ID token,
  // FB access token, Telegram auth JSON) the backend verifies it and links the real
  // account; without one it falls back to the legacy one-click demo account.
  socialLogin: (provider, token) =>
    request('/auth/social', {
      method: 'POST',
      body: JSON.stringify(token ? { provider, token } : { provider }),
    }),

  register: (data) =>
    request('/auth/register', { method: 'POST', body: JSON.stringify(data) }),

  // Login with OTP — step 1: send code, step 2: verify code
  sendLoginOtp: (phoneNumber) =>
    request('/auth/login/otp/send', { method: 'POST', body: JSON.stringify({ phoneNumber }) }),

  verifyLoginOtp: (phoneNumber, otp) =>
    request('/auth/login/otp/verify', { method: 'POST', body: JSON.stringify({ phoneNumber, otp }) }),

  // Forgot password (email) — step 1: send code, step 2: verify code, step 3: reset.
  // The email flow has no resetToken; verify just confirms the OTP and reset uses
  // email + newPassword directly (backend PasswordResetController).
  sendForgotPasswordOtp: (email) =>
    request('/auth/forgot-password', { method: 'POST', body: JSON.stringify({ email }) }),

  verifyForgotPasswordOtp: (email, otp) =>
    request('/auth/verify-otp', { method: 'POST', body: JSON.stringify({ email, otp }) }),

  resetPassword: (email, newPassword) =>
    request('/auth/reset-password', { method: 'POST', body: JSON.stringify({ email, newPassword }) }),

  // Logout: evict the token from the backend activity store
  logout: (token) =>
    fetch(`${API_BASE}/auth/logout`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    }).catch(() => { }),
}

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
  getAll: () => request('/admin/products'),

  getById: (id) => request(`/admin/products/${id}`),

  create: (data) =>
    request('/admin/products', { method: 'POST', body: JSON.stringify(data) }),

  update: (id, data) =>
    request(`/admin/products/${id}`, { method: 'PUT', body: JSON.stringify(data) }),

  delete: (id) =>
    request(`/admin/products/${id}`, { method: 'DELETE' }),
}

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

// ===== JOBS =====
// Admin job CRUD (ROLE_ADMIN; request() auto-attaches the Bearer token).
// JobDto: { id, title, department, location, type, salary, description,
//           requirements, benefits, createdAt } — field names are the API contract.
export const jobAPI = {
  getAll: () => request('/admin/jobs'),

  getById: (id) => request(`/admin/jobs/${id}`),

  create: (data) =>
    request('/admin/jobs', { method: 'POST', body: JSON.stringify(data) }),

  update: (id, data) =>
    request(`/admin/jobs/${id}`, { method: 'PUT', body: JSON.stringify(data) }),

  delete: (id) =>
    request(`/admin/jobs/${id}`, { method: 'DELETE' }),

  // Public application (permitAll). Resume is sent as base64 TEXT + filename +
  // content type (no multipart): { jobId, fullName, email, phone, linkedinUrl,
  //   coverLetter, resumeName, resumeData, resumeContentType }
  applyJob: (data) =>
    request(`/public/jobs/${data.jobId}/apply`, { method: 'POST', body: JSON.stringify(data) }),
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

// ===== PUBLIC (no auth) =====
// Public team directory for the "Meet Our Team" page — display-safe fields only.
export const publicAPI = {
  getMembers: () => request('/public/members'),

  // Public career listings (permitAll). Same JobDto shape as the admin list.
  getJobs: () => request('/public/jobs'),

  getJobById: (id) => request(`/public/jobs/${id}`),
}

// ===== APPLICATIONS =====
// Admin applications report (ROLE_ADMIN). Response item:
// { id, jobId, jobTitle, fullName, email, phone, linkedinUrl, coverLetter,
//   resumeName, resumeContentType, status, createdAt }
export const applicationAPI = {
  getAll: () => request('/admin/applications'),

  getById: (id) => request(`/admin/applications/${id}`),

  // Status workflow: NEW | REVIEWED | ACCEPTED | REJECTED.
  updateStatus: (id, status) =>
    request(`/admin/applications/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),

  delete: (id) =>
    request(`/admin/applications/${id}`, { method: 'DELETE' }),
}

// ===== USERS =====
// Admin management endpoints live under /api/admin/users (ROLE_ADMIN required).
// updateProfile is the signed-in user's own Account Details page (no admin role).
export const userAPI = {
  getAll: (params = {}) => {
    const query = new URLSearchParams()
    if (params.search) query.append('search', params.search)
    if (params.searchBy) query.append('searchBy', params.searchBy)
    if (params.status && params.status !== 'ALL') query.append('status', params.status)
    const qs = query.toString()
    return request(`/admin/users${qs ? `?${qs}` : ''}`)
  },

  getById: (id) => request(`/admin/users/${id}`),

  create: (data) =>
    request('/admin/users', { method: 'POST', body: JSON.stringify(data) }),

  update: (id, data) =>
    request(`/admin/users/${id}`, { method: 'PUT', body: JSON.stringify(data) }),

  delete: (id) =>
    request(`/admin/users/${id}`, { method: 'DELETE' }),

  toggleStatus: (id, enabled) =>
    request(`/admin/users/${id}/status`, { method: 'PATCH', body: JSON.stringify({ enabled }) }),

  // Update the signed-in user's own profile (Account Details page). Returns
  // AuthResponse { token, tokenType, user } — token re-issued in case the phone changed.
  updateProfile: (data) =>
    request('/users/me', { method: 'PUT', body: JSON.stringify(data) }),
}

// ===== ORDERS =====
export const orderAPI = {
  getAll: () => request('/orders'),

  getById: (id) => request(`/orders/${id}`),

  create: (data) =>
    request('/orders', { method: 'POST', body: JSON.stringify(data) }),

  updateStatus: (id, status) =>
    request(`/orders/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
}

// ===== DASHBOARD STATS =====
export const dashboardAPI = {
  getStats: () => request('/dashboard/stats'),
  getMetrics: () => request('/stock/dashboard-metrics'),
}

// ===== ADMIN RECEIVE DOCUMENTS (Stocks → Receive Products) =====
export const adminReceiveDocAPI = {
  getAll: () => request('/admin/receive-documents'),
  getById: (id) => request(`/admin/receive-documents/${id}`),
  create: (data) => request('/admin/receive-documents', { method: 'POST', body: JSON.stringify(data) }),
  delete: (id) => request(`/admin/receive-documents/${id}`, { method: 'DELETE' }),
}

// ===== ADMIN ISSUE DOCUMENTS (Stocks → Issue Products) =====
export const adminIssueDocAPI = {
  getAll: () => request('/admin/issue-documents'),
  getById: (id) => request(`/admin/issue-documents/${id}`),
  create: (data) => request('/admin/issue-documents', { method: 'POST', body: JSON.stringify(data) }),
  delete: (id) => request(`/admin/issue-documents/${id}`, { method: 'DELETE' }),
}

// ===== ADMIN ADJUSTMENT DOCUMENTS (Stocks → Adjustment Products) =====
export const adminAdjustmentDocAPI = {
  getAll: () => request('/admin/adjustment-documents'),
  getById: (id) => request(`/admin/adjustment-documents/${id}`),
  create: (data) => request('/admin/adjustment-documents', { method: 'POST', body: JSON.stringify(data) }),
  delete: (id) => request(`/admin/adjustment-documents/${id}`, { method: 'DELETE' }),
}

// ===== ADMIN STOCK DOCUMENTS (Unified / Fallback) =====
export const adminStockDocAPI = {
  getAll: (docType) => {
    if (docType === 'RECEIVE') return adminReceiveDocAPI.getAll()
    if (docType === 'ISSUE') return adminIssueDocAPI.getAll()
    if (docType === 'ADJUST') return adminAdjustmentDocAPI.getAll()
    const qs = docType ? `?docType=${encodeURIComponent(docType)}` : ''
    return request(`/admin/stock-documents${qs}`)
  },
  getByProduct: (productId) => request(`/admin/stock-documents/by-product/${productId}`),
  create: (data) => {
    if (data.docType === 'RECEIVE') return adminReceiveDocAPI.create(data)
    if (data.docType === 'ISSUE') return adminIssueDocAPI.create(data)
    if (data.docType === 'ADJUST') return adminAdjustmentDocAPI.create(data)
    return request('/admin/stock-documents', { method: 'POST', body: JSON.stringify(data) })
  },
  delete: (id) => request(`/admin/stock-documents/${id}`, { method: 'DELETE' }),
}

// ===== ADMIN TRANSFERS (Stocks → Request Transfer / Ship / Transfer Products) =====
export const adminTransferAPI = {
  getAll: (filters = {}) => {
    const params = new URLSearchParams()
    if (filters.docType) params.set('docType', filters.docType)
    if (filters.status) params.set('status', filters.status)
    const qs = params.toString()
    return request(qs ? `/admin/transfers?${qs}` : '/admin/transfers')
  },
  getById: (id) => request(`/admin/transfers/${id}`),
  create: (data) => request('/admin/transfers', { method: 'POST', body: JSON.stringify(data) }),
  updateStatus: (id, data) => request(`/admin/transfers/${id}/status`, { method: 'PUT', body: JSON.stringify(data) }),
  shipBulk: (data = {}) => request('/admin/transfers/ship-bulk', { method: 'POST', body: JSON.stringify(data) }),
  delete: (id) => request(`/admin/transfers/${id}`, { method: 'DELETE' }),
}

// ===== ACTIVITY & NOTIFICATION AUDIT LOGS =====
export const activityLogAPI = {
  getAll: (filters = {}) => {
    const params = new URLSearchParams()
    if (filters.keyword) params.set('keyword', filters.keyword)
    if (filters.entityType) params.set('entityType', filters.entityType)
    if (filters.actionType) params.set('actionType', filters.actionType)
    if (filters.userRole) params.set('userRole', filters.userRole)
    const qs = params.toString()
    return request(qs ? `/activity-logs?${qs}` : '/activity-logs')
  },
  getRecent: (limit = 20) => request(`/activity-logs/recent?limit=${limit}`),
  create: (data) => request('/activity-logs', { method: 'POST', body: JSON.stringify(data) }),
  delete: (id) => request(`/activity-logs/${id}`, { method: 'DELETE' }),
  clearAll: () => request('/activity-logs/clear', { method: 'DELETE' }),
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

// ===== ADMIN SALE INVOICES (Sale Dashboard → Sale Invoice) =====
export const adminSaleInvoiceAPI = {
  getAll: (params = {}) => {
    const qs = new URLSearchParams()
    if (params.search) qs.set('search', params.search)
    if (params.searchBy && params.searchBy !== 'any') qs.set('searchBy', params.searchBy)
    if (params.status && params.status !== 'all' && params.status !== 'ALL') qs.set('status', params.status)
    if (params.outlet && params.outlet !== 'all') qs.set('outlet', params.outlet)
    if (params.startDate) qs.set('startDate', params.startDate)
    if (params.endDate) qs.set('endDate', params.endDate)
    const qStr = qs.toString()
    return request(qStr ? `/admin/sale-invoices?${qStr}` : '/admin/sale-invoices')
  },
  getById: (id) => request(`/admin/sale-invoices/${id}`),
  getByCode: (code) => request(`/admin/sale-invoices/by-code/${encodeURIComponent(code)}`),
  create: (data) => request('/admin/sale-invoices', { method: 'POST', body: JSON.stringify(data) }),
  update: (id, data) => request(`/admin/sale-invoices/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  delete: (id) => request(`/admin/sale-invoices/${id}`, { method: 'DELETE' }),
  recordPayment: (id, paymentData) => request(`/admin/sale-invoices/${id}/payments`, { method: 'POST', body: JSON.stringify(paymentData) }),
  getNextCode: () => request('/admin/sale-invoices/next-code'),
  getStats: () => request('/admin/sale-invoices/stats'),
}

// Return Invoices Management API
export const adminReturnInvoiceAPI = {
  getAll: (params = {}) => {
    const qs = new URLSearchParams()
    if (params.search) qs.set('search', params.search)
    if (params.searchBy && params.searchBy !== 'any') qs.set('searchBy', params.searchBy)
    if (params.outlet && params.outlet !== 'all') qs.set('outlet', params.outlet)
    if (params.startDate) qs.set('startDate', params.startDate)
    if (params.endDate) qs.set('endDate', params.endDate)
    const qStr = qs.toString()
    return request(qStr ? `/admin/return-invoices?${qStr}` : '/admin/return-invoices')
  },
  getById: (id) => request(`/admin/return-invoices/${id}`),
  getByCode: (code) => request(`/admin/return-invoices/by-code/${encodeURIComponent(code)}`),
  create: (data) => request('/admin/return-invoices', { method: 'POST', body: JSON.stringify(data) }),
  update: (id, data) => request(`/admin/return-invoices/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  delete: (id) => request(`/admin/return-invoices/${id}`, { method: 'DELETE' }),
  getNextCode: () => request('/admin/return-invoices/next-code'),
}

// Sale Promotions Management API
export const adminSalePromotionAPI = {
  getAll: (params = {}) => {
    const qs = new URLSearchParams()
    if (params.search) qs.set('search', params.search)
    if (params.searchBy && params.searchBy !== 'any') qs.set('searchBy', params.searchBy)
    if (params.activeOnly !== undefined) qs.set('activeOnly', params.activeOnly)
    const qStr = qs.toString()
    return request(qStr ? `/admin/promotions?${qStr}` : '/admin/promotions')
  },
  getById: (id) => request(`/admin/promotions/${id}`),
  getByCode: (code) => request(`/admin/promotions/by-code/${encodeURIComponent(code)}`),
  create: (data) => request('/admin/promotions', { method: 'POST', body: JSON.stringify(data) }),
  update: (id, data) => request(`/admin/promotions/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  toggleActive: (id) => request(`/admin/promotions/${id}/toggle-active`, { method: 'PATCH' }),
  delete: (id) => request(`/admin/promotions/${id}`, { method: 'DELETE' }),
  getNextCode: () => request('/admin/promotions/next-code'),
}

// Quotation Management API
export const adminQuotationAPI = {
  getAll: (params = {}) => {
    const qs = new URLSearchParams()
    if (params.search) qs.set('search', params.search)
    if (params.searchBy && params.searchBy !== 'any') qs.set('searchBy', params.searchBy)
    if (params.status && params.status !== 'all' && params.status !== 'ALL') qs.set('status', params.status)
    if (params.outlet && params.outlet !== 'all') qs.set('outlet', params.outlet)
    if (params.customer) qs.set('customer', params.customer)
    if (params.salesperson) qs.set('salesperson', params.salesperson)
    if (params.startDate) qs.set('startDate', params.startDate)
    if (params.endDate) qs.set('endDate', params.endDate)
    const qStr = qs.toString()
    return request(qStr ? `/admin/quotations?${qStr}` : '/admin/quotations')
  },
  getById: (id) => request(`/admin/quotations/${id}`),
  getByCode: (code) => request(`/admin/quotations/by-code/${encodeURIComponent(code)}`),
  create: (data) => request('/admin/quotations', { method: 'POST', body: JSON.stringify(data) }),
  update: (id, data) => request(`/admin/quotations/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  updateStatus: (id, status) => request(`/admin/quotations/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
  delete: (id) => request(`/admin/quotations/${id}`, { method: 'DELETE' }),
  getNextCode: () => request('/admin/quotations/next-code'),
}

// Admin Sale Orders API
export const adminSaleOrderAPI = {
  getAll: (params = {}) => {
    const qs = new URLSearchParams()
    if (params.search) qs.set('search', params.search)
    if (params.searchBy) qs.set('searchBy', params.searchBy)
    if (params.status && params.status !== 'ALL') qs.set('status', params.status)
    if (params.outlet && params.outlet !== 'ALL') qs.set('outlet', params.outlet)
    if (params.startDate) qs.set('startDate', params.startDate)
    if (params.endDate) qs.set('endDate', params.endDate)
    const qStr = qs.toString()
    return request(qStr ? `/admin/sale-orders?${qStr}` : '/admin/sale-orders')
  },
  getById: (id) => request(`/admin/sale-orders/${id}`),
  create: (data) => request('/admin/sale-orders', { method: 'POST', body: JSON.stringify(data) }),
  update: (id, data) => request(`/admin/sale-orders/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  delete: (id) => request(`/admin/sale-orders/${id}`, { method: 'DELETE' }),
  getNextCode: () => request('/admin/sale-orders/next-code'),
}

// Admin Web Orders API
export const adminWebOrderAPI = {
  getAll: (params = {}) => {
    const qs = new URLSearchParams()
    if (params.search) qs.set('search', params.search)
    if (params.searchBy) qs.set('searchBy', params.searchBy)
    if (params.status && params.status !== 'ALL') qs.set('status', params.status)
    if (params.outlet && params.outlet !== 'ALL') qs.set('outlet', params.outlet)
    if (params.startDate) qs.set('startDate', params.startDate)
    if (params.endDate) qs.set('endDate', params.endDate)
    const qStr = qs.toString()
    return request(qStr ? `/admin/web-orders?${qStr}` : '/admin/web-orders')
  },
  getById: (id) => request(`/admin/web-orders/${id}`),
  create: (data) => request('/admin/web-orders', { method: 'POST', body: JSON.stringify(data) }),
  update: (id, data) => request(`/admin/web-orders/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  delete: (id) => request(`/admin/web-orders/${id}`, { method: 'DELETE' }),
  getNextCode: () => request('/admin/web-orders/next-code'),
}

// Admin Shipments API
export const adminShipmentAPI = {
  getAll: (params = {}) => {
    const qs = new URLSearchParams()
    if (params.search) qs.set('search', params.search)
    if (params.searchBy) qs.set('searchBy', params.searchBy)
    if (params.status && params.status !== 'ALL') qs.set('status', params.status)
    if (params.outlet && params.outlet !== 'ALL') qs.set('outlet', params.outlet)
    if (params.startDate) qs.set('startDate', params.startDate)
    if (params.endDate) qs.set('endDate', params.endDate)
    const qStr = qs.toString()
    return request(qStr ? `/admin/shipments?${qStr}` : '/admin/shipments')
  },
  getById: (id) => request(`/admin/shipments/${id}`),
  create: (data) => request('/admin/shipments', { method: 'POST', body: JSON.stringify(data) }),
  update: (id, data) => request(`/admin/shipments/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  delete: (id) => request(`/admin/shipments/${id}`, { method: 'DELETE' }),
  getNextCode: () => request('/admin/shipments/next-code'),
}

// Admin Return Shipments API
export const adminReturnShipmentAPI = {
  getAll: (params = {}) => {
    const qs = new URLSearchParams()
    if (params.search) qs.set('search', params.search)
    if (params.searchBy) qs.set('searchBy', params.searchBy)
    if (params.status && params.status !== 'ALL') qs.set('status', params.status)
    if (params.outlet && params.outlet !== 'ALL') qs.set('outlet', params.outlet)
    if (params.startDate) qs.set('startDate', params.startDate)
    if (params.endDate) qs.set('endDate', params.endDate)
    const qStr = qs.toString()
    return request(qStr ? `/admin/return-shipments?${qStr}` : '/admin/return-shipments')
  },
  getById: (id) => request(`/admin/return-shipments/${id}`),
  create: (data) => request('/admin/return-shipments', { method: 'POST', body: JSON.stringify(data) }),
  update: (id, data) => request(`/admin/return-shipments/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  delete: (id) => request(`/admin/return-shipments/${id}`, { method: 'DELETE' }),
  getNextCode: () => request('/admin/return-shipments/next-code'),
}
// Admin Consignments API
export const adminConsignmentAPI = {
  getAll: (params = {}) => {
    const qs = new URLSearchParams()
    if (params.search) qs.set('search', params.search)
    if (params.searchBy) qs.set('searchBy', params.searchBy)
    if (params.status && params.status !== 'ALL') qs.set('status', params.status)
    if (params.outlet && params.outlet !== 'ALL') qs.set('outlet', params.outlet)
    if (params.customer && params.customer !== 'ALL') qs.set('customer', params.customer)
    if (params.salesperson && params.salesperson !== 'ALL') qs.set('salesperson', params.salesperson)
    if (params.startDate) qs.set('startDate', params.startDate)
    if (params.endDate) qs.set('endDate', params.endDate)
    const qStr = qs.toString()
    return request(qStr ? `/admin/consignments?${qStr}` : '/admin/consignments')
  },
  getById: (id) => request(`/admin/consignments/${id}`),
  getByCode: (code) => request(`/admin/consignments/by-code/${code}`),
  create: (data) => request('/admin/consignments', { method: 'POST', body: JSON.stringify(data) }),
  update: (id, data) => request(`/admin/consignments/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  updateStatus: (id, status) => request(`/admin/consignments/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
  delete: (id) => request(`/admin/consignments/${id}`, { method: 'DELETE' }),
  getNextCode: () => request('/admin/consignments/next-code'),
}

// Admin Customer Deposits API
export const adminCustomerDepositAPI = {
  getAll: (params = {}) => {
    const qs = new URLSearchParams()
    if (params.search) qs.set('search', params.search)
    if (params.searchBy) qs.set('searchBy', params.searchBy)
    if (params.status && params.status !== 'ALL') qs.set('status', params.status)
    if (params.startDate) qs.set('startDate', params.startDate)
    if (params.endDate) qs.set('endDate', params.endDate)
    const qStr = qs.toString()
    return request(qStr ? `/admin/customer-deposits?${qStr}` : '/admin/customer-deposits')
  },
  getById: (id) => request(`/admin/customer-deposits/${id}`),
  create: (data) => request('/admin/customer-deposits', { method: 'POST', body: JSON.stringify(data) }),
  update: (id, data) => request(`/admin/customer-deposits/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  updateStatus: (id, status) => request(`/admin/customer-deposits/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
  delete: (id) => request(`/admin/customer-deposits/${id}`, { method: 'DELETE' }),
  getNextCode: () => request('/admin/customer-deposits/next-code'),
}

// Admin AR Collections API
export const adminArCollectionAPI = {
  getAll: (params = {}) => {
    const qs = new URLSearchParams()
    if (params.search) qs.set('search', params.search)
    if (params.searchBy) qs.set('searchBy', params.searchBy)
    if (params.status && params.status !== 'ALL') qs.set('status', params.status)
    if (params.startDate) qs.set('startDate', params.startDate)
    if (params.endDate) qs.set('endDate', params.endDate)
    const qStr = qs.toString()
    return request(qStr ? `/admin/ar-collections?${qStr}` : '/admin/ar-collections')
  },
  getById: (id) => request(`/admin/ar-collections/${id}`),
  create: (data) => request('/admin/ar-collections', { method: 'POST', body: JSON.stringify(data) }),
  update: (id, data) => request(`/admin/ar-collections/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  updateStatus: (id, status) => request(`/admin/ar-collections/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
  delete: (id) => request(`/admin/ar-collections/${id}`, { method: 'DELETE' }),
  getNextCode: () => request('/admin/ar-collections/next-code'),
}

// Admin Customer Refunds API
export const adminCustomerRefundAPI = {
  getAll: (params = {}) => {
    const qs = new URLSearchParams()
    if (params.search) qs.set('search', params.search)
    if (params.searchBy) qs.set('searchBy', params.searchBy)
    if (params.status && params.status !== 'ALL') qs.set('status', params.status)
    if (params.startDate) qs.set('startDate', params.startDate)
    if (params.endDate) qs.set('endDate', params.endDate)
    const qStr = qs.toString()
    return request(qStr ? `/admin/customer-refunds?${qStr}` : '/admin/customer-refunds')
  },
  getById: (id) => request(`/admin/customer-refunds/${id}`),
  create: (data) => request('/admin/customer-refunds', { method: 'POST', body: JSON.stringify(data) }),
  update: (id, data) => request(`/admin/customer-refunds/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  updateStatus: (id, status) => request(`/admin/customer-refunds/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
  delete: (id) => request(`/admin/customer-refunds/${id}`, { method: 'DELETE' }),
  getNextCode: () => request('/admin/customer-refunds/next-code'),
}

// Admin Payment Terms API
export const adminPaymentTermAPI = {
  getAll: (params = {}) => {
    const qs = new URLSearchParams()
    if (params.search) qs.set('search', params.search)
    if (params.searchBy) qs.set('searchBy', params.searchBy)
    if (params.status && params.status !== 'ALL') qs.set('status', params.status)
    const qStr = qs.toString()
    return request(qStr ? `/admin/payment-terms?${qStr}` : '/admin/payment-terms')
  },
  getById: (id) => request(`/admin/payment-terms/${id}`),
  create: (data) => request('/admin/payment-terms', { method: 'POST', body: JSON.stringify(data) }),
  update: (id, data) => request(`/admin/payment-terms/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  updateStatus: (id, active) => request(`/admin/payment-terms/${id}/status`, { method: 'PATCH', body: JSON.stringify({ active }) }),
  delete: (id) => request(`/admin/payment-terms/${id}`, { method: 'DELETE' }),
  getNextCode: () => request('/admin/payment-terms/next-code'),
}

// Admin Term Conditions API
export const adminTermConditionAPI = {
  getAll: (params = {}) => {
    const qs = new URLSearchParams()
    if (params.search) qs.set('search', params.search)
    if (params.searchBy) qs.set('searchBy', params.searchBy)
    if (params.status && params.status !== 'ALL') qs.set('status', params.status)
    const qStr = qs.toString()
    return request(qStr ? `/admin/terms-conditions?${qStr}` : '/admin/terms-conditions')
  },
  getById: (id) => request(`/admin/terms-conditions/${id}`),
  create: (data) => request('/admin/terms-conditions', { method: 'POST', body: JSON.stringify(data) }),
  update: (id, data) => request(`/admin/terms-conditions/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  updateStatus: (id, active) => request(`/admin/terms-conditions/${id}/status`, { method: 'PATCH', body: JSON.stringify({ active }) }),
  delete: (id) => request(`/admin/terms-conditions/${id}`, { method: 'DELETE' }),
  getNextCode: () => request('/admin/terms-conditions/next-code'),
}

// Admin Bank Accounts API
export const adminBankAccountAPI = {
  getAll: (params = {}) => {
    const qs = new URLSearchParams()
    if (params.search) qs.set('search', params.search)
    if (params.searchBy) qs.set('searchBy', params.searchBy)
    if (params.status && params.status !== 'ALL') qs.set('status', params.status)
    const qStr = qs.toString()
    return request(qStr ? `/admin/bank-accounts?${qStr}` : '/admin/bank-accounts')
  },
  getById: (id) => request(`/admin/bank-accounts/${id}`),
  create: (data) => request('/admin/bank-accounts', { method: 'POST', body: JSON.stringify(data) }),
  update: (id, data) => request(`/admin/bank-accounts/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  updateStatus: (id, active) => request(`/admin/bank-accounts/${id}/status`, { method: 'PATCH', body: JSON.stringify({ active }) }),
  delete: (id) => request(`/admin/bank-accounts/${id}`, { method: 'DELETE' }),
  getNextCode: () => request('/admin/bank-accounts/next-code'),
}

// Admin Aging Invoices API
export const adminAgingInvoiceAPI = {
  getAll: (params = {}) => {
    const qs = new URLSearchParams()
    if (params.search) qs.set('search', params.search)
    if (params.searchBy && params.searchBy !== 'any') qs.set('searchBy', params.searchBy)
    if (params.agingType && params.agingType !== 'ALL') qs.set('agingType', params.agingType)
    if (params.salesperson && params.salesperson !== 'all') qs.set('salesperson', params.salesperson)
    if (params.customer && params.customer !== 'all') qs.set('customer', params.customer)
    if (params.customerGroup && params.customerGroup !== 'all') qs.set('customerGroup', params.customerGroup)
    const qStr = qs.toString()
    return request(qStr ? `/admin/aging-invoices?${qStr}` : '/admin/aging-invoices')
  },
  getById: (id) => request(`/admin/aging-invoices/${id}`),
  getSummary: () => request('/admin/aging-invoices/summary'),
}

// Admin Requisition API (Purchase Management Hub)
export const adminRequisitionAPI = {
  getAll: (params = {}) => {
    const qs = new URLSearchParams()
    if (params.search) qs.set('search', params.search)
    if (params.searchBy && params.searchBy !== 'any') qs.set('searchBy', params.searchBy)
    if (params.status && params.status !== 'ALL') qs.set('status', params.status)
    if (params.fromDate) qs.set('fromDate', params.fromDate)
    if (params.toDate) qs.set('toDate', params.toDate)
    const qStr = qs.toString()
    return request(qStr ? `/admin/requisitions?${qStr}` : '/admin/requisitions')
  },
  getById: (id) => request(`/admin/requisitions/${id}`),
  create: (data) => request('/admin/requisitions', { method: 'POST', body: JSON.stringify(data) }),
  update: (id, data) => request(`/admin/requisitions/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  updateStatus: (id, status) => request(`/admin/requisitions/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
  delete: (id) => request(`/admin/requisitions/${id}`, { method: 'DELETE' }),
  getNextCode: () => request('/admin/requisitions/next-code'),
}

// Admin Purchase Order API (Purchase Management Hub)
export const adminPurchaseOrderAPI = {
  getAll: (params = {}) => {
    const qs = new URLSearchParams()
    if (params.search) qs.set('search', params.search)
    if (params.searchBy && params.searchBy !== 'any') qs.set('searchBy', params.searchBy)
    if (params.fromDate) qs.set('fromDate', params.fromDate)
    if (params.toDate) qs.set('toDate', params.toDate)
    if (params.outlet && params.outlet !== 'all' && params.outlet !== 'any') qs.set('outlet', params.outlet)
    if (params.purchasePerson && params.purchasePerson !== 'all' && params.purchasePerson !== 'any') qs.set('purchasePerson', params.purchasePerson)
    if (params.status && params.status !== 'ALL' && params.status !== 'any') qs.set('status', params.status)
    const qStr = qs.toString()
    return request(qStr ? `/admin/purchase-orders?${qStr}` : '/admin/purchase-orders')
  },
  getById: (id) => request(`/admin/purchase-orders/${id}`),
  create: (data) => request('/admin/purchase-orders', { method: 'POST', body: JSON.stringify(data) }),
  update: (id, data) => request(`/admin/purchase-orders/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  updateStatus: (id, status) => request(`/admin/purchase-orders/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
  delete: (id) => request(`/admin/purchase-orders/${id}`, { method: 'DELETE' }),
  getNextCode: () => request('/admin/purchase-orders/next-code'),
}

// Admin Receipt PO API (Purchase Management Hub)
export const adminReceiptPOAPI = {
  getAll: (params = {}) => {
    const qs = new URLSearchParams()
    if (params.search) qs.set('search', params.search)
    if (params.searchBy && params.searchBy !== 'any') qs.set('searchBy', params.searchBy)
    if (params.fromDate) qs.set('fromDate', params.fromDate)
    if (params.toDate) qs.set('toDate', params.toDate)
    if (params.outlet && params.outlet !== 'all' && params.outlet !== 'any') qs.set('outlet', params.outlet)
    if (params.status && params.status !== 'ALL' && params.status !== 'any') qs.set('status', params.status)
    const qStr = qs.toString()
    return request(qStr ? `/admin/receipt-pos?${qStr}` : '/admin/receipt-pos')
  },
  getById: (id) => request(`/admin/receipt-pos/${id}`),
  create: (data) => request('/admin/receipt-pos', { method: 'POST', body: JSON.stringify(data) }),
  update: (id, data) => request(`/admin/receipt-pos/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  updateStatus: (id, status) => request(`/admin/receipt-pos/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
  delete: (id) => request(`/admin/receipt-pos/${id}`, { method: 'DELETE' }),
  getNextCode: () => request('/admin/receipt-pos/next-code'),
}
export const adminPendingReceiptPOAPI = adminReceiptPOAPI

// Admin Return Receipt PO API (Purchase Management Hub)
export const adminReturnReceiptPOAPI = {
  getAll: (params = {}) => {
    const qs = new URLSearchParams()
    if (params.search) qs.set('search', params.search)
    if (params.searchBy && params.searchBy !== 'any') qs.set('searchBy', params.searchBy)
    if (params.fromDate) qs.set('fromDate', params.fromDate)
    if (params.toDate) qs.set('toDate', params.toDate)
    if (params.outlet && params.outlet !== 'all' && params.outlet !== 'any') qs.set('outlet', params.outlet)
    if (params.status && params.status !== 'ALL' && params.status !== 'any') qs.set('status', params.status)
    const qStr = qs.toString()
    return request(qStr ? `/admin/return-receipt-pos?${qStr}` : '/admin/return-receipt-pos')
  },
  getById: (id) => request(`/admin/return-receipt-pos/${id}`),
  create: (data) => request('/admin/return-receipt-pos', { method: 'POST', body: JSON.stringify(data) }),
  update: (id, data) => request(`/admin/return-receipt-pos/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  updateStatus: (id, status) => request(`/admin/return-receipt-pos/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
  delete: (id) => request(`/admin/return-receipt-pos/${id}`, { method: 'DELETE' }),
  getNextCode: () => request('/admin/return-receipt-pos/next-code'),
}

// Admin Shipment Tariff API (Freight Management Hub)
export const adminShipmentTariffAPI = {
  getAll: (params = {}) => {
    const qs = new URLSearchParams()
    if (params.search) qs.set('search', params.search)
    if (params.searchBy && params.searchBy !== 'any') qs.set('searchBy', params.searchBy)
    if (params.status && params.status !== 'ALL' && params.status !== 'all') qs.set('status', params.status)
    const qStr = qs.toString()
    return request(qStr ? `/admin/shipment-tariffs?${qStr}` : '/admin/shipment-tariffs')
  },
  getById: (id) => request(`/admin/shipment-tariffs/${id}`),
  create: (data) => request('/admin/shipment-tariffs', { method: 'POST', body: JSON.stringify(data) }),
  update: (id, data) => request(`/admin/shipment-tariffs/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  updateStatus: (id, active) => request(`/admin/shipment-tariffs/${id}/status`, { method: 'PATCH', body: JSON.stringify({ active }) }),
  delete: (id) => request(`/admin/shipment-tariffs/${id}`, { method: 'DELETE' }),
  getNextCode: () => request('/admin/shipment-tariffs/next-code'),
}

// Admin Shipment Method API (Freight Management Hub)
export const adminShipmentMethodAPI = {
  getAll: (params = {}) => {
    const qs = new URLSearchParams()
    if (params.search) qs.set('search', params.search)
    if (params.searchBy && params.searchBy !== 'any') qs.set('searchBy', params.searchBy)
    if (params.status && params.status !== 'ALL' && params.status !== 'all') qs.set('status', params.status)
    const qStr = qs.toString()
    return request(qStr ? `/admin/shipment-methods?${qStr}` : '/admin/shipment-methods')
  },
  getById: (id) => request(`/admin/shipment-methods/${id}`),
  create: (data) => request('/admin/shipment-methods', { method: 'POST', body: JSON.stringify(data) }),
  update: (id, data) => request(`/admin/shipment-methods/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  updateStatus: (id, active) => request(`/admin/shipment-methods/${id}/status`, { method: 'PATCH', body: JSON.stringify({ active }) }),
  delete: (id) => request(`/admin/shipment-methods/${id}`, { method: 'DELETE' }),
  getNextCode: () => request('/admin/shipment-methods/next-code'),
}

// Admin Cash Operation / Cash In & Out API (Cash Book)
export const adminCashOperationAPI = {
  getAll: (params = {}) => {
    const qs = new URLSearchParams()
    if (params.search) qs.set('search', params.search)
    if (params.searchBy && params.searchBy !== 'any' && params.searchBy !== 'Any') qs.set('searchBy', params.searchBy)
    if (params.type && params.type !== 'any' && params.type !== 'Any' && params.type !== 'All' && params.type !== 'all') qs.set('type', params.type)
    if (params.outlet && params.outlet !== 'all' && params.outlet !== 'any') qs.set('outlet', params.outlet)
    if (params.status && params.status !== 'all' && params.status !== 'any' && params.status !== 'All') qs.set('status', params.status)
    if (params.fromDate) qs.set('fromDate', params.fromDate)
    if (params.toDate) qs.set('toDate', params.toDate)
    const qStr = qs.toString()
    return request(qStr ? `/admin/cash-operations?${qStr}` : '/admin/cash-operations')
  },
  getById: (id) => request(`/admin/cash-operations/${id}`),
  create: (data) => request('/admin/cash-operations', { method: 'POST', body: JSON.stringify(data) }),
  void: (id) => request(`/admin/cash-operations/${id}/void`, { method: 'POST' }),
  getNextCode: (type) => request(`/admin/cash-operations/next-code${type ? `?type=${encodeURIComponent(type)}` : ''}`),
}

// ===== ADMIN ENTER BILL (Payable Management Hub → Enter Bill) =====
// Full Enter Bill & Debit Memo CRUD against /api/admin/enter-bills (ROLE_ADMIN).
// EnterBillDto: { id, code, supplier, supplierInvoiceCode, paymentTerm, note,
//   balance, adjustAmount, amount, date, dueDate, contact, supplierInvoiceDate,
//   templateName, outlet, billType, username, reference, status, receipts, otherExpenses }
export const adminEnterBillAPI = {
  getAll: (params = {}) => {
    const qs = new URLSearchParams()
    if (params.search) qs.set('search', params.search)
    if (params.searchBy && params.searchBy !== 'Any') qs.set('searchBy', params.searchBy)
    if (params.billType && params.billType !== 'All') qs.set('billType', params.billType)
    if (params.fromDate) qs.set('fromDate', params.fromDate)
    if (params.toDate) qs.set('toDate', params.toDate)
    if (params.outlet && params.outlet !== 'all' && params.outlet !== 'ALL') qs.set('outlet', params.outlet)
    if (params.status && params.status !== 'ALL') qs.set('status', params.status)
    const qStr = qs.toString()
    return request(qStr ? `/admin/enter-bills?${qStr}` : '/admin/enter-bills')
  },

  getById: (id) => request(`/admin/enter-bills/${id}`),

  create: (data) =>
    request('/admin/enter-bills', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  update: (id, data) =>
    request(`/admin/enter-bills/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),

  updateStatus: (id, status) =>
    request(`/admin/enter-bills/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),

  delete: (id) =>
    request(`/admin/enter-bills/${id}`, {
      method: 'DELETE',
    }),

  getNextCode: (billType = 'Enter Bill') =>
    request(`/admin/enter-bills/next-code?billType=${encodeURIComponent(billType)}`),
}

// ===== ADMIN BILL PAYMENTS (Payable Management Hub → Bill Payment) =====
export const adminBillPaymentAPI = {
  getAll: (params = {}) => {
    const qs = new URLSearchParams()
    if (params.search) qs.set('search', params.search)
    if (params.searchBy && params.searchBy !== 'Any' && params.searchBy !== 'any') qs.set('searchBy', params.searchBy)
    if (params.type && params.type !== 'Any' && params.type !== 'any' && params.type !== 'All') qs.set('type', params.type)
    if (params.outlet && params.outlet !== 'all' && params.outlet !== 'any' && params.outlet !== 'All') qs.set('outlet', params.outlet)
    if (params.status && params.status !== 'ALL' && params.status !== 'Any' && params.status !== 'any') qs.set('status', params.status)
    if (params.fromDate) qs.set('fromDate', params.fromDate)
    if (params.toDate) qs.set('toDate', params.toDate)
    const qStr = qs.toString()
    return request(qStr ? `/admin/bill-payments?${qStr}` : '/admin/bill-payments')
  },

  getById: (id) => request(`/admin/bill-payments/${id}`),

  create: (data) =>
    request('/admin/bill-payments', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  void: (id) =>
    request(`/admin/bill-payments/${id}/void`, {
      method: 'POST',
    }),

  getNextCode: () => request('/admin/bill-payments/next-code'),
}

// ===== ADMIN ENTER FREIGHTS (Payable Management Hub → Enter Freight) =====
export const adminEnterFreightAPI = {
  getAll: (params = {}) => {
    const qs = new URLSearchParams()
    if (params.search) qs.set('search', params.search)
    if (params.searchBy && params.searchBy !== 'Any' && params.searchBy !== 'any') qs.set('searchBy', params.searchBy)
    if (params.billType && params.billType !== 'All' && params.billType !== 'Any') qs.set('billType', params.billType)
    if (params.outlet && params.outlet !== 'All' && params.outlet !== 'all') qs.set('outlet', params.outlet)
    if (params.status && params.status !== 'All' && params.status !== 'ALL' && params.status !== 'Any') qs.set('status', params.status)
    if (params.fromDate) qs.set('fromDate', params.fromDate)
    if (params.toDate) qs.set('toDate', params.toDate)
    const qStr = qs.toString()
    return request(qStr ? `/admin/enter-freights?${qStr}` : '/admin/enter-freights')
  },

  getById: (id) => request(`/admin/enter-freights/${id}`),

  create: (data) =>
    request('/admin/enter-freights', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  update: (id, data) =>
    request(`/admin/enter-freights/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),

  updateStatus: (id, status) =>
    request(`/admin/enter-freights/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),

  delete: (id) =>
    request(`/admin/enter-freights/${id}`, {
      method: 'DELETE',
    }),

  getNextCode: () => request('/admin/enter-freights/next-code'),
}

// ===== ADMIN SUPPLIER DEPOSITS (Payable Management Hub → Supplier Deposit) =====
export const adminSupplierDepositAPI = {
  getAll: (params = {}) => {
    const qs = new URLSearchParams()
    if (params.search) qs.set('search', params.search)
    if (params.searchBy && params.searchBy !== 'Any' && params.searchBy !== 'any') qs.set('searchBy', params.searchBy)
    if (params.status && params.status !== 'All' && params.status !== 'ALL' && params.status !== 'Any') qs.set('status', params.status)
    if (params.fromDate) qs.set('fromDate', params.fromDate)
    if (params.toDate) qs.set('toDate', params.toDate)
    const qStr = qs.toString()
    return request(qStr ? `/admin/supplier-deposits?${qStr}` : '/admin/supplier-deposits')
  },

  getById: (id) => request(`/admin/supplier-deposits/${id}`),

  create: (data) =>
    request('/admin/supplier-deposits', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  void: (id) =>
    request(`/admin/supplier-deposits/${id}/void`, {
      method: 'POST',
    }),

  delete: (id) =>
    request(`/admin/supplier-deposits/${id}`, {
      method: 'DELETE',
    }),

  getNextCode: () => request('/admin/supplier-deposits/next-code'),
}

// ===== ADMIN SUPPLIER REFUNDS (Payable Management Hub → Supplier Refund) =====
export const adminSupplierRefundAPI = {
  getAll: (params = {}) => {
    const qs = new URLSearchParams()
    if (params.search) qs.set('search', params.search)
    if (params.searchBy && params.searchBy !== 'Any' && params.searchBy !== 'any') qs.set('searchBy', params.searchBy)
    if (params.status && params.status !== 'All' && params.status !== 'ALL' && params.status !== 'Any') qs.set('status', params.status)
    if (params.fromDate) qs.set('fromDate', params.fromDate)
    if (params.toDate) qs.set('toDate', params.toDate)
    const qStr = qs.toString()
    return request(qStr ? `/admin/supplier-refunds?${qStr}` : '/admin/supplier-refunds')
  },

  getById: (id) => request(`/admin/supplier-refunds/${id}`),

  create: (data) =>
    request('/admin/supplier-refunds', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  void: (id) =>
    request(`/admin/supplier-refunds/${id}/void`, {
      method: 'POST',
    }),

  delete: (id) =>
    request(`/admin/supplier-refunds/${id}`, {
      method: 'DELETE',
    }),

  getNextCode: () => request('/admin/supplier-refunds/next-code'),
}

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

// ===== ADMIN CASH CATEGORIES (Cash Book → Cash Category) =====
export const adminCashCategoryAPI = {
  getAll: (params = {}) => {
    const qs = new URLSearchParams()
    if (params.search) qs.set('search', params.search)
    if (params.type && params.type !== 'All' && params.type !== 'ALL') qs.set('type', params.type)
    if (params.status && params.status !== 'All' && params.status !== 'ALL' && params.status !== 'Any') qs.set('status', params.status)
    const qStr = qs.toString()
    return request(qStr ? `/admin/cash-categories?${qStr}` : '/admin/cash-categories')
  },

  getById: (id) => request(`/admin/cash-categories/${id}`),

  create: (data) =>
    request('/admin/cash-categories', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  update: (id, data) =>
    request(`/admin/cash-categories/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),

  updateStatus: (id, active) =>
    request(`/admin/cash-categories/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ active }),
    }),

  delete: (id) =>
    request(`/admin/cash-categories/${id}`, {
      method: 'DELETE',
    }),

  getNextCode: () => request('/admin/cash-categories/next-code'),
}

// ===== ADMIN BANK TRANSACTIONS (Cash Book → Bank In & Out) =====
export const adminBankTransactionAPI = {
  getAll: (params = {}) => {
    const qs = new URLSearchParams()
    if (params.search) qs.set('search', params.search)
    if (params.type && params.type !== 'All' && params.type !== 'ALL') qs.set('type', params.type)
    if (params.status && params.status !== 'All' && params.status !== 'ALL' && params.status !== 'Any') qs.set('status', params.status)
    if (params.bank && params.bank !== 'All' && params.bank !== 'ALL') qs.set('bank', params.bank)
    if (params.fromDate) qs.set('fromDate', params.fromDate)
    if (params.toDate) qs.set('toDate', params.toDate)
    const qStr = qs.toString()
    return request(qStr ? `/admin/bank-transactions?${qStr}` : '/admin/bank-transactions')
  },

  getById: (id) => request(`/admin/bank-transactions/${id}`),

  create: (data) =>
    request('/admin/bank-transactions', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  update: (id, data) =>
    request(`/admin/bank-transactions/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),

  void: (id) =>
    request(`/admin/bank-transactions/${id}/void`, {
      method: 'POST',
    }),

  delete: (id) =>
    request(`/admin/bank-transactions/${id}`, {
      method: 'DELETE',
    }),

  getNextCode: () => request('/admin/bank-transactions/next-code'),
}

// ===== ADMIN BANK TRANSFERS (Cash Book → Bank Transfer) =====
export const adminBankTransferAPI = {
  getAll: (params = {}) => {
    const qs = new URLSearchParams()
    if (params.search) qs.set('search', params.search)
    if (params.status && params.status !== 'All' && params.status !== 'ALL' && params.status !== 'Any') qs.set('status', params.status)
    if (params.fromAccount && params.fromAccount !== 'All' && params.fromAccount !== 'ALL') qs.set('fromAccount', params.fromAccount)
    if (params.toAccount && params.toAccount !== 'All' && params.toAccount !== 'ALL') qs.set('toAccount', params.toAccount)
    if (params.fromDate) qs.set('fromDate', params.fromDate)
    if (params.toDate) qs.set('toDate', params.toDate)
    const qStr = qs.toString()
    return request(qStr ? `/admin/bank-transfers?${qStr}` : '/admin/bank-transfers')
  },

  getById: (id) => request(`/admin/bank-transfers/${id}`),

  create: (data) =>
    request('/admin/bank-transfers', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  update: (id, data) =>
    request(`/admin/bank-transfers/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),

  void: (id) =>
    request(`/admin/bank-transfers/${id}/void`, {
      method: 'POST',
    }),

  delete: (id) =>
    request(`/admin/bank-transfers/${id}`, {
      method: 'DELETE',
    }),

  getNextCode: () => request('/admin/bank-transfers/next-code'),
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

// ===== ROLE API =====
export const roleAPI = {
  getAll: (params = {}) => {
    const query = new URLSearchParams()
    if (params.search) query.append('search', params.search)
    if (params.searchBy) query.append('searchBy', params.searchBy)
    if (params.status && params.status !== 'ALL' && params.status !== 'All') query.append('status', params.status)
    const qs = query.toString()
    return request(`/admin/roles${qs ? `?${qs}` : ''}`)
  },
  getById: (id) => request(`/admin/roles/${id}`),
  create: (data) => request('/admin/roles', { method: 'POST', body: JSON.stringify(data) }),
  update: (id, data) => request(`/admin/roles/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  delete: (id) => request(`/admin/roles/${id}`, { method: 'DELETE' }),
  getNextCode: () => request('/admin/roles/next-code'),
  toggleStatus: (id, active) =>
    request(`/admin/roles/${id}/status`, { method: 'PATCH', body: JSON.stringify({ active }) }),
}

// ===== TAX API =====
export const taxAPI = {
  getAll: (params = {}) => {
    const query = new URLSearchParams()
    if (params.search) query.append('search', params.search)
    if (params.searchBy) query.append('searchBy', params.searchBy)
    if (params.status && params.status !== 'ALL' && params.status !== 'All') query.append('status', params.status)
    if (params.taxScope && params.taxScope !== 'ALL' && params.taxScope !== 'All') query.append('taxScope', params.taxScope)
    const qs = query.toString()
    return request(`/admin/taxes${qs ? `?${qs}` : ''}`)
  },
  getById: (id) => request(`/admin/taxes/${id}`),
  create: (data) => request('/admin/taxes', { method: 'POST', body: JSON.stringify(data) }),
  update: (id, data) => request(`/admin/taxes/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  delete: (id) => request(`/admin/taxes/${id}`, { method: 'DELETE' }),
  getNextCode: () => request('/admin/taxes/next-code'),
  toggleStatus: (id, active) =>
    request(`/admin/taxes/${id}/status`, { method: 'PATCH', body: JSON.stringify({ active }) }),
}

// ===== CURRENCY API =====
export const currencyAPI = {
  getAll: (params = {}) => {
    const query = new URLSearchParams()
    if (params.search) query.append('search', params.search)
    if (params.searchBy) query.append('searchBy', params.searchBy)
    if (params.status && params.status !== 'ALL' && params.status !== 'All') query.append('status', params.status)
    const qs = query.toString()
    return request(`/admin/currencies${qs ? `?${qs}` : ''}`)
  },
  getById: (id) => request(`/admin/currencies/${id}`),
  create: (data) => request('/admin/currencies', { method: 'POST', body: JSON.stringify(data) }),
  update: (id, data) => request(`/admin/currencies/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  delete: (id) => request(`/admin/currencies/${id}`, { method: 'DELETE' }),
  getNextCode: () => request('/admin/currencies/next-code'),
  toggleStatus: (id, active) =>
    request(`/admin/currencies/${id}/status`, { method: 'PATCH', body: JSON.stringify({ active }) }),
  setChangeAmount: (id, enable, amount) =>
    request(`/admin/currencies/${id}/change-amount`, { method: 'PATCH', body: JSON.stringify({ enable, amount }) }),
}

// ===== PRICE BOOK API =====
export const priceBookAPI = {
  getAll: (params = {}) => {
    const query = new URLSearchParams()
    if (params.search) query.append('search', params.search)
    if (params.searchBy) query.append('searchBy', params.searchBy)
    if (params.status && params.status !== 'ALL' && params.status !== 'All') query.append('status', params.status)
    const qs = query.toString()
    return request(`/admin/price-books${qs ? `?${qs}` : ''}`)
  },
  getById: (id) => request(`/admin/price-books/${id}`),
  create: (data) => request('/admin/price-books', { method: 'POST', body: JSON.stringify(data) }),
  update: (id, data) => request(`/admin/price-books/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  delete: (id) => request(`/admin/price-books/${id}`, { method: 'DELETE' }),
  getNextCode: () => request('/admin/price-books/next-code'),
  toggleStatus: (id, active) =>
    request(`/admin/price-books/${id}/status`, { method: 'PATCH', body: JSON.stringify({ active }) }),
}

// ===== APPROVAL TYPE API =====
export const approvalTypeAPI = {
  getAll: (params = {}) => {
    const query = new URLSearchParams()
    if (params.search) query.append('search', params.search)
    if (params.searchBy) query.append('searchBy', params.searchBy)
    if (params.status && params.status !== 'ALL' && params.status !== 'All') query.append('status', params.status)
    const qs = query.toString()
    return request(`/admin/approval-types${qs ? `?${qs}` : ''}`)
  },
  getById: (id) => request(`/admin/approval-types/${id}`),
  create: (data) => request('/admin/approval-types', { method: 'POST', body: JSON.stringify(data) }),
  update: (id, data) => request(`/admin/approval-types/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  delete: (id) => request(`/admin/approval-types/${id}`, { method: 'DELETE' }),
  getNextCode: () => request('/admin/approval-types/next-code'),
  toggleStatus: (id, active) =>
    request(`/admin/approval-types/${id}/status`, { method: 'PATCH', body: JSON.stringify({ active }) }),
}

// ===== PAYMENT TYPE API =====
export const paymentTypeAPI = {
  getAll: (params = {}) => {
    const query = new URLSearchParams()
    if (params.search) query.append('search', params.search)
    if (params.searchBy) query.append('searchBy', params.searchBy)
    if (params.status && params.status !== 'ALL' && params.status !== 'All') query.append('status', params.status)
    const qs = query.toString()
    return request(`/admin/payment-types${qs ? `?${qs}` : ''}`)
  },
  getById: (id) => request(`/admin/payment-types/${id}`),
  create: (data) => request('/admin/payment-types', { method: 'POST', body: JSON.stringify(data) }),
  update: (id, data) => request(`/admin/payment-types/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  delete: (id) => request(`/admin/payment-types/${id}`, { method: 'DELETE' }),
  getNextCode: () => request('/admin/payment-types/next-code'),
  toggleStatus: (id, active) =>
    request(`/admin/payment-types/${id}/status`, { method: 'PATCH', body: JSON.stringify({ active }) }),
}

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

export const termsConditionAPI = {
  getAll: (params = {}) => {
    const query = new URLSearchParams()
    if (params.search) query.append('search', params.search)
    if (params.searchBy) query.append('searchBy', params.searchBy)
    if (params.status && params.status !== 'ALL' && params.status !== 'All') query.append('status', params.status)
    const qs = query.toString()
    return request(`/admin/terms-conditions${qs ? `?${qs}` : ''}`)
  },
  getById: (id) => request(`/admin/terms-conditions/${id}`),
  create: (data) => request('/admin/terms-conditions', { method: 'POST', body: JSON.stringify(data) }),
  update: (id, data) => request(`/admin/terms-conditions/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  delete: (id) => request(`/admin/terms-conditions/${id}`, { method: 'DELETE' }),
  getNextCode: () => request('/admin/terms-conditions/next-code'),
  toggleStatus: (id, active) =>
    request(`/admin/terms-conditions/${id}/status`, { method: 'PATCH', body: JSON.stringify({ active }) }),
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

// ===== STOCK & MOVEMENT LEDGER API (Phase 1) =====
export const stockAPI = {
  // Query stock on hand per location: GET /api/stock?productId=...&locationId=...&page=...&size=...
  getOnHand: (params = {}) => {
    const query = new URLSearchParams()
    if (params.productId) query.append('productId', params.productId)
    if (params.locationId) query.append('locationId', params.locationId)
    if (params.page !== undefined) query.append('page', params.page)
    if (params.size !== undefined) query.append('size', params.size)
    const qs = query.toString()
    return request(`/stock${qs ? `?${qs}` : ''}`)
  },

  // Goods receipt into a location: POST /api/stock/receive
  receive: (data) =>
    request('/stock/receive', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  // Put away stock from receiving/staging to storage slot: POST /api/stock/putaway
  putAway: (data) =>
    request('/stock/putaway', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  // Transfer stock between locations / replenish shelf: POST /api/stock/transfer
  transfer: (data) =>
    request('/stock/transfer', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  // Cycle count or audit adjustment: POST /api/stock/adjust
  adjust: (data) =>
    request('/stock/adjust', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  // Damage / expired write-off: POST /api/stock/damage
  damage: (data) =>
    request('/stock/damage', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  // Append-only movement ledger: GET /api/stock/movements
  getMovements: (params = {}) => {
    const query = new URLSearchParams()
    if (params.productId) query.append('productId', params.productId)
    if (params.locationId) query.append('locationId', params.locationId)
    if (params.type) query.append('type', params.type)
    if (params.page !== undefined) query.append('page', params.page)
    if (params.size !== undefined) query.append('size', params.size)
    const qs = query.toString()
    return request(`/stock/movements${qs ? `?${qs}` : ''}`)
  },
}

// ===== REFILL & REPLENISHMENT API =====
export const refillAPI = {
  getAll: (params = {}) => {
    const query = new URLSearchParams()
    if (params.locationCode) query.append('locationCode', params.locationCode)
    if (params.sku) query.append('sku', params.sku)
    if (params.area) query.append('area', params.area)
    if (params.query) query.append('query', params.query)
    const qs = query.toString()
    return request(`/refill${qs ? `?${qs}` : ''}`)
  },
  getById: (id) => request(`/refill/${id}`),
  getByLocation: (locationCode) => request(`/refill/by-location/${encodeURIComponent(locationCode)}`),
  complete: (data) =>
    request('/refill/complete', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  verify: (id, status = 'VERIFIED') =>
    request(`/refill/${id}/verify?status=${encodeURIComponent(status)}`, {
      method: 'PUT',
    }),
  delete: (id) =>
    request(`/refill/${id}`, {
      method: 'DELETE',
    }),
}

// ===== PLANOGRAM ASSIGNMENT API (Phase 2) =====
export const planogramAPI = {
  getAssignments: (params = {}) => {
    const query = new URLSearchParams()
    if (params.locationId) query.append('locationId', params.locationId)
    if (params.productId) query.append('productId', params.productId)
    if (params.activeOnly !== undefined) query.append('activeOnly', params.activeOnly)
    const qs = query.toString()
    return request(`/planogram/assignments${qs ? `?${qs}` : ''}`)
  },
  createAssignment: (data) =>
    request('/planogram/assignments', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  updateAssignment: (id, data) =>
    request(`/planogram/assignments/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),
  deleteAssignment: (id) =>
    request(`/planogram/assignments/${id}`, {
      method: 'DELETE',
    }),
  getGrid: (params = {}) => {
    const query = new URLSearchParams()
    if (params.zone) query.append('zone', params.zone)
    if (params.aisle) query.append('aisle', params.aisle)
    const qs = query.toString()
    return request(`/planogram/grid${qs ? `?${qs}` : ''}`)
  },
  getUnassignedProducts: () => request('/planogram/reports/unassigned-products'),
  getEmptyLocations: () => request('/planogram/reports/empty-locations'),
}

// ===== REPLENISHMENT TASKS & SUGGESTIONS API (Phase 2) =====
export const replenishAPI = {
  // Slots where shelf qty < min_qty and stock room has stock (FEFO sorted)
  getSuggestions: () => request('/replenish/suggestions'),
  // Task list with optional filters
  getTasks: (params = {}) => {
    const query = new URLSearchParams()
    if (params.status) query.append('status', params.status)
    if (params.assignedTo) query.append('assignedTo', params.assignedTo)
    if (params.productId) query.append('productId', params.productId)
    if (params.shelfLocId) query.append('shelfLocId', params.shelfLocId)
    const qs = query.toString()
    return request(`/replenish/tasks${qs ? `?${qs}` : ''}`)
  },
  createTask: (data) =>
    request('/replenish/tasks', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  assignTask: (id, assignedTo) =>
    request(`/replenish/tasks/${id}/assign?assignedTo=${encodeURIComponent(assignedTo)}`, {
      method: 'POST',
    }),
  startTask: (id, operator = 'Stock Staff') =>
    request(`/replenish/tasks/${id}/start?operator=${encodeURIComponent(operator)}`, {
      method: 'POST',
    }),
  // Dual physical scan confirmation
  scanSourceRack: (id, scannedCode) =>
    request(`/replenish/tasks/${id}/scan-source`, {
      method: 'POST',
      body: JSON.stringify({ scannedCode }),
    }),
  scanShelfLabel: (id, scannedCode) =>
    request(`/replenish/tasks/${id}/scan-shelf`, {
      method: 'POST',
      body: JSON.stringify({ scannedCode }),
    }),
  completeTask: (id, data = {}) =>
    request(`/replenish/tasks/${id}/complete`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  cancelTask: (id, reason = 'Cancelled by user') =>
    request(`/replenish/tasks/${id}/cancel?reason=${encodeURIComponent(reason)}`, {
      method: 'POST',
    }),
}

// ===== PHASE 3: FIXTURES, CANONICAL CODES, ALIASES & SAFE IMPORT =====

export const fixtureAPI = {
  getAll: () => request('/fixtures'),
  getById: (id) => request(`/fixtures/${id}`),
  create: (data) =>
    request('/fixtures', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  update: (id, data) =>
    request(`/fixtures/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),
  delete: (id) =>
    request(`/fixtures/${id}`, {
      method: 'DELETE',
    }),
  generateLocations: (id, data = {}) =>
    request(`/fixtures/${id}/generate-locations`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),
}

export const aliasAPI = {
  resolve: (code) =>
    request(`/locations/resolve?code=${encodeURIComponent(code)}`),
  getAliases: (locationId) =>
    request(`/locations/${locationId}/aliases`),
  addAlias: (locationId, aliasData) =>
    request(`/locations/${locationId}/aliases`, {
      method: 'POST',
      body: JSON.stringify(aliasData),
    }),
  getCanonicalConfig: () =>
    request('/locations/canonical-config'),
}

export const safeImportAPI = {
  dryRun: (rows) =>
    request('/locations/import/dry-run', {
      method: 'POST',
      body: JSON.stringify(rows),
    }),
  confirm: (rows, confirmedBy = 'Store Manager') =>
    request('/locations/import/confirm', {
      method: 'POST',
      body: JSON.stringify({ rows, confirmedBy }),
    }),
}

// ===== PHASE 4: RECEIVING, EXPIRY, CYCLE COUNTS, REPORTS, SALE INTEGRATION =====

export const receivingAPI = {
  receiveIntoStaging: (data) =>
    request('/receiving/staging', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  getStagingInventory: () => request('/receiving/staging'),
  getPutAwaySuggestions: (productId, batchNo = '') =>
    request(`/receiving/put-away-suggestions?productId=${encodeURIComponent(productId)}${batchNo ? `&batchNo=${encodeURIComponent(batchNo)}` : ''}`),
  confirmPutAway: (data) =>
    request('/receiving/confirm-put-away', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
}

export const saleAPI = {
  processSale: (data) =>
    request('/stock/sale', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
}

export const expiryAPI = {
  getExpiryReport: (days = 30) =>
    request(`/stock/expiry-report?days=${days}`),
}

export const cycleCountAPI = {
  createSession: (data) =>
    request('/cycle-counts', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  listSessions: () => request('/cycle-counts'),
  getSession: (id) => request(`/cycle-counts/${id}`),
  startCounting: (id) =>
    request(`/cycle-counts/${id}/start`, { method: 'POST' }),
  recordCounts: (id, counts, notes = '') =>
    request(`/cycle-counts/${id}/record`, {
      method: 'POST',
      body: JSON.stringify({ counts, notes }),
    }),
  submitReview: (id) =>
    request(`/cycle-counts/${id}/submit-review`, { method: 'POST' }),
  approve: (id, approvedBy = 'Manager', notes = '') =>
    request(`/cycle-counts/${id}/approve?approvedBy=${encodeURIComponent(approvedBy)}&notes=${encodeURIComponent(notes)}`, {
      method: 'POST',
    }),
  deleteSession: (id) =>
    request(`/cycle-counts/${id}`, { method: 'DELETE' }),
}

