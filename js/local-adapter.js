/**
 * Локальный адаптер — запасной вариант, когда сервер не запущен.
 *
 * Использует существующий механизм localStorage (storage.js) и сохраняет
 * данные на этом устройстве. Поведение совпадает с удалённым режимом:
 * все публичные слова и темы загружаются всегда, а прогресс привязан к
 * текущему браузеру.
 */
import { loadState, saveState, addWord, updateWord, removeWord, toggleFavorite, markActivity } from './storage.js';

export const localAdapter = {
  mode: 'local',

  loadState, saveState,

  async bootstrap() { return loadState(); },
  async me() {
    const s = loadState();
    return { user: s.user, authenticated: s.user.authenticated };
  },
  async health() { return { status: 'ok', time: new Date().toISOString() }; },

  async login({ email }) {
    const s = loadState();
    s.user.name = s.user.name || email?.split('@')[0] || 'Пользователь';
    s.user.email = String(email || '');
    s.user.authenticated = true;
    saveState(s);
    return { user: { name: s.user.name, email: s.user.email, authenticated: true }, message: 'Вы вошли (локально).' };
  },

  async register({ name, email }) {
    const s = loadState();
    s.user.name = name;
    s.user.email = email;
    s.user.authenticated = true;
    saveState(s);
    return { user: { name, email, authenticated: true }, message: 'Профиль создан (локально).' };
  },

  async logout() {
    const s = loadState();
    s.user.authenticated = false;
    saveState(s);
    return { message: 'Вы вышли (локально).' };
  },

  async words(params) {
    const s = loadState();
    const q = (params?.q || '').toLowerCase();
    const cat = params?.category || '';
    return s.words.filter(w =>
      (!q || w.en.toLowerCase().includes(q) || w.ru.toLowerCase().includes(q)) &&
      (!cat || w.cat === cat)
    ).map(w => ({ ...w, id: Number(w.id) }));
  },

  async addWord(payload) {
    const s = loadState();
    const w = addWord(s, payload);
    saveState(s);
    return w;
  },

  async updateWord(id, payload) {
    const s = loadState();
    const ok = updateWord(s, id, payload);
    saveState(s);
    return ok ? s.words.find(w => String(w.id) === String(id)) : null;
  },

  async deleteWord(id) {
    const s = loadState();
    removeWord(s, id);
    saveState(s);
    return { deleted: true, id };
  },

  async categories() {
    const s = loadState();
    return s.categories;
  },

  async addCategory(title) {
    const s = loadState();
    s.categories.push(title);
    saveState(s);
    return { title };
  },

  async deleteCategory(title) {
    const s = loadState();
    s.categories = s.categories.filter(c => c !== title);
    saveState(s);
    return { deleted: true, title };
  },

  async favorites() {
    const s = loadState();
    return s.favorites;
  },

  async addFavorite(wordId) {
    const s = loadState();
    toggleFavorite(s, wordId);
    saveState(s);
    return { added: true, wordId };
  },

  async removeFavorite(wordId) {
    const s = loadState();
    toggleFavorite(s, wordId);
    saveState(s);
    return { added: false, wordId };
  },

  async progress() {
    const s = loadState();
    return {
      learned: s.learned,
      review: s.review,
      quizResults: s.quizResults,
      activity: s.activity,
      todayGoal: s.todayGoal,
      todayCount: s.todayCount
    };
  },

  async markLearned(wordId) {
    const s = loadState();
    if (!s.learned.includes(wordId)) s.learned.push(wordId);
    markActivity(s, 1);
    saveState(s);
    return { learned: true, wordId };
  },

  async rateReview(wordId, rating) {
    const s = loadState();
    const item = s.review.find(i => i.wordId === wordId);
    if (item) {
      const days = rating === 'easy' ? Math.max(3, (item.interval || 0) * 2 || 3)
        : rating === 'hard' ? 1
        : Math.max(2, item.interval || 2);
      item.interval = days;
      item.dueAt = new Date(Date.now() + days * 86400000).toISOString();
    }
    if (!s.learned.includes(wordId)) s.learned.push(wordId);
    markActivity(s, 1);
    saveState(s);
    return { rated: true, wordId, rating };
  },

  async saveQuizResult(result) {
    const s = loadState();
    const r = { date: new Date().toISOString(), ...result };
    s.quizResults.unshift(r);
    markActivity(s, 0);
    saveState(s);
    return r;
  },

  async profile() {
    const s = loadState();
    return { user: s.user, settings: s.settings };
  },

  async saveProfile(payload) {
    const s = loadState();
    if (payload.name !== undefined) s.user.name = payload.name;
    if (payload.interests !== undefined) s.user.interests = payload.interests;
    if (payload.dailyGoal !== undefined) { s.todayGoal = Number(payload.dailyGoal) || 30; s.user.dailyGoal = s.todayGoal; }
    if (payload.dailyReminder !== undefined) s.settings.dailyReminder = Boolean(payload.dailyReminder);
    saveState(s);
    return { user: s.user, message: 'Изменения сохранены.' };
  },

  async setAvatar(dataUrl) {
    const s = loadState();
    s.user.avatar = dataUrl;
    saveState(s);
    return { user: s.user, message: 'Фото профиля обновлено.' };
  },

  async adminStats() {
    const s = loadState();
    const totalAnswers = s.quizResults.reduce((sum, r) => sum + Number(r.total || 0), 0);
    const correctAnswers = s.quizResults.reduce((sum, r) => sum + Number(r.correct || 0), 0);
    return {
      users: 0, words: s.words.length, categories: s.categories.length,
      favorites: s.favorites.length, quizResults: s.quizResults.length,
      learned: s.learned.length,
      accuracy: totalAnswers ? Math.round(correctAnswers / totalAnswers * 100) : 0
    };
  },

  async adminUsers() { return { page: 1, perPage: 20, total: 0, users: [] }; },
  async adminUpdateUser() { return { message: 'Недоступно в локальном режиме.' }; },
  async adminDeleteUser() { return { message: 'Недоступно в локальном режиме.' }; }
};

export default localAdapter;
