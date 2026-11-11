import { request } from './client.js';

export const auditPostAPI = {
  getAll: () => request('/audit-posts'),
  create: data => request('/audit-posts', { method: 'POST', body: JSON.stringify(data) }),
  remove: id => request(`/audit-posts/${encodeURIComponent(id)}`, { method: 'DELETE' }),
}

export const roleActivityAPI = {
  report: data => request('/activity/roles', { method: 'POST', body: JSON.stringify(data) }),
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
