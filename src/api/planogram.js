import { request } from './client.js';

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
