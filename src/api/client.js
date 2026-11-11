// Shared browser transport. Cloudflare/Vite forwards same-origin /api requests.
// VITE_API_BASE may override the public API base at build time.
export const API_BASE = import.meta.env?.VITE_API_BASE || '/api'

export async function request(path, options = {}) {
  const token = localStorage.getItem('store_mapping_token') || localStorage.getItem('token')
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
    if (res.status === 401 && isValidToken && (localStorage.getItem('store_mapping_token') || localStorage.getItem('token')) === token) {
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
    throw error
  }
  return res.json()
}
