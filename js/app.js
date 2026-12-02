import { store, describeError } from './store.js';
import { selectWords, getWord } from './dictionary.js';
import { makeQuiz, choicesFor, checkTypedAnswer, quizPool, quizResult, shuffle } from './quiz.js';
import { languages, quizFormats, levels } from './courses.js';
import { getStatistics } from './statistics.js';
import { saveState } from './storage.js';

let state = null;
const page = document.body.dataset.page || 'home';
const app = document.querySelector('#app');
let cardIndex = 0, quiz = null, quizFeedback = null, quizFinished = false, lastQuizResult = null, quizSaving = false, quizSaveError = '';
let achievementSort = 'all';
let searchTerm = '', selectedCategory = '', usersSearch = '', adminPage = 1, adminUsersData = null, adminUser = null;
const icon = name => ({
  heart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M20.8 8.7c0 4.3-8.8 10-8.8 10s-8.8-5.7-8.8-10A4.7 4.7 0 0 1 12 6.3a4.7 4.7 0 0 1 8.8 2.4Z"/></svg>',
  book: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v17H6.5A2.5 2.5 0 0 1 4 17.5zM4 16a2.5 2.5 0 0 1 2.5-2.5H20"/></svg>',
  grid: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="3" width="8" height="8" rx="2"/><rect x="13" y="3" width="8" height="8" rx="2"/><rect x="3" y="13" width="8" height="8" rx="2"/><rect x="13" y="13" width="8" height="8" rx="2"/></svg>',
  chart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M3 3v18h18M8 15l4-5 4 3 5-7"/></svg>',
  user: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>',
  search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="10.8" cy="10.8" r="6.8"/><path d="m16 16 5 5"/></svg>',
  arrow: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 12h14m-6-6 6 6-6 6"/></svg>',
  flash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M13 2 4 14h7l-1 8 10-13h-7z"/></svg>',
  menu: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 6h16M4 12h16M4 18h16"/></svg>',
  close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m6 6 12 12M18 6 6 18"/></svg>',
  layers: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="m12 3 9 5-9 5-9-5zM3 12l9 5 9-5M3 16l9 5 9-5"/></svg>',
  plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 5v14M5 12h14"/></svg>',
  sound: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M11 5 6 9H3v6h3l5 4zM15.5 8.5a5 5 0 0 1 0 7m3-10a9 9 0 0 1 0 13"/></svg>'
}[name] || '');
const pages = [['home', 'index.html', 'Главная', 'grid'], ['favorites', 'favorites.html', 'Избранное', 'heart'], ['dictionary', 'dictionary.html', 'Словарь', 'book'], ['cards', 'cards.html', 'Карточки', 'layers'], ['tests', 'tests.html', 'Тесты', 'flash'], ['repetition', 'repetition.html', 'Повторение', 'chart'], ['statistics', 'statistics.html', 'Статистика', 'chart'], ['achievements', 'achievements.html', 'Достижения', 'flash'], ['profile', 'profile.html', 'Профиль', 'user']];
const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
const pageLink = id => pages.find(item => item[0] === id)?.[1] || '#';
const wordFor = id => getWord(state, id);
function notify(message) { const box = document.querySelector('.notice'); if (!box) return; box.textContent = message; box.classList.add('show'); clearTimeout(notify.timer); notify.timer = setTimeout(() => box.classList.remove('show'), 2600) }
function logo() { return `<img class="brand-logo" src="access/image/logotips.png" alt="WordLangi" width="180" height="120">` }
function avatarFor(user) {
  const initials = user.name.trim().split(/\s+/).slice(0, 2).map(part => part[0] || '').join('').toUpperCase();
  return user.avatar ? `<img class="avatar-photo" src="${esc(user.avatar)}" alt="">` : esc(initials);
}

function languageOptions(selected) {
  return Object.entries(languages).map(([key, label]) =>
    `<option value="${key}" ${key === selected ? 'selected' : ''}>${label}</option>`
  ).join('');
}

function header() { return `<header class="topbar"><div class="shell nav"><a class="brand" href="index.html" aria-label="WordLangi — главная">${logo()}</a><button class="icon-btn menu-toggle" data-action="menu" aria-label="Открыть меню">${icon('menu')}</button><nav class="nav-links" aria-label="Основная навигация">${[['favorites', 'Избранное'], ['dictionary', 'Словарь']].map(([id, title]) => `<a class="nav-link ${page === id ? 'active' : ''}" href="${pageLink(id)}">${icon(id === 'favorites' ? 'heart' : 'book')}${title}</a>`).join('')}<div class="drop-wrap"><button class="nav-drop ${['cards', 'tests', 'repetition'].includes(page) ? 'active' : ''}" data-action="dropdown">${icon('grid')}Задания <span>⌄</span></button><div class="drop-menu"><a href="cards.html">Карточки</a><a href="tests.html">Тесты</a><a href="repetition.html">Повторение</a></div></div><a class="nav-link ${page === 'statistics' ? 'active' : ''}" href="statistics.html">${icon('chart')}Статистика</a><a class="nav-link ${page === 'achievements' ? 'active' : ''}" href="achievements.html">${icon('flash')}Достижения</a>${store.isStaff && page !== 'admin' ? '<a href="admin.html" class="nav-link mobile-admin-link">Админ-панель</a>' : ''}</nav>${store.isAuthed ? `<a class="nav-link nav-profile mobile-profile" href="profile.html"><span class="avatar avatar-small">${avatarFor(state.user)}</span>${esc(state.user.name.split(' ')[0])}</a>` : ''}<div class="goal-mini"><div class="goal-head"><b>Цель дня</b><span>${state.todayCount} / ${state.todayGoal}</span></div><div class="progress"><span style="width:${Math.min(100, Math.round(state.todayCount / state.todayGoal * 100))}%"></span></div></div><div class="nav-actions">${state.user.authenticated ? `${store.isStaff && page !== 'admin' ? '<a href="admin.html" class="nav-link admin-return">Админ-панель</a>' : ''}<a href="profile.html" class="nav-link nav-profile"><span class="avatar avatar-small">${avatarFor(state.user)}</span>${esc(state.user.name.split(' ')[0])}</a><button class="btn btn-soft" data-action="logout">Выйти</button>` : `<a href="login.html" class="nav-link">Войти</a><a class="btn" href="register.html">Регистрация ${icon('arrow')}</a>`}</div></div></header><nav class="mobile-nav">${[['home', 'Главная'], ['dictionary', 'Словарь'], ['cards', 'Карточки'], ['favorites', 'Избранное'], ['achievements', 'Ачивки'], ['profile', 'Профиль']].map(([id, title]) => `<a class="${page === id ? 'active' : ''}" href="${pageLink(id)}">${icon(pages.find(x => x[0] === id)[3])}<span>${title}</span></a>`).join('')}</nav>` }
function footer() { return `<footer class="footer"><div class="shell footer-inner"><a class="brand" href="index.html">${logo()}</a><div class="footer-copy"><strong>WordLangi</strong><span>Открывай новые слова. Расширяй свой мир.</span></div><div class="footer-links"><a href="dictionary.html">Словарь</a><a href="cards.html">Карточки</a><a href="achievements.html">Достижения</a><a href="profile.html">Профиль</a></div><span class="footer-note">© ${new Date().getFullYear()} WordLangi</span></div></footer><div class="notice" role="status" aria-live="polite"></div><dialog class="modal" id="word-modal"><form id="word-form" method="dialog"><div class="modal-head"><h2 class="modal-title">Новое слово</h2><button type="button" class="icon-btn" data-action="close-modal" aria-label="Закрыть">×</button></div><input type="hidden" name="id"><label class="field"><span>Слово</span><input class="input" name="en" required maxlength="50" ></label><label class="field"><span>Перевод</span><input class="input" name="ru" required maxlength="100" placeholder="любознательный"></label><label class="field"><span>Транскрипция</span><input class="input" name="phon" maxlength="60" placeholder="/ˈkjʊə.ri.əs/"></label><label class="field"><span>Пример предложения</span><input class="input" name="ex" maxlength="180" ></label><div class="form-row"><label class="field"><span>Категория</span><select class="input" name="cat">${(state.allCategories || state.categories).map(cat => `<option>${esc(cat)}</option>`).join('')}<option value="__new">+ Новая категория…</option></select></label><label class="field"><span>Уровень</span><select class="input" name="level"><option>Лёгкий</option><option selected>Средний</option><option>Сложный</option></select></label></div><button class="btn" type="submit">Сохранить слово ${icon('arrow')}</button></form></dialog><dialog class="modal" id="profile-modal"><form id="profile-form" method="dialog"><div class="modal-head"><h2 class="modal-title">Мой профиль</h2><button type="button" class="icon-btn" data-action="close-modal">×</button></div><label class="field"><span>Имя</span><input class="input" name="name" required maxlength="60" value="${esc(state.user.name)}"></label><label class="field"><span>Интересы</span><input class="input" name="interests" maxlength="100" value="${esc(state.user.interests)}"></label><label class="field"><span>Ежедневная цель, слов</span><input class="input" name="goal" type="number" min="5" max="200" value="${state.todayGoal}"></label><label class="check-line"><input name="reminder" type="checkbox" ${state.settings.dailyReminder ? 'checked' : ''}> Напоминать о занятии на этом устройстве</label><button class="btn" type="submit">Сохранить изменения</button></form></dialog></div>` }
function intro(title, description, action = '') { return `<div class="page-intro"><div><div class="eyebrow">WORDLANGI · ТВОЙ ТЕМП</div><h1 class="page-title">${title}</h1><p class="page-subtitle">${description}</p></div>${action}</div>` }
function wordCard(word, { admin = false } = {}) { const fav = state.favorites.includes(word.id); return `<article class="word-card" data-word-id="${esc(word.id)}"><div class="word-card-head"><div><h3>${esc(word.en)}</h3><span class="phonetic">${esc(word.phon || 'Транскрипция не добавлена')}</span></div><button class="heart ${fav ? 'active' : ''}" data-action="favorite" data-id="${esc(word.id)}" aria-label="${fav ? 'Убрать из' : 'Добавить в'} избранное" title="Избранное">${icon('heart')}</button></div><div class="word-translation">${esc(word.ru)}</div><p class="example">“${esc(word.ex || 'Для этого слова пока нет примера.')}”</p><div class="word-card-foot"><span class="tag">${esc(word.cat)}</span>${word.custom || admin ? `<div class="row-actions"><button class="text-action" data-action="edit-word" data-id="${esc(word.id)}">Изменить</button><button class="text-action danger" data-action="delete-word" data-id="${esc(word.id)}">Удалить</button></div>` : ''}</div></article>` }
function categoryOptions(selected = '') { return `<option value="">Все темы</option>${state.categories.map(cat => `<option ${cat === selected ? 'selected' : ''}>${esc(cat)}</option>`).join('')}` }
function dictionaryResults(list, favoritesOnly) {
  const empty = !list.length && `<div class="empty-state">
    ${favoritesOnly ? '' : '<span class="empty-illustration">' + icon('book') + '</span>'}
    <h2>${favoritesOnly && !searchTerm && !selectedCategory ? 'Избранное пока пустое' : 'Ничего не нашлось'}</h2>
    <p>${favoritesOnly && !searchTerm && !selectedCategory
      ? (store.isAuthed ? 'Отмечайте слова сердечком — они появятся здесь.' : 'Войди в профиль, чтобы сохранять слова в избранном.')
      : 'Измени запрос или тему и попробуй снова.'}</p>
  </div>`;
  return `<div class="word-grid">${list.map(word => wordCard(word)).join('')}</div>${empty || ''}`;
}

function dictionaryView(favoritesOnly = false) {
  const list = selectWords(state, { query: searchTerm, category: selectedCategory, favoritesOnly });
  return `<main class="shell main">${intro(favoritesOnly ? 'Избранное' : 'Словарь',
    favoritesOnly ? 'Собирайте слова, к которым хочется возвращаться. Ищите их здесь и запускайте тренировку.'
      : 'Ищите слова по смыслу и теме, открывайте примеры и добавляйте свои — так словарь будет расти вместе с вами.',
    favoritesOnly ? `<a href="cards.html?favorites=1" class="btn">Учить избранное ${icon('arrow')}</a>`
      : `<button class="btn" data-action="add-word">${icon('plus')} Добавить своё слово</button>`)}
    <div class="page-tools"><label class="search-wrap">${icon('search')}
      <input class="input" data-search placeholder="Слово или перевод" value="${esc(searchTerm)}" aria-label="Поиск по словам">
    </label><select class="input category-select" data-category aria-label="Фильтр по теме">${categoryOptions(selectedCategory)}</select></div>
    <div class="filters">${['Все темы', ...state.categories].map(cat => `<button class="filter-chip ${(!selectedCategory && cat === 'Все темы') || selectedCategory === cat ? 'active' : ''}" data-action="category" data-value="${cat === 'Все темы' ? '' : esc(cat)}">${esc(cat)}</button>`).join('')}
    <span class="filter-count">${list.length} слов</span></div>
    <div id="dictionary-results">${dictionaryResults(list, favoritesOnly)}</div>
  </main>`;
}
function home() {
  const done = state.learned.map(wordFor).filter(Boolean).slice(-4).reverse();
  const progress = Math.min(100, Math.round(state.todayCount / state.todayGoal * 100));
  const directions = [['cards', 'layers', 'Карточки', 'Вспоминай слово до того, как перевернёшь карточку.', 'Открыть карточки'], ['tests', 'flash', 'Тесты', 'Проверь себя в трёх коротких форматах.', 'Выбрать тест'], ['repetition', 'chart', 'Повторение', 'Вернись к словам, которым нужна ещё одна встреча.', 'К повторению']];
  const directionCards = directions.map(([id, ic, title, desc, label]) => `<a class="learning-card" href="${pageLink(id)}"><span class="learning-icon">${icon(ic)}</span><h3>${title}</h3><p>${desc}</p><span class="card-foot">${label} ${icon('arrow')}</span></a>`).join('');
  const recent = done.map(word => `<div class="word-row"><span class="word-main"><b>${esc(word.en)}</b><small>${esc(word.phon)}</small></span><span class="translation">${esc(word.ru)}</span><span class="tag">${esc(word.cat)}</span></div>`).join('');
  const activityMessage = Object.keys(state.activity).length ? 'Сегодня уже есть активность. Продолжай в своём темпе.' : 'Новая неделя — хороший момент начать свою серию.';
  return `<main class="shell main"><section class="hero"><div class="hero-content"><div class="eyebrow light">СЛОВА, КОТОРЫЕ ОТКРЫВАЮТ МИР</div><h1>Сегодня тебе<br>по силам больше.</h1><p>Короткая практика, любимые темы и чуть-чуть любопытства. Начнём с нескольких слов?</p><a class="btn" href="cards.html">Продолжить занятие ${icon('arrow')}</a></div><div class="hero-art" aria-hidden="true"><span class="hero-orbit orbit-one"></span><span class="hero-orbit orbit-two"></span><span class="hero-symbol symbol-ja">あ</span><span class="hero-symbol symbol-ko">한</span><span class="hero-symbol symbol-fr">é</span><span class="hero-symbol symbol-en">Aa</span><span class="hero-sticker">HELLO! <b>✳</b></span><span class="hero-book">文</span><span class="hero-spark">✦</span></div></section><section class="section"><div class="section-head"><div><h2>Привет, ${esc(state.user.name.split(' ')[0])}!</h2><p>Заглянем в слова, которые сегодня сделают тебя чуточку увереннее?</p></div><a class="text-link" href="profile.html">Мой профиль ${icon('arrow')}</a></div><div class="learning-grid">${directionCards}</div></section><section class="section dashboard-grid"><div class="card goal-card"><div class="section-head"><div><h2>Цель на сегодня</h2><p>Уже ${state.todayCount} слов — осталось ${Math.max(0, state.todayGoal - state.todayCount)}.</p></div><span class="tag">${progress}%</span></div><div class="streak"><div class="streak-number">${state.todayCount}<small> / ${state.todayGoal} слов</small></div><a href="profile.html" class="icon-btn" title="Изменить цель">${icon('flash')}</a></div><div class="progress"><span style="width:${progress}%"></span></div><p class="page-subtitle">Каждое знакомое слово — маленькая победа.</p></div><div class="card"><h3 style="margin:0">Твой ритм</h3><p class="page-subtitle">${activityMessage}</p><div class="week">${weekDays()}</div></div></section><section class="section"><div class="section-head"><div><h2>Недавно встречались</h2><p>Повторение знакомых слов — часть обучения.</p></div><a class="text-link" href="dictionary.html">Весь словарь ${icon('arrow')}</a></div><div class="card">${recent || "<div class='empty-small'>Здесь появятся слова после первых занятий. <a href='cards.html'>Начать учиться →</a></div>"}</div></section><section class="section"><div class="stat-row">${statCards()}</div></section></main>`;
}

function weekDays() { const labels = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс']; const now = new Date(); const monday = new Date(now); monday.setDate(now.getDate() - ((now.getDay() + 6) % 7)); return labels.map((label, index) => { const date = new Date(monday); date.setDate(monday.getDate() + index); const key = date.toISOString().slice(0, 10); const active = Boolean(state.activity[key]) || (key === new Date().toISOString().slice(0, 10) && state.todayCount > 0); return `<span class="day ${active ? 'done' : ''}"><i>${active ? '✓' : ''}</i>${label}</span>` }).join('') }
function statCards() { const stats = getStatistics(state); return [[stats.learnedWords, 'слов выучено'], [stats.testsCompleted, 'тестов пройдено'], [stats.accuracy + '%', 'верных ответов']].map(([value, label]) => `<div class="stat-item"><strong>${value}</strong><span>${label}</span></div>`).join('') }
function quizAccuracy() { return getStatistics(state).accuracy }
const cardParams = new URLSearchParams(location.search);

function wordsForMaterial(material) {
  return (material?.wordIds || []).map(wordFor).filter(Boolean);
}

function currentDeck() {
  const history = (state.deckHistory || []).find(deck => String(deck.id) === cardParams.get('history'));
  if (history) return { title: history.title, words: history.words, history: true };
  if (cardParams.has('history')) return null;
  if (cardParams.get('favorites') === '1') {
    return { title: 'Карточки из избранного', words: state.favorites.map(wordFor).filter(Boolean) };
  }
  const material = (state.materials || []).find(item => item.kind === 'cards' && String(item.id) === cardParams.get('deck'));
  if (!material) return null;
  const completed = (state.deckHistory || []).some(deck => deck.id === material.id);
  return completed ? null : { ...material, words: wordsForMaterial(material) };
}

function cards() {
  const deck = currentDeck();
  if (!deck) {
    const completed = new Set((state.deckHistory || []).map(item => item.id));
    const available = (state.materials || []).filter(item => item.kind === 'cards' && !completed.has(item.id))
      .map(item => ({ ...item, words: wordsForMaterial(item) })).filter(item => item.words.length);
    return `<main class="shell main">${intro('Карточки', 'Выбери тему и попробуй вспомнить перевод, прежде чем открыть ответ.',
      '<a class="btn btn-soft" href="repetition.html">Повторение</a>')}
      <div class="word-grid">${available.map(item => `<article class="word-card"><h3>${esc(item.title)}</h3>
        <p>${item.words.length} слов</p><a class="btn" href="cards.html?deck=${item.id}">Открыть ${icon('arrow')}</a></article>`).join('')}</div>
      ${available.length ? '' : '<div class="empty-state">Нет доступных наборов. Пройденные наборы доступны в разделе «Повторение».</div>'}
    </main>`;
  }
  const words = deck.words;
  if (!words.length) {
    return `<main class="shell main">${intro(esc(deck.title), 'В этом наборе пока нет слов.', '<a class="btn btn-soft" href="cards.html">Все наборы</a>')}</main>`;
  }

  cardIndex = Math.max(0, Math.min(cardIndex, words.length - 1));
  const word = words[cardIndex];
  const learned = state.learned.includes(word.id);
  const fav = state.favorites.includes(word.id);
  const canFinish = deck.id && store.isAuthed && words.every(item => state.learned.includes(item.id));
  return `<main class="shell main">${intro(esc(deck.title), deck.history ? 'Пройденный набор карточек.' : 'Вспомни перевод и нажми на карточку, чтобы проверить себя.',
    `<a class="btn btn-soft" href="${deck.history ? 'repetition.html' : 'cards.html'}">${deck.history ? 'К истории' : 'Все наборы'}</a>`)}
    <div class="study-layout"><section>
      <button class="flashcard" data-action="flip" aria-label="Показать перевод" aria-pressed="false">
        <span class="counter">СЛОВО <b>${cardIndex + 1}</b> / ${words.length}</span>
        <span class="card-front"><strong>${esc(word.en)}</strong><span class="phonetic">${esc(word.phon)}</span>
          <span class="card-flip-hint">Показать перевод <span>↗</span></span></span>
        <span class="card-back" hidden><span class="tag">ПЕРЕВОД</span><strong>${esc(word.ru)}</strong>
          ${word.ex ? `<span class="example">“${esc(word.ex)}”</span>` : ''}</span>
      </button>
      <div class="flash-actions">
        <button class="btn btn-soft" data-action="card-prev" ${cardIndex === 0 ? 'disabled' : ''}>← Назад</button>
        ${deck.history ? '' : `
          <button class="btn btn-soft" data-action="speak" data-id="${esc(word.id)}" aria-label="Послушать произношение">${icon('sound')}</button>
          <button class="btn btn-soft ${fav ? 'is-active' : ''}" data-action="favorite" data-id="${esc(word.id)}">${icon('heart')} ${fav ? 'В избранном' : 'В избранное'}</button>
          <button class="btn" data-action="learn-word" data-id="${esc(word.id)}" ${learned ? 'disabled' : ''}>${learned ? 'Уже выучено ✓' : 'Отметить изученным'}</button>`}
        <button class="btn" data-action="card-next" ${cardIndex === words.length - 1 ? 'disabled' : ''}>Дальше ${icon('arrow')}</button>
        ${canFinish ? '<button class="btn" data-action="complete-deck">Завершить набор ✓</button>' : ''}
      </div><div class="progress study-progress"><span style="width:${Math.round((cardIndex + 1) / words.length * 100)}%"></span></div>
    </section><aside class="card side-info"><h3>${deck.history ? 'Повторение' : 'Прогресс в наборе'}</h3>
      <div class="stat-item"><strong>${deck.history ? words.length : words.filter(item => state.learned.includes(item.id)).length} / ${words.length}</strong><span>слов изучено</span></div>
      <a class="text-link" href="repetition.html">История занятий ${icon('arrow')}</a>
    </aside></div>
  </main>`;
}

function repetition() {
  const decks = state.deckHistory || [];
  const deckWords = new Set(decks.flatMap(deck => deck.words.map(word => word.id)));
  const learned = (state.learnedHistory || []).filter(item => !deckWords.has(item.wordId) && wordFor(item.wordId));
  const dateText = value => new Date(value).toLocaleDateString('ru-RU');
  return `<main class="shell main">${intro('Повторение', 'Вернись к пройденным карточкам и проверь ответы в прошлых тестах.')}
    <section class="card"><div class="section-head"><h2>Карточки</h2><a class="text-link" href="cards.html">Все наборы ${icon('arrow')}</a></div>
    ${decks.map(deck => `<div class="word-row"><b>${esc(deck.title)} · ${deck.words.length} слов</b>
      <span>${dateText(deck.date)}</span><a class="text-link" href="cards.html?history=${deck.id}">Повторить ${icon('arrow')}</a></div>`).join('')}
    ${learned.length ? `<details class="history-entry"><summary>Изученные слова · ${learned.length}</summary>
      ${[...learned].reverse().map(item => {
        const word = wordFor(item.wordId);
        return `<details class="history-entry"><summary>${esc(word.en)} · ${dateText(item.date)}</summary><p>${esc(word.ru)}</p></details>`;
      }).join('')}</details>` : ''}
    ${decks.length || learned.length ? '' : '<div class="empty-small">История карточек пока пуста.</div>'}</section>
    <section class="card section"><div class="section-head"><h2>Тесты</h2><a class="text-link" href="tests.html">Все тесты ${icon('arrow')}</a></div>
    ${state.quizResults.map(result => `<details class="history-entry"><summary>${esc(result.title || quizFormats[result.type])} · ${result.correct} из ${result.total} · ${dateText(result.date)}</summary>
      ${result.answers?.length ? result.answers.map(answer => `<div class="history-answer"><b>${esc(answer.word)}</b>
        <span>${answer.correct ? 'Верно ✓' : 'Неверно ✗'} · Твой ответ: ${esc(answer.answer)}</span>
        <span>Правильный ответ: ${esc(answer.expected)}</span></div>`).join('') : '<p>Для этой попытки сохранился общий результат.</p>'}
    </details>`).join('') || '<div class="empty-small">История тестов пока пуста.</div>'}</section>
  </main>`;
}

function tests() {
  if (quizFinished) return quizResultView();
  if (quiz) return quizView();
  const materials = (state.materials || []).filter(item => item.kind !== 'cards' && wordsForMaterial(item).length);
  const topics = [...new Set(materials.map(item => item.category))];
  return `<main class="shell main">${intro('Тесты без оценок', 'Выбери готовый тест или настрой тему, сложность и число заданий.')}
    <form class="card quiz-setup" id="quiz-setup">
      <h2>Настроить тест</h2>
      <div class="form-row"><label class="field"><span>Формат</span><select class="input" name="type">
        ${Object.entries(quizFormats).map(([value, label]) => `<option value="${value}">${label}</option>`).join('')}
      </select></label><label class="field"><span>Тема</span><select class="input" name="category">${categoryOptions()}</select></label></div>
      <div class="form-row"><label class="field"><span>Сложность</span><select class="input" name="level">
        <option value="">Любой уровень</option>${levels.map(level => `<option>${level}</option>`).join('')}
      </select></label><label class="field"><span>Количество слов</span><select class="input" name="count"></select></label></div>
      <p class="form-error" aria-live="polite"></p>
      <button class="btn">Начать тест ${icon('arrow')}</button>
    </form>
    <section class="section"><div class="section-head"><h2>Готовые тесты</h2></div><div class="word-grid">
      ${topics.map(topic => `<article class="word-card"><h3>${esc(topic)}</h3><div class="ready-tests">
        ${materials.filter(item => item.category === topic).map(item => `<button class="btn btn-soft" data-action="preset-quiz" data-id="${item.id}">
          ${esc(item.title.startsWith(topic + ' — ') ? item.title.slice(topic.length + 3) : item.title)} · ${wordsForMaterial(item).length}
        </button>`).join('')}</div></article>`).join('')}
    </div></section>
  </main>`;
}

function updateQuizCounts(form) {
  const values = new FormData(form);
  const available = quizPool(state, { category: values.get('category'), level: values.get('level') }).length;
  const existing = Number(values.get('count'));
  const minimum = values.get('type') === 'matching' ? 2 : 1;
  const sizes = [5, 8, 12, 16, 20].filter(size => size <= available);
  if (!sizes.length && available >= minimum) sizes.push(available);
  form.elements.count.innerHTML = sizes.map(size => `<option value="${size}">${size}</option>`).join('');
  form.elements.count.disabled = !sizes.length;
  form.querySelector('button').disabled = !sizes.length;
  if (sizes.includes(existing)) form.elements.count.value = existing;
  else if (sizes.includes(12)) form.elements.count.value = 12;
  form.querySelector('.form-error').textContent = sizes.length ? '' : 'Для этих настроек недостаточно слов.';
}

function startQuiz(options) {
  quiz = makeQuiz(state, options);
  if (!quiz) { notify('Для этих настроек недостаточно слов.'); return }
  quizFinished = false;
  quizFeedback = null;
  quizSaveError = '';
  render();
}

function quizView() {
  const total = quiz.questions.length;
  const matching = quiz.type === 'matching';
  const typing = quiz.type === 'typing';
  const current = quiz.questions[quiz.index];
  const title = matching ? 'Найди пары' : typing ? 'Вспомни перевод' : 'Выбери перевод';
  if (!matching && !typing && !quiz.answerOptions) quiz.answerOptions = choicesFor(state, current);
  return `<main class="shell main">${intro(title, 'После ответа ты увидишь результат.')}
    <div class="quiz-layout"><div class="quiz-progress"><span>${matching ? 'Пары' : 'Вопрос'} ${Math.min(total, quiz.index + 1)} из ${total}</span>
      <span>${esc(quiz.category || 'Все темы')} · ${esc(quiz.level || 'любой уровень')}</span></div>
      <div class="progress"><span class="quiz-bar" style="width:${Math.round(quiz.answers.length / total * 100)}%"></span></div>
      <section class="card question-card"><h2 class="question">${matching ? 'Подбери пары' : `Как переводится «${esc(current.en)}»?`}</h2>
        ${matching ? matchingBlock() : typing ? `<form id="answer-form"><label class="field"><span>Твой вариант</span>
          <input class="input" name="answer" autocomplete="off" maxlength="160" required ${quizFeedback ? 'disabled' : 'autofocus'} value="${esc(quizFeedback ? quiz.answers.at(-1)?.answer : '')}" placeholder="Перевод на русском">
        </label><button class="btn" ${quizFeedback ? 'disabled' : ''}>Проверить ${icon('arrow')}</button></form>`
          : `<div class="answers">${quiz.answerOptions.map((answer, index) => `<button class="answer-option" data-action="choose-answer"
            data-value="${esc(answer)}" ${quizFeedback ? 'disabled' : ''}><span class="letter">${'ABCD'[index]}</span>${esc(answer)}</button>`).join('')}</div>`}
        <div class="quiz-feedback ${quizFeedback ? 'show' : ''} ${quizFeedback?.correct ? 'correct' : 'wrong'}" aria-live="polite">${esc(quizFeedback?.message || '')}</div>
        <div class="quiz-bottom"><span class="quiz-score">Верных: ${quiz.correct}</span>
          ${quizFeedback ? `<button class="btn" data-action="quiz-next">${quiz.answers.length >= total ? 'Результат' : matching ? 'Следующие пары' : 'Следующий вопрос'} ${icon('arrow')}</button>` : ''}
        </div>
      </section></div></main>`;
}

function matchingBlock() {
  const group = quiz.questions.slice(quiz.index, quiz.index + 4);
  if (!quiz.matchOptions) quiz.matchOptions = shuffle([...new Set(group.map(word => word.ru))]);
  return `<div class="matching-list">${group.map((word, index) => {
    const recorded = quizFeedback && quiz.answers[quiz.index + index];
    return `<label class="match-row"><strong>${esc(word.en)}</strong><select class="input match-answer" ${recorded ? 'disabled' : ''}>
      <option value="">Выбери перевод</option>${quiz.matchOptions.map(option => `<option ${recorded?.answer === option ? 'selected' : ''}>${esc(option)}</option>`).join('')}
    </select></label>`;
  }).join('')}</div>${quizFeedback ? '' : `<button class="btn" data-action="check-matches">Проверить пары ${icon('arrow')}</button>`}`;
}

function addAnswer(word, answer, correct) {
  quiz.answers.push({ wordId: word.id, word: word.en, answer, expected: word.ru, correct });
  if (correct) quiz.correct++;
}

async function finishQuiz() {
  if (quizSaving || !quiz) return;
  quizSaving = true;
  quizFinished = true;
  quizSaveError = '';
  lastQuizResult = quizResult(quiz);
  render();
  try {
    if (store.isAuthed) lastQuizResult = await store.saveQuizResult(quiz);
    quiz = null;
  } catch (error) {
    quizSaveError = describeError(error);
  } finally {
    quizSaving = false;
    render();
  }
}

function quizResultView() {
  const result = lastQuizResult;
  return `<main class="shell main"><section class="card result-card">
    <div class="result-confetti">✳</div><div class="eyebrow">ТЕСТ ЗАВЕРШЁН</div>
    <h1>${result.correct === result.total ? 'Блестяще!' : 'Хорошая практика!'}</h1>
    <p>Верных ответов: <strong>${result.correct} из ${result.total}</strong> · ${Math.round(result.correct / result.total * 100)}%</p>
    <div class="result-score">${result.correct}<small> / ${result.total}</small></div>
    ${quizSaving ? '<p role="status">Сохраняем результат…</p>' : ''}
    ${quizSaveError ? `<p class="form-error">${esc(quizSaveError)}</p>
      <button class="btn" data-action="quiz-save">Повторить сохранение</button>` : ''}
    <div class="flash-actions"><button class="btn" data-action="retry-quiz" ${quizSaving ? 'disabled' : ''}>К списку тестов ${icon('arrow')}</button>
      <a class="btn btn-soft" href="repetition.html">История тестов</a></div></section></main>`;
}

function statistics() { const total = state.quizResults.reduce((sum, item) => sum + item.total, 0); const correct = state.quizResults.reduce((sum, item) => sum + item.correct, 0); const dates = Array.from({ length: 7 }, (_, i) => { const date = new Date(); date.setDate(date.getDate() - (6 - i)); const key = date.toISOString().slice(0, 10); return { label: new Intl.DateTimeFormat('ru', { weekday: 'short' }).format(date), value: state.activity[key] || 0 } }); const max = Math.max(1, ...dates.map(d => d.value)); const activeDays = Object.keys(state.activity).length; const accuracy = total ? Math.round(correct / total * 100) : 0; return `<main class="shell main">${intro('Твой прогресс', 'Здесь видно, что уже получается и какие привычки складываются из коротких занятий.')}<div class="profile-stats">${[[state.learned.length, 'слов изучено'], [state.quizResults.length, 'тестов пройдено'], [accuracy + '%', 'точность ответов'], [activeDays, 'дней активности']].map(([value, label]) => `<div class="stat-item"><strong>${value}</strong><span>${label}</span></div>`).join('')}</div><div class="dashboard-grid section"><section class="card"><div class="section-head"><div><h2>Ритм занятий</h2><p>Активность за последние семь дней</p></div><span class="tag">По твоим занятиям</span></div><div class="chart">${dates.map(day => `<div class="bar-col"><span>${day.value || ''}</span><i class="bar ${day.value ? 'today' : ''}" style="--h:${Math.max(8, day.value / max * 100)}%"></i>${esc(day.label)}</div>`).join('')}</div></section><section class="card goal-card"><div class="eyebrow">ПЛАН НА СЕГОДНЯ</div><h2>${state.todayCount} из ${state.todayGoal} слов</h2><p class="page-subtitle">${state.todayCount >= state.todayGoal ? 'Цель выполнена — отличная работа!' : `Осталось ${state.todayGoal - state.todayCount}. Даже одно слово — хороший шаг.`}</p><div class="progress"><span style="width:${Math.min(100, state.todayCount / state.todayGoal * 100)}%"></span></div><div class="week">${weekDays()}</div></section></div><section class="section card"><div class="section-head"><div><h2>Результаты тестов</h2><p>Результаты по выбранному языку.</p></div><a class="text-link" href="tests.html">Пройти тест ${icon('arrow')}</a></div>${state.quizResults.length ? state.quizResults.slice(0, 8).map(item => `<div class="word-row"><span><b>${item.correct} из ${item.total} правильных</b></span><span class="translation">${new Date(item.date).toLocaleDateString('ru')}</span><span class="tag">${Math.round(item.correct / item.total * 100)}%</span></div>`).join('') : `<div class="empty-small">Пока нет результатов. Пройди небольшой тест — и история появится здесь.</div>`}</section></main>` }
function achievements() {
  const list = state.achievements || [];
  const unlocked = list.filter(item => item.unlocked).length;
  const rarityLabels = { all: 'Все', common: 'Обычные', rare: 'Редкие', legendary: 'Легендарные' };
  const rarityNames = { common: 'Обычная', rare: 'Редкая', legendary: 'Легендарная' };
  const visible = achievementSort === 'all' ? list : list.filter(item => item.rarity === achievementSort);
  const cards = visible.map(item => `<article class="achievement-card ${item.unlocked ? 'is-unlocked' : ''}">
    <div class="achievement-icon">${item.icon}</div>
    <div class="achievement-info"><span class="tag rarity rarity-${esc(item.rarity)}">${rarityNames[item.rarity]}</span><div class="achievement-title-row"><h3>${esc(item.title)}</h3><span class="achievement-status">${item.unlocked ? 'Получено' : 'В процессе'}</span></div>
    <p>${esc(item.description)}</p><div class="achievement-progress"><span style="width:${item.progress || 0}%"></span></div>
    <small>${item.unlocked ? `Открыто ${new Date(item.unlockedAt).toLocaleDateString('ru-RU')}` : `${Math.min(item.value || 0, item.target)} из ${item.target}`}</small></div>
  </article>`).join('');
  return `<main class="shell main">${intro('Достижения', 'Отмечай свои маленькие победы — каждая из них приближает к свободному владению языком.')}
    <section class="achievement-summary card"><div><span class="eyebrow">ТВОИ РЕЗУЛЬТАТЫ</span><h2>${unlocked} <small>/ ${list.length}</small></h2><p>достижений открыто</p></div><div class="achievement-summary-mark">✦</div></section>
    ${state.user.authenticated ? `<div class="filters section" aria-label="Редкость достижений">
      ${Object.entries(rarityLabels).map(([value, label]) => `<button class="filter-chip ${achievementSort === value ? 'active' : ''}" data-action="achievement-rarity" data-value="${value}" aria-pressed="${achievementSort === value}">${label}</button>`).join('')}</div>
      <div class="achievement-grid">${cards}</div>` : `<div class="empty-state section"><span class="empty-illustration">✦</span><h2>Начни собирать достижения</h2><p>Войди в профиль, чтобы сохранять прогресс и открывать награды.</p><a class="btn" href="login.html">Войти в профиль</a></div>`}
  </main>`;
}

function profile() { return `<main class="shell main">${intro('Твой профиль', 'Настрой учебный ритм и посмотри, сколько уже сделано.', '<button class="btn" data-action="edit-profile">Изменить профиль</button>')}<section class="card profile-head"><div class="avatar large">${avatarFor(state.user)}</div><div class="profile-identity"><h2 style="margin:0">${esc(state.user.name)}</h2><p class="page-subtitle">${state.user.authenticated ? esc(state.user.email) : 'Гость'} · учит ${languages[state.language || 'en']}</p>
    <label class="field profile-language"><span>Выберите язык для обучения</span>
      <select class="input" data-language>${languageOptions(state.language || 'en')}</select></label><div class="avatar-actions"><button class="btn btn-soft" data-action="choose-avatar">${icon('user')} ${state.user.avatar ? 'Изменить аватар' : 'Загрузить аватар'}</button>${state.user.avatar ? '<button class="text-action danger" data-action="remove-avatar">Убрать фото</button>' : ''}<input class="visually-hidden" id="avatar-file" type="file" accept="image/*" aria-label="Выбрать изображение для аватара"></div></div></section><div class="profile-stats">${[[state.learned.length, 'изучено слов'], [state.quizResults.length, 'тестов пройдено'], [quizAccuracy() + '%', 'верных ответов'], [state.todayGoal, 'слов — цель дня']].map(([value, label]) => `<div class="stat-item"><strong>${value}</strong><span>${label}</span></div>`).join('')}</div><div class="dashboard-grid section"><section class="card"><h2>Твой фокус</h2><p class="page-subtitle">Выбери темы, которые пригодятся в жизни.</p><div class="word-row"><span>Интересы</span><b>${esc(state.user.interests || 'Пока не выбраны')}</b><button class="text-action" data-action="edit-profile">Настроить</button></div><div class="word-row"><span>Цель на день</span><b>${state.todayGoal} слов</b><button class="text-action" data-action="edit-profile">Изменить</button></div></section><section class="card goal-card"><div class="eyebrow">НА ЭТОЙ НЕДЕЛЕ</div><h2>${Object.keys(state.activity).length} ${Object.keys(state.activity).length === 1 ? 'занятие' : 'дней активности'}</h2><p>Не обязательно заниматься долго. Главное — возвращаться к языку регулярно.</p><a href="statistics.html" class="text-link">Посмотреть прогресс ${icon('arrow')}</a></section></div><section class="section card"><div class="section-head"><div><h2>Настройки</h2><p>Параметры сохраняются в твоём профиле.</p></div></div><label class="check-line"><input data-action="reminder" type="checkbox" ${state.settings.dailyReminder ? 'checked' : ''}> Напоминать мне о ежедневной практике</label></section></main>` }
function auth(register = false) { return `<main class="shell main auth-wrap"><form class="card auth-card" id="auth-form" data-register="${register}"><a class="brand auth-brand" href="index.html">${logo()}</a><h1>${register ? 'Создай свой ритм' : 'С возвращением!'}</h1>${register ? '' : '<p class="page-subtitle">Войди в свой профиль и продолжай практику.</p>'}${register ? `<label class="field"><span>Имя</span><input class="input" name="name" required minlength="2" maxlength="60" placeholder="Как к тебе обращаться?"></label>` : ''}<label class="field"><span>Электронная почта</span><input class="input" type="email" name="email" required placeholder="name@example.com"></label><label class="field"><span>Пароль</span><input class="input" type="password" name="password" required minlength="8" autocomplete="${register ? 'new-password' : 'current-password'}" placeholder="Не менее 8 символов"></label>${register ? `<label class="field"><span>Повтори пароль</span><input class="input" type="password" name="confirm" required minlength="6" autocomplete="new-password"></label>` : ''}<p class="form-error" aria-live="polite"></p><button class="btn">${register ? 'Создать профиль' : 'Войти'} ${icon('arrow')}</button><p class="auth-note">${register ? 'Уже есть профиль? <a href="login.html">Войти</a>' : 'Впервые здесь? <a href="register.html">Создать профиль</a>'}</p><p class="auth-note">Твой прогресс и настройки будут сохранены в профиле.</p></form></main>` }
function admin() {
  if (!store.isStaff) {
    return `<main class="shell main">${intro('Недостаточно прав', 'Этот раздел доступен только модераторам и администраторам. <a href="login.html">Войти</a>')}</main>`;
  }
  const categories = state.allCategories || state.categories;
  return `<main class="shell main"><div class="admin-layout">
    <aside class="card admin-side"><a class="active" href="#admin-summary">${icon('chart')}Обзор</a>
      ${store.isAdmin ? `<a href="#admin-users">${icon('user')}Люди</a>` : ''}
      <a href="#admin-dictionary">${icon('book')}Словарь</a><a href="#admin-categories">${icon('grid')}Темы</a>
      <a href="#admin-materials">${icon('layers')}Карточки и тесты</a><a href="index.html">${icon('layers')}На сайт</a>
    </aside><div>
    ${intro('Мастерская WordLangi', 'Управление словарём и активностью сообщества.', `<button class="btn" data-action="add-word">${icon('plus')} Добавить слово</button>`)}
    <div id="admin-summary" class="profile-stats">${[[state.words.length, 'слов в словаре'], [state.learned.length, 'слов изучено'], [state.quizResults.length, 'тестов пройдено'], [quizAccuracy() + '%', 'точность ответов']].map(([value, label]) => `<div class="stat-item"><strong>${value}</strong><span>${label}</span></div>`).join('')}</div>
    <label class="field profile-language"><span>Язык материалов</span><select class="input" data-language>${languageOptions(state.language || 'en')}</select></label>
    ${store.isAdmin ? adminUsersView() : ''}
    <section id="admin-dictionary" class="section card"><div class="section-head"><div><h2>Словарь</h2>
      <p>Добавляй новые слова и редактируй существующие.</p></div>
      <button class="btn btn-soft" data-action="add-word">${icon('plus')} Новое слово</button></div>
      <div class="word-grid admin-word-grid">${state.words.map(word => wordCard(word, { admin: true })).join('')}</div>
      <a class="text-link" href="dictionary.html">Полный словарь ${icon('arrow')}</a>
    </section><section id="admin-categories" class="section card"><div class="section-head"><div><h2>Темы словаря</h2>
      <p>Категории помогают быстро находить нужную лексику.</p></div></div>
      <form class="inline-form" id="category-form"><input class="input" name="category" required maxlength="35" placeholder="Например, Еда и кафе"><button class="btn">Добавить тему ${icon('plus')}</button></form>
      <div class="filters">${categories.map(category => `<span class="tag category-tag">${esc(category)}<button data-action="delete-category" data-value="${esc(category)}" aria-label="Удалить тему ${esc(category)}">×</button></span>`).join('')}</div>
    </section><section id="admin-materials" class="section card">
      <div class="section-head"><h2>Карточки и тесты</h2></div>
      <form id="material-form">
        <div class="form-row"><label class="field"><span>Название</span><input name="title" class="input" required minlength="2" maxlength="80"></label>
        <label class="field"><span>Формат</span><select class="input" name="kind"><option value="cards">Набор карточек</option>
          ${Object.entries(quizFormats).map(([kind, label]) => `<option value="${kind}">Тест · ${label.toLowerCase()}</option>`).join('')}</select></label></div>
        <div class="form-row"><label class="field"><span>Тема</span><select class="input" name="category" required>
          ${state.categories.map(category => `<option>${esc(category)}</option>`).join('')}</select></label>
        <label class="field"><span>Сложность</span><select class="input" name="level"><option value="">Любая</option>
          ${levels.map(level => `<option>${level}</option>`).join('')}</select></label></div>
        <fieldset class="material-choices"><legend>Слова для набора или теста</legend><div id="material-words"></div></fieldset>
        <p class="form-error" aria-live="polite"></p><button class="btn">Создать ${icon('plus')}</button>
      </form>
    </section></div></div></main>`;
}

function adminUsersView() {
  const data = adminUsersData;
  const users = data?.users || [];
  return `<section id="admin-users" class="section card"><div class="section-head"><h2>Пользователи</h2></div>
    <form id="admin-search" class="inline-form"><label class="search-wrap">${icon('search')}
      <input name="query" class="input" placeholder="Имя или почта" aria-label="Поиск пользователей" maxlength="80" value="${esc(usersSearch)}">
    </label><button class="btn btn-soft">Найти</button></form>
    <div class="table-wrap"><table><thead><tr><th>Имя</th><th>Почта</th><th>Роль</th><th>Слов изучено</th><th>Статус</th><th>Профиль</th></tr></thead>
    <tbody>${users.map(user => `<tr><td><span class="admin-person"><span class="avatar avatar-small">${avatarFor(user)}</span><b>${esc(user.name)}</b></span></td>
      <td>${esc(user.email)}</td><td><span class="tag">${esc(user.role)}</span></td><td>${user.learnedWords}</td>
      <td><span class="tag">${user.isActive ? (user.lastSeenAt ? new Date(user.lastSeenAt).toLocaleDateString('ru-RU') : '—') : 'отключён'}</span></td>
      <td><button class="text-action" data-action="admin-user" data-id="${user.id}">Открыть</button></td></tr>`).join('')}</tbody></table></div>
    ${data && !users.length ? '<div class="empty-small">Пользователей по такому запросу нет.</div>' : ''}
    ${data && data.total > data.perPage ? `<div class="flash-actions">
      <button class="btn btn-soft" data-action="admin-page" data-id="${data.page - 1}" ${data.page === 1 ? 'disabled' : ''}>Назад</button>
      <span>${data.page} из ${Math.ceil(data.total / data.perPage)}</span>
      <button class="btn btn-soft" data-action="admin-page" data-id="${data.page + 1}" ${data.page * data.perPage >= data.total ? 'disabled' : ''}>Вперёд</button>
    </div>` : ''}
    <dialog class="modal" id="admin-user-modal"></dialog></section>`;
}

function updateMaterialWords(form) {
  const category = form.elements.category.value;
  const level = form.elements.level.value;
  const words = category ? quizPool(state, { category, level }) : [];
  form.querySelector('#material-words').innerHTML = words.map(word => `<label class="check-line">
    <input type="checkbox" name="wordIds" value="${word.id}"> ${esc(word.en)} — ${esc(word.ru)}
  </label>`).join('') || '<p>В этой теме пока нет слов выбранной сложности.</p>';
  form.querySelector('button').disabled = !words.length;
}

async function loadAdminUsers(query = usersSearch, requestedPage = adminPage) {
  adminUsersData = await store.adminUsers(query, requestedPage);
  usersSearch = query;
  adminPage = requestedPage;
  render();
}

async function openAdminUser(id) {
  adminUser = await store.adminUser(id);
  const { user, progress } = adminUser;
  const dialog = app.querySelector('#admin-user-modal');
  dialog.innerHTML = `<form id="admin-user-form">
    <div class="modal-head"><h2 class="modal-title"><span class="admin-person"><span class="avatar avatar-small">${avatarFor(user)}</span>Профиль</span></h2>
      <button class="icon-btn" type="button" data-action="close-modal" aria-label="Закрыть">×</button></div>
    <p>${esc(user.email)} · ${esc(user.role)} · ${user.isActive ? 'активен' : 'отключён'}</p>
    <p>Изучено слов: ${progress.learned} · Тестов пройдено: ${progress.tests} · В избранном: ${progress.favorites}</p>
    <label class="field"><span>Имя</span><input class="input" name="name" value="${esc(user.name)}" required minlength="2" maxlength="60"></label>
    <label class="field"><span>Интересы</span><input class="input" name="interests" value="${esc(user.interests)}" maxlength="160"></label>
    <label class="field"><span>Ежедневная цель, слов</span><input class="input" name="dailyGoal" type="number" min="5" max="200" required value="${user.dailyGoal}"></label>
    <label class="field"><span>Язык обучения</span><select class="input" name="language">${languageOptions(user.language)}</select></label>
    <p class="form-error" aria-live="polite"></p><div class="row-actions"><button class="btn">Сохранить изменения</button>
      <button class="text-action danger" type="button" data-action="admin-reset-progress" data-id="${user.id}">Удалить прогресс</button></div>
  </form>`;
  dialog.showModal();
}

function render() {
  const views = { home, dictionary: () => dictionaryView(), favorites: () => dictionaryView(true), cards,
    repetition, tests, statistics, achievements, profile, login: () => auth(false), register: () => auth(true), admin };
  app.innerHTML = header() + (views[page] || home)() + footer();
  const quizForm = app.querySelector('#quiz-setup');
  if (quizForm) updateQuizCounts(quizForm);
  const materialForm = app.querySelector('#material-form');
  if (materialForm) updateMaterialWords(materialForm);
}

/** Инициализация: загружаем данные с сервера, потом рендерим. */
async function init() {
  try {
    await store.init();
    state = store.state;
  } catch (e) {
    state = {
      words: [], categories: [], levels: ['Лёгкий', 'Средний', 'Сложный'],
      favorites: [], learned: [], review: [], quizResults: [],
      activity: {}, achievements: [], streak: 0, totalActivityDays: 0, todayGoal: 30, todayCount: 0,
      user: { name: 'Гость', email: '', role: 'guest', interests: '', avatar: '', authenticated: false },
      role: 'guest', settings: { theme: 'light', dailyReminder: false }
    };
  }
  render();
  if (page === 'admin' && store.remote && store.isAdmin) {
    try { await loadAdminUsers(); } catch (error) { notify(describeError(error)); }
  }
}

init();

app.addEventListener('click', async event => {
  const action = event.target.closest('[data-action]'); if (!action) return;
  const id = action.dataset.id;
  switch (action.dataset.action) {
    case 'menu': { const nav = document.querySelector('.nav-links'); nav.classList.toggle('open'); action.innerHTML = nav.classList.contains('open') ? icon('close') : icon('menu'); break }
    case 'dropdown': action.parentElement.classList.toggle('open'); break;
    case 'close-modal': action.closest('dialog')?.close(); break;
    case 'category': selectedCategory = action.dataset.value || ''; render(); break;
    case 'favorite': {
      if (!store.isAuthed) { notify('Нужно войти в профиль — данные хранятся на сервере'); break }
      try {
        const added = await store.toggleFavorite(store.remote ? Number(id) : id);
        render();
        notify(added ? 'Слово сохранено в избранном' : 'Слово убрано из избранного');
      } catch (err) { notify(describeError(err)) }
      break
    }
    case 'add-word': openWordModal(); break;
    case 'edit-word': openWordModal(wordFor(id)); break;
    case 'delete-word': {
      if (!store.isAuthed) { notify('Нужно войти в профиль — данные хранятся на сервере'); break }
      const word = wordFor(id);
      if ((page === 'admin' || word?.custom) && confirm('Удалить это слово из словаря?')) {
        try {
          await store.removeWord(id);
          render();
          notify('Слово удалено');
        } catch (err) { notify(describeError(err)) }
      }
      break
    }
    case 'flip': {
      const flipped = action.classList.toggle('is-flipped');
      action.querySelector('.card-front').hidden = flipped;
      action.querySelector('.card-back').hidden = !flipped;
      action.setAttribute('aria-pressed', String(flipped));
      action.setAttribute('aria-label', flipped ? 'Скрыть перевод' : 'Показать перевод');
      break;
    }
    case 'card-prev': cardIndex--; render(); break;
    case 'card-next': cardIndex++; render(); break;
    case 'learn-word': {
      if (!store.isAuthed) { notify('Нужно войти в профиль, чтобы сохранять прогресс'); break }
      action.disabled = true;
      try {
        await store.markLearned(id);
        render();
        notify('Прогресс сохранён');
      } catch (error) {
        action.disabled = false;
        notify(describeError(error));
      }
      break;
    }
    case 'complete-deck': {
      const deck = currentDeck();
      action.disabled = true;
      try {
        state = await store.completeDeck(deck.id);
        location.href = 'cards.html';
      } catch (error) {
        action.disabled = false;
        notify(describeError(error));
      }
      break;
    }
    case 'speak': {
      const word = wordFor(id);
      if ('speechSynthesis' in window) {
        speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(word.en);
        utterance.lang = { en: 'en-US', de: 'de-DE', be: 'be-BY' }[state.language || 'en'];
        speechSynthesis.speak(utterance);
      } else notify('Озвучивание не поддерживается этим браузером');
      break;
    }
    case 'preset-quiz': {
      const material = state.materials.find(item => String(item.id) === id && item.kind !== 'cards');
      if (material) startQuiz({ material });
      break;
    }
    case 'choose-answer': {
      if (!quiz || quizFeedback) break;
      const word = quiz.questions[quiz.index];
      const correct = word.ru === action.dataset.value;
      addAnswer(word, action.dataset.value, correct);
      quizFeedback = { correct, message: correct ? 'Верно!' : `Правильный ответ: ${word.ru}` };
      render();
      break;
    }
    case 'check-matches': {
      if (!quiz || quizFeedback) break;
      const selects = [...app.querySelectorAll('.match-answer')];
      if (selects.some(select => !select.value)) { notify('Подбери перевод для каждой строки'); break }
      let right = 0;
      selects.forEach((select, index) => {
        const word = quiz.questions[quiz.index + index];
        const correct = word.ru === select.value;
        addAnswer(word, select.value, correct);
        if (correct) right++;
      });
      quizFeedback = { correct: right === selects.length, message: `Верных пар: ${right} из ${selects.length}.` };
      render();
      break;
    }
    case 'quiz-next':
      if (!quiz || quizSaving) break;
      if (quiz.answers.length === quiz.questions.length) await finishQuiz();
      else {
        quiz.index = quiz.answers.length;
        quizFeedback = null;
        quiz.answerOptions = null;
        quiz.matchOptions = null;
        render();
      }
      break;
    case 'quiz-save': await finishQuiz(); break;
    case 'retry-quiz': quizFinished = false; quiz = null; render(); break;
    case 'achievement-rarity': achievementSort = action.dataset.value; render(); break;
    case 'admin-page':
      try { await loadAdminUsers(usersSearch, Number(id)); } catch (error) { notify(describeError(error)); }
      break;
    case 'admin-user':
      try { await openAdminUser(id); } catch (error) { notify(describeError(error)); }
      break;
    case 'admin-reset-progress': {
      if (!confirm(`Удалить учебный прогресс пользователя «${adminUser.user.name}» по всем языкам?`)) break;
      action.disabled = true;
      try {
        await store.adminResetProgress(id);
        if (Number(id) === state.user.id) state = await store.refresh();
        await loadAdminUsers();
        await openAdminUser(id);
        app.querySelector('#admin-user-form .form-error').textContent = 'Учебный прогресс удалён.';
      } catch (error) {
        action.disabled = false;
        const message = app.querySelector('#admin-user-form .form-error');
        if (message) message.textContent = describeError(error);
        else notify(describeError(error));
      }
      break;
    }
    case 'edit-profile': document.querySelector('#profile-modal').showModal(); break;
    case 'choose-avatar': document.querySelector('#avatar-file')?.click(); break;
    case 'remove-avatar':
      if (store.isAuthed) {
        try { await store.setAvatar(''); state.user.avatar = ''; render(); notify('Фото профиля удалено') }
        catch (err) { notify(describeError(err)) }
      } else { state.user.avatar = ''; saveState(state); render(); notify('Фото профиля удалено') }
      break;
    case 'logout': {
      try {
        if (store.isAuthed) { await store.logout(); state = store.state }
        else { state.user.authenticated = false; saveState(state) }
        render();
        notify('Вы вышли из профиля');
        location.href = 'index.html';
      } catch (err) { notify(describeError(err)) }
      break
    }
    case 'delete-category': {
      if (!store.isAuthed) { notify('Нужно войти в профиль — данные хранятся на сервере'); break }
      const cat = action.dataset.value;
      if (state.words.some(word => word.cat === cat)) { notify('Сначала переместите или удалите слова из этой темы'); break }
      if (confirm(`Удалить тему «${cat}»?`)) {
        try {
          if (store.isAuthed) await store.deleteCategory(cat);
          state.categories = state.categories.filter(item => item !== cat);
          render();
          notify('Тема удалена');
        } catch (err) { notify(describeError(err)) }
      }
      break
    }
  }
});

app.addEventListener('input', event => {
  if (!event.target.matches('[data-search]')) return;
  searchTerm = event.target.value;
  const favoritesOnly = page === 'favorites';
  const list = selectWords(state, { query: searchTerm, category: selectedCategory, favoritesOnly });
  app.querySelector('.filter-count').textContent = `${list.length} слов`;
  app.querySelector('#dictionary-results').innerHTML = dictionaryResults(list, favoritesOnly);
});

app.addEventListener('change', async event => {
  const target = event.target;
  if (target.id === 'avatar-file') { await storeAvatar(target.files?.[0]); return }
  if (target.matches('[data-category]')) { selectedCategory = target.value; render() }
  if (target.matches('#material-form select[name="category"], #material-form select[name="level"]')) updateMaterialWords(target.form);
  if (target.matches('#quiz-setup select:not([name="count"])')) updateQuizCounts(target.form);
  if (target.matches('[data-language]')) {
    target.disabled = true;
    try {
      state = await store.changeLanguage(target.value);
      render();
      notify('Язык обучения сохранён');
    } catch (error) {
      target.disabled = false;
      target.value = state.language || 'en';
      notify(describeError(error));
    }
  }
  if (target.matches('[data-action="reminder"]')) {
    try {
      if (store.remote) await store.saveProfile({ dailyReminder: target.checked });
      else { state.settings.dailyReminder = target.checked; saveState(state) }
      notify('Настройка сохранена');
    } catch (error) {
      target.checked = state.settings.dailyReminder;
      notify(describeError(error));
    }
  }
});

app.addEventListener('submit', async event => {
  if (event.target.id === 'admin-search') {
    event.preventDefault();
    const query = String(new FormData(event.target).get('query')).trim();
    try { await loadAdminUsers(query, 1); } catch (error) { notify(describeError(error)); }
    return;
  }
  if (event.target.id === 'admin-user-form') {
    event.preventDefault();
    const form = event.target;
    const id = adminUser.user.id;
    const payload = Object.fromEntries(new FormData(form));
    const save = form.querySelector('button[type="submit"], button:not([type])');
    save.disabled = true;
    try {
      await store.adminUpdateUser(id, payload);
      if (id === state.user.id) state = await store.refresh();
      await loadAdminUsers();
      await openAdminUser(id);
      app.querySelector('#admin-user-form .form-error').textContent = 'Профиль обновлён.';
    } catch (error) {
      save.disabled = false;
      form.querySelector('.form-error').textContent = describeError(error);
    }
    return;
  }
  if (event.target.id === 'material-form') {
    event.preventDefault();
    const form = event.target;
    const values = new FormData(form);
    const save = form.querySelector('button');
    save.disabled = true;
    try {
      const material = await store.addMaterial({
        title: values.get('title'), kind: values.get('kind'), category: values.get('category'),
        level: values.get('level'), wordIds: values.getAll('wordIds').map(Number)
      });
      form.reset();
      updateMaterialWords(form);
      form.querySelector('.form-error').textContent = '';
      notify(`«${material.title}» опубликовано`);
    } catch (error) {
      save.disabled = false;
      form.querySelector('.form-error').textContent = describeError(error);
    }
    return;
  }
  if (event.target.id === 'word-form') {
    event.preventDefault();
    if (!store.isAuthed) { notify('Нужно войти в профиль'); return }
    const form = new FormData(event.target);
    let cat = String(form.get('cat') || '');
    if (cat === '__new') { const value = prompt('Название новой темы'); if (!value?.trim()) { notify('Введи название темы'); return } cat = value.trim(); if (!(state.allCategories || state.categories).includes(cat)) { try { await store.addCategory(cat) } catch (err) { notify(describeError(err)); return } } }
    const payload = { en: String(form.get('en')).trim(), ru: String(form.get('ru')).trim(), phon: String(form.get('phon')).trim(), ex: String(form.get('ex')).trim(), cat, level: String(form.get('level') || 'Средний') };
    if (!payload.en || !payload.ru) { notify('Заполни слово и перевод'); return }
    const id = String(form.get('id') || '');
    try {
      const word = id ? await store.updateWord(id, payload) : await store.addWord(payload);
      document.querySelector('#word-modal').close();
      render();
      notify(id ? 'Изменения сохранены' : `«${word.en}» добавлено в словарь`);
    } catch (err) { notify(describeError(err)) }
    return
  }
  if (event.target.id === 'profile-form') {
    event.preventDefault();
    if (!store.isAuthed) { notify('Нужно войти в профиль'); return }
    const form = new FormData(event.target);
    try {
      await store.saveProfile({
        name: String(form.get('name')).trim(),
        interests: String(form.get('interests')).trim(),
        dailyGoal: Number(form.get('goal')) || 30,
        dailyReminder: form.has('reminder')
      });
      state.user.name = String(form.get('name')).trim();
      state.user.interests = String(form.get('interests')).trim();
      state.todayGoal = Number(form.get('goal')) || 30;
      state.settings.dailyReminder = form.has('reminder');
      document.querySelector('#profile-modal').close();
      render();
      notify('Профиль обновлён');
    } catch (err) { notify(describeError(err)) }
    return
  }
  if (event.target.id === 'auth-form') {
    event.preventDefault();
    const form = new FormData(event.target), isRegister = event.target.dataset.register === 'true', error = event.target.querySelector('.form-error');
    const email = String(form.get('email')).trim();
    const password = String(form.get('password'));
    if (isRegister && password !== String(form.get('confirm'))) { error.textContent = 'Пароли не совпадают — проверь оба поля.'; return }
    try {
      if (isRegister) {
        await store.register({ name: String(form.get('name') || '').trim(), email, password, confirm: String(form.get('confirm') || '') });
      } else {
        await store.login({ email, password });
      }
      state = store.state;
      location.href = store.isAdmin ? 'admin.html' : 'index.html';
    } catch (err) {
      error.textContent = err.message || 'Не удалось выполнить действие. Попробуйте ещё раз.';
    }
    return
  }
  if (event.target.id === 'quiz-setup') {
    event.preventDefault();
    const values = new FormData(event.target);
    startQuiz({
      type: values.get('type'), category: values.get('category'),
      level: values.get('level'), count: Number(values.get('count'))
    });
    return;
  }
  if (event.target.id === 'answer-form') {
    event.preventDefault();
    if (!quiz || quizFeedback) return;
    const answer = event.target.elements.answer.value.trim().replace(/[\x00-\x1f\x7f]/g, '');
    if (!answer) { notify('Введи перевод'); return }
    const word = quiz.questions[quiz.index];
    const correct = checkTypedAnswer(word, answer);
    addAnswer(word, answer, correct);
    quizFeedback = { correct, message: correct ? 'Верно!' : `Правильный перевод: ${word.ru}` };
    render();
    return;
  }
  if (event.target.id === 'category-form') {
    event.preventDefault();
    if (!store.isAuthed) { notify('Нужно войти в профиль'); return }
    const value = String(new FormData(event.target).get('category')).trim();
    if ((state.allCategories || state.categories).some(cat => cat.toLowerCase() === value.toLowerCase())) { notify('Такая тема уже есть'); return }
    try {
      await store.addCategory(value);
      render();
      notify('Тема добавлена');
    } catch (err) { notify(describeError(err)) }
  }
});

function openWordModal(word = null) { const dialog = document.querySelector('#word-modal'), form = document.querySelector('#word-form'); form.reset(); form.elements.id.value = word?.id || ''; form.elements.en.value = word?.en || ''; form.elements.ru.value = word?.ru || ''; form.elements.phon.value = word?.phon || ''; form.elements.ex.value = word?.ex || ''; if (word) { form.elements.cat.value = word.cat; form.elements.level.value = word.level || 'Средний' } document.querySelector('.modal-title').textContent = word ? 'Изменить слово' : 'Новое слово'; dialog.showModal() }

async function storeAvatar(file) {
  if (!file) return;
  if (!store.isAuthed) { notify('Нужно войти в профиль для загрузки аватара'); return }
  if (!file.type.startsWith('image/')) { notify('Выбери файл изображения'); return }
  if (file.size > 10 * 1024 * 1024) { notify('Изображение должно быть меньше 10 МБ'); return }
  let bitmap;
  try {
    bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 360 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale)); canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/webp', .84);
    await store.setAvatar(dataUrl);
    state.user.avatar = dataUrl;
    render();
    notify('Аватар сохранён');
  } catch (err) { notify(describeError(err) || 'Не получилось обработать это изображение') }
  finally { bitmap?.close?.() }
}
