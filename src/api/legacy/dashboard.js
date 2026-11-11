import { request } from '../client.js';

// ===== DASHBOARD STATS =====
export const dashboardAPI = {
  getStats: () => request('/dashboard/stats'),
  getMetrics: () => request('/stock/dashboard-metrics'),
}
