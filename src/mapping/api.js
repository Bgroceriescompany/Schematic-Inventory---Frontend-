const API_BASE = import.meta.env.VITE_API_BASE || '/api';

export function getToken() {
  return localStorage.getItem('store_mapping_token');
}

export function setToken(token) {
  if (token) localStorage.setItem('store_mapping_token', token);
  else localStorage.removeItem('store_mapping_token');
}

async function request(endpoint, options = {}) {
  const token = getToken();
  const headers = {
    'Content-Type': 'application/json',
    'ngrok-skip-browser-warning': 'true',
    ...(options.headers || {}),
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const response = await fetch(`${API_BASE}${endpoint}`, {
    ...options,
    headers,
  });

  const json = await response.json().catch(() => null);

<<<<<<< HEAD
  if (response.status === 401 && token && endpoint !== '/auth/login' && getToken() === token) {
    window.dispatchEvent(new CustomEvent('session_timeout'));
  }

  if (!response.ok || (json && json.success === false)) {
    const errorMsg = json?.message || `Request failed with status ${response.status}`;
    const error = new Error(errorMsg);
    error.status = response.status;
    throw error;
=======
  if (!response.ok || (json && json.success === false)) {
    const errorMsg = json?.message || `Request failed with status ${response.status}`;
    throw new Error(errorMsg);
>>>>>>> 44da3db26ead1f1006817e6ed1f5c02072001278
  }

  return json?.data !== undefined ? json.data : json;
}

export const api = {
  async login(username, password) {
    return request('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    });
  },

  async getMe() {
    return request('/auth/me');
  },

<<<<<<< HEAD
  activity: () => request('/auth/activity', { method: 'POST' }),
  logout: () => request('/auth/logout', { method: 'POST' }),

=======
>>>>>>> 44da3db26ead1f1006817e6ed1f5c02072001278
  async getState() {
    return request('/mapping/state');
  },

  async importState(state) {
    return request('/mapping/import', {
      method: 'POST',
      body: JSON.stringify(state),
    });
  },

  async generate(area, zones, tables, floors, blocks) {
    return request('/mapping/generate', {
      method: 'POST',
      body: JSON.stringify({ area, zones, tables, floors, blocks }),
    });
  },

  async addZone(area) {
    return request('/mapping/zones', {
      method: 'POST',
      body: JSON.stringify({ area }),
    });
  },

  async renameZone(id, nameEn, nameKm) {
    return request(`/mapping/zones/${id}`, {
      method: 'PUT',
      body: JSON.stringify({ nameEn, nameKm }),
    });
  },

  async deleteZone(id) {
    return request(`/mapping/zones/${id}`, { method: 'DELETE' });
  },

  async addTable(zoneId) {
    return request('/mapping/tables', {
      method: 'POST',
      body: JSON.stringify({ zoneId }),
    });
  },

  async renameTable(id, nameEn, nameKm) {
    return request(`/mapping/tables/${id}`, {
      method: 'PUT',
      body: JSON.stringify({ nameEn, nameKm }),
    });
  },

  async deleteTable(id) {
    return request(`/mapping/tables/${id}`, { method: 'DELETE' });
  },

  async addFloor(tableId) {
    return request('/mapping/floors', {
      method: 'POST',
      body: JSON.stringify({ tableId }),
    });
  },

  async deleteFloor(id) {
    return request(`/mapping/floors/${id}`, { method: 'DELETE' });
  },

  async addBlock(floorId) {
    return request('/mapping/blocks', {
      method: 'POST',
      body: JSON.stringify({ floorId }),
    });
  },

  async deleteBlock(id) {
    return request(`/mapping/blocks/${id}`, { method: 'DELETE' });
  },

  async getBlockById(id) {
    return request(`/mapping/blocks/${id}`);
  },

  async getBlockByCode(code) {
    return request(`/mapping/blocks/by-code/${encodeURIComponent(code)}`);
  },

  async scanBlock(code) {
    return request(`/mapping/blocks/scan?code=${encodeURIComponent(code)}`);
  },

  async searchBlocks(query) {
    return request(`/mapping/blocks/search?query=${encodeURIComponent(query || '')}`);
  },

  async setBlockProduct(id, productId) {
    return request(`/mapping/blocks/${id}/product`, {
      method: 'POST',
      body: JSON.stringify({ productId: productId || null }),
    });
  },

  async getProducts() {
    return request('/mapping/products');
  },

  async getProductById(id) {
    return request(`/mapping/products/${id}`);
  },

  async getProductBySku(sku) {
    return request(`/mapping/products/by-sku/${encodeURIComponent(sku)}`);
  },

  async getProductByBarcode(barcode) {
    return request(`/mapping/products/by-barcode/${encodeURIComponent(barcode)}`);
  },

  async searchProducts(query) {
    return request(`/mapping/products/search?query=${encodeURIComponent(query || '')}`);
  },

  async saveProduct(idOrData, sku, nameEn, nameKm) {
    const payload = typeof idOrData === 'object' && idOrData !== null
      ? idOrData
      : { id: idOrData, sku, nameEn, nameKm };
    return request('/mapping/products', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async updateProduct(id, data) {
    return request(`/mapping/products/${id}`, {
      method: 'PUT',
      body: JSON.stringify({ ...data, id }),
    });
  },

  async deleteProduct(id) {
    return request(`/mapping/products/${id}`, { method: 'DELETE' });
  },

  async createMapping(storeBlockId, stockBlockId) {
    return request('/mapping/slots', {
      method: 'POST',
      body: JSON.stringify({ storeBlockId, stockBlockId }),
    });
  },

  async deleteMapping(id) {
    return request(`/mapping/slots/${id}`, { method: 'DELETE' });
  },

  // Location Code Endpoints
  async getLocationCodes(area) {
    const q = area ? `?area=${encodeURIComponent(area)}` : '';
    return request(`/locations${q}`);
  },

  async getLocationCode(id) {
    return request(`/locations/${id}`);
  },

  async getLocationCodeByCode(code) {
    return request(`/locations/by-code/${encodeURIComponent(code)}`);
  },

  async searchLocationCodes(query) {
    return request(`/locations/search?query=${encodeURIComponent(query)}`);
  },

  async saveLocationCode(loc) {
    return request('/locations', {
      method: 'POST',
      body: JSON.stringify(loc),
    });
  },

  async updateLocationCode(id, loc) {
    return request(`/locations/${id}`, {
      method: 'PUT',
      body: JSON.stringify(loc),
    });
  },

  async deleteLocationCode(id) {
    return request(`/locations/${id}`, { method: 'DELETE' });
  },

  async seed() {
    return request('/mapping/seed', { method: 'POST' });
  },

  async reset(area) {
    const url = area ? `/mapping/reset?area=${encodeURIComponent(area)}` : '/mapping/reset';
    return request(url, { method: 'POST' });
  },

  // User Management & Password Endpoints
  async getUsers() {
    return request('/users');
  },

  async createUser(data) {
    return request('/users', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  async resetPassword(userId, newPassword) {
    return request(`/users/${userId}/reset-password`, {
      method: 'POST',
      body: JSON.stringify({ newPassword }),
    });
  },

  async updateUser(userId, data) {
    return request(`/users/${userId}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },

  async deleteUser(userId) {
    return request(`/users/${userId}`, { method: 'DELETE' });
  },

  async changePassword(currentPassword, newPassword, username) {
    return request('/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword, username }),
    });
  },
};
