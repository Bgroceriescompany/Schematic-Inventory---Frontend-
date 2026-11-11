import { request } from './client.js';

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
