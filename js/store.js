/**
 * Единый слой данных для интерфейса WordLangi.
 *
 * Интерфейс всегда работает с одним и тем же объектом состояния. Отличие лишь в
 * источнике:
 *   • remote — данные приходят из базы через /api (полноценная авторизация,
 *     роли, общий словарь, прогресс в SQLite);
 *   • local  — сервер недоступен (например, сайт открыт через Live Server),
 *     и приложение продолжает работать на localStorage, как раньше.
 *
 * Наружу торчат только асинхронные методы. Если запрос в remote-режиме
 * завершается ошибкой, состояние не «уезжает» вперёд: метод бросает исключение,
 * а интерфейс показывает текст ошибки от сервера.
 */
import api, { ApiError } from './api.js';
import local from './local-adapter.js';
import {
  loadState, saveState, addWord, updateWord, removeWord,
  toggleFavorite, markActivity
} from './storage.js';
import { markLearned, rateReview } from './study.js';
import { recordQuizResult } from './quiz.js';

import { isLanguage } from './courses.js';

function guestLanguage() {
  try {
    const language = localStorage.getItem('wordlangi.guestLanguage');
    return isLanguage(language) ? language : 'en';
  } catch {
    return 'en';
  }
}

const GUEST_NAME = 'Гость';

/** Приводит id из data-атрибутов (всегда строка) к числу для remote-режима. */
const toId = value => (store.remote ? Number(value) : value);

/** Гостевой профиль: интерфейс рассчитывает на объект user с теми же полями. */
function guestUser() {
  return { id: null, name: GUEST_NAME, email: '', role: 'guest', interests: '', avatar: '', authenticated: false };
}

class Store {
  constructor() {
    this.remote = false;
    this.state = null;
    this.csrfToken = '';
    this.modeLabel = 'Сервер';
  }

  /* ------------------------------ загрузка ------------------------------ */

  /**
   * Первая загрузка. Пробуем API; если сервер не отвечает — переходим на
   * локальный режим и предупреждаем пользователя.
   */
  async init() {
    try {
      const data = await api.bootstrap(guestLanguage());
      this.remote = true;
      this.modeLabel = 'База данных';
      this.state = this.fromApi(data);
      return this.state;
    } catch (error) {
      this.remote = false;
      this.modeLabel = 'Локальный режим';
      this.state = local.loadState();
      this.state.user = this.state.user && this.state.user.authenticated ? this.state.user : guestUser();
      this.state.role = this.state.user.role || 'user';
      this.state.serverError = error instanceof ApiError ? error.message : 'Сервер недоступен.';
      return this.state;
    }
  }

  /** Ответ /api/bootstrap → форма состояния, к которой привык интерфейс. */
  fromApi(data) {
    const user = data.user
      ? {
        id: data.user.id,
        name: data.user.name || GUEST_NAME,
        email: data.user.email || '',
        role: data.user.role || 'user',
        roleDescription: data.user.roleDescription || '',
        interests: data.user.interests || '',
        avatar: data.user.avatar || '',
        dailyGoal: data.user.dailyGoal || 30,
        language: data.user.language || 'en',
        createdAt: data.user.createdAt,
        lastSeenAt: data.user.lastSeenAt,
        authenticated: true
      }
      : guestUser();

    return {
      words: data.words || [],
      categories: data.categories || [],
      allCategories: data.allCategories || data.categories || [],
      language: data.language || 'en',
      materials: data.materials || [],
      deckHistory: data.deckHistory || [],
      learnedHistory: data.learnedHistory || [],
      levels: data.levels || ['Лёгкий', 'Средний', 'Сложный'],
      favorites: (data.favorites || []).map(Number),
      learned: (data.learned || []).map(Number),
      review: (data.review || []).map(item => ({ ...item, wordId: Number(item.wordId) })),
      quizResults: data.quizResults || [],
      activity: data.activity || {},
      achievements: data.achievements || [],
      streak: Number(data.streak || 0),
      totalActivityDays: Number(data.totalActivityDays || 0),
      todayGoal: data.todayGoal || 30,
      todayCount: data.todayCount || 0,
      user,
      role: user.role,
      settings: data.settings || { theme: 'light', dailyReminder: false },
      serverError: ''
    };
  }

  /** Перезагрузить состояние с сервера (после входа, выхода или изменений). */
  async refresh() {
    if (!this.remote) { this.state = local.loadState(); return this.state; }
    const data = await api.bootstrap(guestLanguage());
    this.state = this.fromApi(data);
    return this.state;
  }

  /* ------------------------------ служебное ------------------------------ */

  get roles() { return this.state?.user?.role || 'guest'; }
  get isAdmin() { return this.state?.user?.role === 'admin'; }
  get isStaff() { return ['admin', 'moderator'].includes(this.state?.user?.role); }
  get isAuthed() { return Boolean(this.state?.user?.authenticated); }

  /** Сохранение в localStorage только в локальном режиме. */
  persist() {
    if (!this.remote) saveState(this.state);
  }

  /* ------------------------------ словарь ------------------------------ */

  async addWord(payload) {
    if (this.remote) {
      const word = await api.addWord(payload);
      this.state.words.unshift(word);
      if (!this.state.categories.includes(word.cat)) this.state.categories.push(word.cat);
      return word;
    }
    const word = addWord(this.state, payload);
    saveState(this.state);
    return word;
  }

  async updateWord(id, payload) {
    if (this.remote) {
      const word = await api.updateWord(Number(id), payload);
      const index = this.state.words.findIndex(item => Number(item.id) === Number(id));
      if (index >= 0) this.state.words[index] = word;
      if (!this.state.categories.includes(word.cat)) this.state.categories.push(word.cat);
      return word;
    }
    const ok = updateWord(this.state, id, payload);
    saveState(this.state);
    return ok;
  }

  async removeWord(id) {
    if (this.remote) {
      await api.deleteWord(Number(id));
      this.state.words = this.state.words.filter(word => Number(word.id) !== Number(id));
      this.state.favorites = this.state.favorites.filter(wordId => wordId !== Number(id));
      this.state.learned = this.state.learned.filter(wordId => wordId !== Number(id));
      this.state.review = this.state.review.filter(item => Number(item.wordId) !== Number(id));
      return true;
    }
    removeWord(this.state, id);
    saveState(this.state);
    return true;
  }

  /* ------------------------------ темы ------------------------------ */

  async addCategory(title) {
    if (this.remote) {
      const created = await api.addCategory(title);
      if (!this.state.allCategories.includes(created.title)) this.state.allCategories.push(created.title);
      return created;
    }
    if (this.state.categories.some(item => item.toLowerCase() === title.toLowerCase())) return null;
    this.state.categories.push(title);
    saveState(this.state);
    return { title };
  }

  async deleteCategory(title) {
    if (this.remote) {
      await api.deleteCategory(title);
      this.state.categories = this.state.categories.filter(item => item !== title);
      this.state.allCategories = this.state.allCategories.filter(item => item !== title);
      return true;
    }
    this.state.categories = this.state.categories.filter(item => item !== title);
    saveState(this.state);
    return true;
  }

  /* ------------------------------ избранное ------------------------------ */

  /** Возвращает true, если слово добавлено, и false, если убрано. */
  async toggleFavorite(id) {
    const numericId = toId(id);
    if (this.remote) {
      const exists = this.state.favorites.includes(numericId);
      if (exists) await api.removeFavorite(numericId);
      else await api.addFavorite(numericId);
      this.state.favorites = exists
        ? this.state.favorites.filter(wordId => wordId !== numericId)
        : [...this.state.favorites, numericId];
      return !exists;
    }
    const added = toggleFavorite(this.state, id);
    saveState(this.state);
    return added;
  }

  /* ------------------------------ обучение ------------------------------ */

  async markLearned(id) {
    const numericId = toId(id);
    if (this.remote) {
      await api.markLearned(numericId);
      if (!this.state.learned.includes(numericId)) this.state.learned.push(numericId);
      this.state.todayCount += 1;
      const day = new Date().toISOString().slice(0, 10);
      this.state.activity[day] = (this.state.activity[day] || 0) + 1;
      const item = this.state.review.find(entry => Number(entry.wordId) === numericId);
      const dueAt = new Date(Date.now() + 86_400_000).toISOString();
      if (item) { item.stage = Math.max(item.stage, 1); item.interval = Math.max(item.interval, 1); item.dueAt = dueAt; }
      else this.state.review.push({ wordId: numericId, dueAt, interval: 1, stage: 1 });
      return true;
    }
    markLearned(this.state, id);
    return true;
  }

  async rateReview(id, rating) {
    const numericId = toId(id);
    if (this.remote) {
      const result = await api.rateReview(numericId, rating);
      const dueAt = new Date(Date.now() + result.interval * 86_400_000).toISOString();
      const item = this.state.review.find(entry => Number(entry.wordId) === numericId);
      if (item) { item.interval = result.interval; item.stage += 1; item.dueAt = dueAt; }
      if (!this.state.learned.includes(numericId)) this.state.learned.push(numericId);
      this.state.todayCount += 1;
      const day = new Date().toISOString().slice(0, 10);
      this.state.activity[day] = (this.state.activity[day] || 0) + 1;
      return result;
    }
    rateReview(this.state, id, rating);
    return true;
  }

  /** Итог теста: total/correct/type берутся из объекта квиза. */
  async saveQuizResult(quiz) {
    const payload = { type: quiz.type, total: quiz.questions.length, correct: quiz.correct };
    if (this.remote) {
      const saved = await api.saveQuizResult({
        ...payload, title: quiz.title, level: quiz.level, materialId: quiz.materialId,
        attemptKey: quiz.attemptKey,
        answers: quiz.answers.map(({ wordId, answer }) => ({ wordId, answer }))
      });
      this.state.quizResults.unshift(saved);
      const day = new Date().toISOString().slice(0, 10);
      this.state.activity[day] = (this.state.activity[day] || 0) + 1;
      return saved;
    }
    return recordQuizResult(this.state, quiz);
  }

  /* ------------------------------ профиль ------------------------------ */

  async changeLanguage(language) {
    if (!this.remote) throw new ApiError('Для выбора языка запустите сервер WordLangi.');
    if (this.isAuthed) await api.saveProfile({ language });
    else localStorage.setItem('wordlangi.guestLanguage', language);
    return this.refresh();
  }

  async completeDeck(materialId) {
    await api.completeDeck(materialId);
    return this.refresh();
  }

  async addMaterial(payload) {
    const material = await api.addMaterial(payload);
    this.state.materials.push(material);
    return material;
  }

  async login(credentials) {
    if (this.remote) {
      const data = await api.login(credentials);
      await this.refresh();
      return this.state.user;
    }
    const user = await local.login(credentials);
    this.state = local.loadState();
    return user;
  }

  async register(payload) {
    if (this.remote) {
      const data = await api.register(payload);
      await this.refresh();
      return this.state.user;
    }
    const user = await local.register(payload);
    this.state = local.loadState();
    return user;
  }

  async logout() {
    if (this.remote) {
      await api.logout();
      this.state = this.fromApi(await api.bootstrap(guestLanguage()));
      return this.state.user;
    }
    this.state.user.authenticated = false;
    saveState(this.state);
    return this.state.user;
  }

  async saveProfile(payload) {
    if (this.remote) {
      const data = await api.saveProfile(payload);
      this.state.user = { ...this.state.user, ...this.fromApi(await api.bootstrap(guestLanguage())).user };
      this.state.todayGoal = Number(payload.dailyGoal) || this.state.todayGoal;
      if (payload.dailyReminder !== undefined) this.state.settings.dailyReminder = Boolean(payload.dailyReminder);
      return data.user;
    }
    await local.saveProfile(payload);
    this.state = local.loadState();
    return this.state.user;
  }

  async setAvatar(dataUrl) {
    if (this.remote) {
      const data = await api.setAvatar(dataUrl);
      this.state.user.avatar = dataUrl;
      return data.user;
    }
    await local.setAvatar(dataUrl);
    this.state.user.avatar = dataUrl;
    saveState(this.state);
    return this.state.user;
  }

  /* ------------------------------ админ ------------------------------ */

  async adminStats() {
    if (this.remote) return api.adminStats();
    return local.adminStats(this.state);
  }

  async adminUsers(query = '', page = 1) {
    return api.adminUsers({ query, page });
  }

  async adminUser(id) {
    return api.adminUser(id);
  }

  async adminResetProgress(id) {
    return api.adminResetProgress(id);
  }

  async adminUpdateUser(id, payload) {
    if (this.remote) {
      const data = await api.adminUpdateUser(Number(id), payload);
      return data.user;
    }
    return local.adminUpdateUser(id, payload);
  }

  async adminDeleteUser(id) {
    if (this.remote) {
      await api.adminDeleteUser(Number(id));
      return true;
    }
    return local.adminDeleteUser(id);
  }
}

export const store = new Store();

/** Единый обработчик ошибок API: превращает исключение в текст для уведомления. */
export function describeError(error) {
  if (error instanceof ApiError) {
    if (error.status === 401) return 'Нужно войти в профиль — данные хранятся на сервере.';
    if (error.status === 403) return error.message;
    if (error.status === 429) return error.message;
    return error.message;
  }
  return 'Не получилось выполнить действие. Попробуйте ещё раз.';
}

export default store;
