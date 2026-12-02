/**
 * Единая «загрузка состояния» для фронтенда.
 *
 *   GET /api/bootstrap
 *
 * Возвращает объект в том же формате, который приложение уже использует для
 * localStorage: words, categories, favorites, learned, review, quizResults,
 * activity, todayGoal, todayCount, user, settings. Поэтому сам слой отображения
 * не пришлось переписывать — изменился только источник данных.
 */
import { isLanguage } from '../../js/courses.js';
import { getMaterials } from './materials.js';
import { Router } from 'express';
import { all, get } from '../db.js';
import { publicUser } from '../auth.js';
import { toWord } from './words.js';
import { favoriteIds } from './favorites.js';
import { snapshot } from './progress.js';

const router = Router();

router.get('/', (req, res) => {
  const language = req.user?.language || (isLanguage(req.query.language) ? req.query.language : 'en');
  const words = all(`
    SELECT w.id, w.en, w.ru, w.phonetic, w.example, w.is_custom, w.owner_id, w.created_at,
           w.language, c.title AS category, l.name AS level
    FROM words w
    JOIN categories c ON c.id = w.category_id
    JOIN levels l ON l.id = w.level_id
    WHERE w.language = ?
    ORDER BY w.en COLLATE NOCASE`, [language]).map(toWord);

  const categories = all(`
    SELECT DISTINCT c.title FROM categories c
    JOIN words w ON w.category_id = c.id WHERE w.language = ?
    ORDER BY c.title`, [language]).map(row => row.title);
  const allCategories = all('SELECT title FROM categories ORDER BY title').map(row => row.title);
  const levels = all('SELECT name FROM levels ORDER BY sort_order').map(row => row.name);

  const payload = {
    words,
    language,
    materials: getMaterials(language),
    categories,
    allCategories,
    levels,
    favorites: [],
    learned: [],
    review: [],
    quizResults: [],
    activity: {},
    todayGoal: 30,
    todayCount: 0,
    user: null,
    settings: { theme: 'light', dailyReminder: false },
    authenticated: false
  };

  if (!req.user) return res.json(payload);

  const progress = snapshot(req.user.id, language);
  const settings = get('SELECT theme, daily_reminder FROM user_settings WHERE user_id = ?', [req.user.id])
    || { theme: 'light', daily_reminder: 0 };

  res.json({
    ...payload,
    favorites: favoriteIds(req.user.id, language),
    ...progress,
    user: publicUser(get(
      `SELECT u.*, r.name AS role_name, r.description AS role_description
       FROM users u JOIN roles r ON r.id = u.role_id WHERE u.id = ?`,
      [req.user.id]
    )),
    settings: { theme: settings.theme, dailyReminder: Boolean(Number(settings.daily_reminder)) },
    authenticated: true
  });
});

export default router;
