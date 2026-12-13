async function request(path, options = {}) {
  const res = await fetch(path, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `請求失敗 (${res.status})`);
  }
  return data;
}

export const api = {
  getCatalog: () => request('/api/catalog'),
  getRecipes: (params = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '' && v !== '全部') {
        qs.set(k, String(v));
      }
    });
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request(`/api/recipes${suffix}`);
  },
  getRecipe: (id) => request(`/api/recipes/${encodeURIComponent(id)}`),
  createRecipe: (payload) =>
    request('/api/recipes', { method: 'POST', body: JSON.stringify(payload) }),
  deleteRecipe: (id) =>
    request(`/api/recipes/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  uploadImage: (dataUrl, filename) =>
    request('/api/upload', { method: 'POST', body: JSON.stringify({ dataUrl, filename }) }),
  updateRecipeImage: (id, imageUrl) =>
    request(`/api/recipes/${encodeURIComponent(id)}/image`, {
      method: 'PUT',
      body: JSON.stringify({ imageUrl }),
    }),
  updateFavoriteNote: (id, payload) =>
    request(`/api/recipes/${encodeURIComponent(id)}/favorite-note`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  getPantry: () => request('/api/pantry'),
  updatePantryItem: (key, payload) =>
    request(`/api/pantry/${encodeURIComponent(key)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  bulkPantry: (payload) =>
    request('/api/pantry/bulk', { method: 'POST', body: JSON.stringify(payload) }),
  getPantryRecommendations: () => request('/api/pantry/recommendations'),
  getHolidays: (holidayId = '') =>
    request(holidayId ? `/api/holidays?holiday=${encodeURIComponent(holidayId)}` : '/api/holidays'),
  getMenu: () => request('/api/menu'),
  addToMenu: (payload) =>
    request('/api/menu', { method: 'POST', body: JSON.stringify(payload) }),
  updateMenuItem: (id, payload) =>
    request(`/api/menu/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  removeMenuItem: (id) => request(`/api/menu/${id}`, { method: 'DELETE' }),
  clearMenu: () => request('/api/menu', { method: 'DELETE' }),
  getShoppingList: () => request('/api/shopping-list'),
  toggleShoppingCheck: (key, checked) =>
    request(`/api/shopping-list/check/${encodeURIComponent(key)}`, {
      method: 'PUT',
      body: JSON.stringify({ checked }),
    }),
  aiChat: (messages) =>
    request('/api/ai-chat', { method: 'POST', body: JSON.stringify({ messages }) }),
  getAiSettings: () => request('/api/settings/ai'),
  saveAiSettings: (payload) =>
    request('/api/settings/ai', { method: 'PUT', body: JSON.stringify(payload) }),
};
