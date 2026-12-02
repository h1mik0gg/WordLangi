/**
 * Слой обращения к бэкенду.
 *
 * Вся работа с данными вынесена сюда, поэтому интерфейс (app.js) не знает,
 * откуда приходят данные: из базы данных через /api или из localStorage, если
 * сервер не запущен.
 */

export class ApiError extends Error {
  constructor(message, status = 0, code = 'NETWORK') {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const CSRF_COOKIE = 'wl_csrf';

function readCsrfToken() {
  const match = document.cookie.match(/(?:^|;\s*)wl_csrf=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : '';
}

/**
 * Универсальный запрос к API. Ответ всегда JSON; ошибки превращаются в ApiError
 * с человекочитаемым сообщением из ответа сервера.
 */
async function request(path, { method = 'GET', body, silent = false } = {}) {
  const headers = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (!['GET', 'HEAD'].includes(method)) {
    const token = readCsrfToken();
    if (token) headers['X-CSRF-Token'] = token;
  }

  let response;
  try {
    response = await fetch(`/api${path}`, {
      method,
      headers,
      credentials: 'same-origin',
      body: body === undefined ? undefined : JSON.stringify(body)
    });
  } catch (networkError) {
    throw new ApiError('Сервер недоступен. Проверьте, что запущен `npm start`.', 0, 'NETWORK');
  }

  const text = await response.text();
  let payload = null;
  if (text) {
    try { payload = JSON.parse(text); } catch { payload = null; }
  }

  if (!response.ok) {
    const message = payload?.error || `Сервер ответил ошибкой ${response.status}.`;
    throw new ApiError(message, response.status, payload?.code || 'ERROR');
  }
  return payload;
}

/** Кука wl_csrf может появиться только после ответа сервера — перечитываем её. */
async function withCsrfRetry(action) {
  try {
    return await action();
  } catch (error) {
    if (error instanceof ApiError && (error.code === 'CSRF_MISSING' || error.code === 'CSRF_MISMATCH')) {
      await new Promise(resolve => setTimeout(resolve, 60));
      return action();
    }
    throw error;
  }
}

export const api = {
  /* ---------------------------- состояние ---------------------------- */
  bootstrap: language => request(language ? `/bootstrap?language=${encodeURIComponent(language)}` : '/bootstrap'),
  me: () => request('/auth/me'),
  health: () => request('/health'),

  /* ---------------------------- доступ ---------------------------- */
  login: credentials => request('/auth/login', { method: 'POST', body: credentials }),
  register: payload => request('/auth/register', { method: 'POST', body: payload }),
  logout: () => request('/auth/logout', { method: 'POST' }),

  /* ---------------------------- словарь ---------------------------- */
  words: params => {
    const query = new URLSearchParams(Object.entries(params || {}).filter(([, value]) => value)).toString();
    return request(`/words${query ? `?${query}` : ''}`);
  },
  addWord: payload => request('/words', { method: 'POST', body: payload }),
  updateWord: (id, payload) => request(`/words/${id}`, { method: 'PATCH', body: payload }),
  deleteWord: id => request(`/words/${id}`, { method: 'DELETE' }),

  /* ---------------------------- темы ---------------------------- */
  categories: () => request('/categories'),
  addCategory: title => request('/categories', { method: 'POST', body: { title } }),
  deleteCategory: title => request(`/categories/${encodeURIComponent(title)}`, { method: 'DELETE' }),

  /* ---------------------------- избранное ---------------------------- */
  favorites: () => request('/favorites'),
  addFavorite: wordId => request('/favorites', { method: 'POST', body: { wordId } }),
  removeFavorite: wordId => request(`/favorites/${wordId}`, { method: 'DELETE' }),

  /* ---------------------------- прогресс ---------------------------- */
  addMaterial: payload => request('/materials', { method: 'POST', body: payload }),
  completeDeck: materialId => request('/progress/deck-complete', { method: 'POST', body: { materialId } }),
  progress: () => request('/progress'),
  markLearned: wordId => request('/progress/learn', { method: 'POST', body: { wordId } }),
  rateReview: (wordId, rating) => request('/progress/review', { method: 'POST', body: { wordId, rating } }),
  saveQuizResult: result => request('/progress/quiz-result', { method: 'POST', body: result }),

  /* ---------------------------- профиль ---------------------------- */
  profile: () => request('/profile'),
  saveProfile: payload => withCsrfRetry(() => request('/profile', { method: 'PATCH', body: payload })),
  setAvatar: avatar => withCsrfRetry(() => request('/profile/avatar', { method: 'PUT', body: { avatar } })),
  changePassword: payload => request('/profile/password', { method: 'PUT', body: payload }),

  /* ---------------------------- админ ---------------------------- */
  adminStats: () => request('/admin/stats'),
  adminUsers: query => request(`/admin/users?${new URLSearchParams(query || {}).toString()}`),
  adminUser: id => request(`/admin/users/${id}`),
  adminResetProgress: id => request(`/admin/users/${id}/progress`, { method: 'DELETE' }),
  adminUpdateUser: (id, payload) => request(`/admin/users/${id}`, { method: 'PATCH', body: payload }),
  adminDeleteUser: id => request(`/admin/users/${id}`, { method: 'DELETE' })
};

export default api;
