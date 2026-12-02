import {categories, starterWords} from './data.js';

const STORAGE_KEY = 'wordlangi.frontend.v1';
const today = () => new Date().toISOString().slice(0, 10);

export function createInitialState() {
  return {
    version: 1,
    words: starterWords.map(word => ({...word, custom:false})),
    categories: [...categories],
    favorites: [],
    learned: [],
    review: [],
    quizResults: [],
    activity: {},
    todayGoal: 30,
    todayCount: 0,
    dayKey: today(),
    user: {name:'Гость',email:'',interests:'',avatar:'',authenticated:false},
    settings: {theme:'light',dailyReminder:false}
  };
}

function validState(value) {
  return value && typeof value === 'object' && Array.isArray(value.words) &&
    Array.isArray(value.favorites) && Array.isArray(value.learned) &&
    Array.isArray(value.review) && Array.isArray(value.quizResults) &&
    value.words.every(word=>word&&typeof word==='object'&&typeof word.id==='string'&&typeof word.en==='string'&&typeof word.ru==='string'&&typeof word.cat==='string') &&
    value.favorites.every(id=>typeof id==='string') && value.learned.every(id=>typeof id==='string') &&
    value.review.every(item=>item&&typeof item.wordId==='string'&&typeof item.dueAt==='string') &&
    value.quizResults.every(result=>result&&Number.isFinite(Number(result.total))&&Number.isFinite(Number(result.correct))) &&
    value.user && typeof value.user === 'object';
}

export function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return saveState(createInitialState());
    const parsed = JSON.parse(raw);
    if (!validState(parsed)) return saveState(createInitialState());
    const base = createInitialState();
    const state = {...base, ...parsed, settings:{...base.settings,...(parsed.settings||{})}, user:{...base.user,...(parsed.user||{})}};
    if (!Array.isArray(state.categories) || !state.categories.every(category=>typeof category==='string')) state.categories = [...base.categories];
    if (!state.activity || typeof state.activity !== 'object' || Array.isArray(state.activity)) state.activity = {...base.activity};
    if (!Number.isFinite(Number(state.todayGoal)) || Number(state.todayGoal)<5) state.todayGoal = base.todayGoal;
    else state.todayGoal = Math.min(200,Number(state.todayGoal));
    if (!Number.isFinite(Number(state.todayCount)) || Number(state.todayCount)<0) state.todayCount = 0;
    else state.todayCount = Number(state.todayCount);
    for (const key of ['name','email','interests']) if (typeof state.user[key] !== 'string') state.user[key] = base.user[key];
    if (typeof state.user.avatar !== 'string' || (state.user.avatar && !/^data:image\/(jpeg|png|webp);base64,/i.test(state.user.avatar))) state.user.avatar = '';
    if (typeof state.user.authenticated !== 'boolean') state.user.authenticated = false;
    if (state.dayKey !== today()) { state.todayCount = 0; state.dayKey = today(); }
    saveState(state);
    return state;
  } catch {
    const clean = createInitialState();
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(clean)); } catch { /* Хранилище может быть отключено браузером. */ }
    return clean;
  }
}

export function saveState(state) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch { /* Приложение остаётся доступным без сохранения. */ }
  return state;
}

export function markActivity(state, words = 0) {
  const key = today();
  state.activity[key] = (state.activity[key] || 0) + 1;
  state.todayCount += words;
}

export function addWord(state, word) {
  const id = `custom-${Date.now().toString(36)}`;
  const item = {...word, id, custom:true, level:word.level || 'Средний'};
  state.words.unshift(item);
  state.review.unshift({wordId:id,dueAt:new Date().toISOString(),interval:0,stage:0});
  return item;
}

export function updateWord(state, id, updates) {
  const index = state.words.findIndex(word => word.id === id);
  if (index < 0) return false;
  state.words[index] = {...state.words[index],...updates};
  return true;
}

export function removeWord(state, id) {
  state.words = state.words.filter(word => word.id !== id);
  state.favorites = state.favorites.filter(wordId => wordId !== id);
  state.learned = state.learned.filter(wordId => wordId !== id);
  state.review = state.review.filter(item => item.wordId !== id);
}

export function toggleFavorite(state, id) {
  const exists = state.favorites.includes(id);
  state.favorites = exists ? state.favorites.filter(item => item !== id) : [...state.favorites,id];
  return !exists;
}

export function getToday() { return today(); }
