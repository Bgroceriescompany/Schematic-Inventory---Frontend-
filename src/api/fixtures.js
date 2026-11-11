import { request } from './client.js';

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
