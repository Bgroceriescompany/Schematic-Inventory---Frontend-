import { request, API_BASE } from './client.js';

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
