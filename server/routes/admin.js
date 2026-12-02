/**
 * Административный API. Доступ проверяется на сервере по роли:
 *   admin     — пользователи, роли, статистика;
 *   moderator — словарь и темы (см. routes/words.js и routes/categories.js).
 *
 *   GET    /api/admin/stats
 *   GET    /api/admin/users?query=&page=&sort=
 *   GET    /api/admin/users/:id
 *   PATCH  /api/admin/users/:id      { role | isActive }
 *   DELETE /api/admin/users/:id
 *   GET    /api/admin/roles
 */
import { isLanguage } from '../../js/courses.js';
import { Router } from 'express';
import { get, all, run, scalar, transaction } from '../db.js';
import { requireAuth, requireRole, publicUser } from '../auth.js';
import { HttpError, cleanId, cleanInt, cleanText } from '../http.js';

const router = Router();

/** Белый список сортировки: клиент не может подставить свой SQL-фрагмент. */
const SORTABLE = {
  name: 'u.name COLLATE NOCASE',
  email: 'u.email COLLATE NOCASE',
  words: 'learned_words',
  tests: 'tests_taken',
  created: 'u.created_at',
  seen: 'u.last_seen_at'
};

router.use(requireAuth);

router.get('/stats', requireRole('admin', 'moderator'), (req, res) => {
  const stats = {
    users: Number(scalar('SELECT COUNT(*) FROM users', [], 0)),
    activeUsers: Number(scalar('SELECT COUNT(*) FROM users WHERE is_active = 1', [], 0)),
    words: Number(scalar('SELECT COUNT(*) FROM words', [], 0)),
    customWords: Number(scalar('SELECT COUNT(*) FROM words WHERE is_custom = 1', [], 0)),
    categories: Number(scalar('SELECT COUNT(*) FROM categories', [], 0)),
    favorites: Number(scalar('SELECT COUNT(*) FROM favorites', [], 0)),
    quizResults: Number(scalar('SELECT COUNT(*) FROM quiz_results', [], 0)),
    learned: Number(scalar('SELECT COUNT(*) FROM user_word_progress WHERE learned_at IS NOT NULL', [], 0)),
    accuracy: (() => {
      const row = get('SELECT SUM(correct) AS c, SUM(total) AS t FROM quiz_results');
      const total = Number(row?.t || 0);
      return total ? Math.round((Number(row.c || 0) / total) * 100) : 0;
    })(),
    topCategories: all(
      `SELECT c.title, COUNT(w.id) AS total
       FROM categories c LEFT JOIN words w ON w.category_id = c.id
       GROUP BY c.id ORDER BY total DESC, c.title LIMIT 8`
    ),
    lastActivity: all(
      `SELECT day, SUM(count) AS sessions, SUM(words) AS words
       FROM activity_days GROUP BY day ORDER BY day DESC LIMIT 14`
    )
  };
  res.json(stats);
});

router.get('/roles', requireRole('admin'), (req, res) => {
  res.json(all('SELECT id, name, description FROM roles ORDER BY id'));
});

router.get('/users', requireRole('admin'), (req, res) => {
  const query = cleanText(req.query.query, { field: 'Поиск', max: 80 });
  const sortKey = SORTABLE[String(req.query.sort || 'seen')] || SORTABLE.seen;
  const page = cleanInt(req.query.page, { field: 'Страница', min: 1, max: 10_000, fallback: 1 });
  const perPage = cleanInt(req.query.perPage, { field: 'Размер страницы', min: 5, max: 100, fallback: 20 });

  const where = [];
  const params = [];
  if (query) {
    const needle = query.replace(/[\\%_]/g, match => `\\${match}`);
    where.push("(u.name LIKE ? ESCAPE '\\' OR u.email LIKE ? ESCAPE '\\')");
    params.push(`%${needle}%`, `%${needle}%`);
  }
  const filter = where.length ? `WHERE ${where.join(' AND ')}` : '';

  const rows = all(
    `SELECT u.id, u.name, u.email, u.created_at, u.last_seen_at, u.is_active, u.daily_goal, u.avatar, u.language,
            r.name AS role_name, r.description AS role_description,
            (SELECT COUNT(*) FROM favorites f WHERE f.user_id = u.id) AS favorites_count,
            (SELECT COUNT(*) FROM user_word_progress p WHERE p.user_id = u.id AND p.learned_at IS NOT NULL) AS learned_words,
            (SELECT COUNT(*) FROM quiz_results q WHERE q.user_id = u.id) AS tests_taken
     FROM users u JOIN roles r ON r.id = u.role_id
     ${filter}
     ORDER BY ${sortKey} DESC
     LIMIT ? OFFSET ?`,
    [...params, perPage, (page - 1) * perPage]
  );

  const total = Number(get(`SELECT COUNT(*) AS n FROM users u ${filter}`, params)?.n ?? rows.length);
  res.json({
    page,
    perPage,
    total,
    users: rows.map(row => ({
      ...publicUser(row),
      isActive: Boolean(Number(row.is_active)),
      favorites: Number(row.favorites_count),
      learnedWords: Number(row.learned_words),
      testsTaken: Number(row.tests_taken)
    }))
  });
});

router.get('/users/:id', requireRole('admin'), (req, res, next) => {
  try {
    const id = cleanId(req.params.id, 'Идентификатор пользователя');
    const row = get(
      `SELECT u.*, r.name AS role_name, r.description AS role_description
       FROM users u JOIN roles r ON r.id = u.role_id WHERE u.id = ?`,
      [id]
    );
    if (!row) throw new HttpError(404, 'Пользователь не найден.', 'USER_NOT_FOUND');
    res.json({
      user: publicUser(row),
      progress: {
        learned: Number(scalar('SELECT COUNT(*) FROM user_word_progress WHERE user_id = ? AND learned_at IS NOT NULL', [id], 0)),
        favorites: Number(scalar('SELECT COUNT(*) FROM favorites WHERE user_id = ?', [id], 0)),
        tests: Number(scalar('SELECT COUNT(*) FROM quiz_results WHERE user_id = ?', [id], 0))
      }
    });
  } catch (error) { next(error); }
});

router.patch('/users/:id', requireRole('admin'), (req, res, next) => {
  try {
    const id = cleanId(req.params.id, 'Идентификатор пользователя');
    if (!get('SELECT id FROM users WHERE id = ?', [id])) throw new HttpError(404, 'Пользователь не найден.', 'USER_NOT_FOUND');

    transaction(() => {
      const { name, interests, dailyGoal, language } = req.body || {};
      if (name !== undefined) {
        run('UPDATE users SET name = ? WHERE id = ?', [
          cleanText(name, { field: 'Имя', max: 60, required: true, min: 2 }), id
        ]);
      }
      if (interests !== undefined) {
        run('UPDATE users SET interests = ? WHERE id = ?', [
          cleanText(interests, { field: 'Интересы', max: 160 }), id
        ]);
      }
      if (dailyGoal !== undefined) {
        run('UPDATE users SET daily_goal = ? WHERE id = ?', [
          cleanInt(dailyGoal, { field: 'Цель на день', min: 5, max: 200 }), id
        ]);
      }
      if (language !== undefined) {
        if (!isLanguage(language)) throw new HttpError(400, 'Неизвестный язык.', 'INVALID_LANGUAGE');
        run('UPDATE users SET language = ? WHERE id = ?', [language, id]);
      }

      if (req.body?.role !== undefined) {
        const role = cleanText(req.body.role, { field: 'Роль', max: 30, required: true });
        const roleId = scalar('SELECT id FROM roles WHERE name = ?', [role]);
        if (!roleId) throw new HttpError(400, 'Такой роли не существует.', 'INVALID_ROLE');
        if (Number(id) === Number(req.user.id)) throw new HttpError(400, 'Нельзя менять собственную роль.', 'SELF_ROLE');
        run('UPDATE users SET role_id = ? WHERE id = ?', [Number(roleId), id]);
        run('DELETE FROM auth_tokens WHERE user_id = ?', [id]); // сессии сбрасываются — роль изменилась
      }

      if (req.body?.isActive !== undefined) {
        if (Number(id) === Number(req.user.id)) throw new HttpError(400, 'Нельзя отключить собственный профиль.', 'SELF_DISABLE');
        const active = req.body.isActive ? 1 : 0;
        run('UPDATE users SET is_active = ? WHERE id = ?', [active, id]);
        if (!active) run('DELETE FROM auth_tokens WHERE user_id = ?', [id]);
      }
    });

    const row = get(
      `SELECT u.*, r.name AS role_name, r.description AS role_description
       FROM users u JOIN roles r ON r.id = u.role_id WHERE u.id = ?`,
      [id]
    );
    res.json({ user: publicUser(row), message: 'Данные пользователя обновлены.' });
  } catch (error) { next(error); }
});

router.delete('/users/:id/progress', requireRole('admin'), (req, res, next) => {
  try {
    const id = cleanId(req.params.id, 'Идентификатор пользователя');
    if (!get('SELECT id FROM users WHERE id = ?', [id])) throw new HttpError(404, 'Пользователь не найден.', 'USER_NOT_FOUND');
    transaction(() => {
      for (const table of ['user_word_progress', 'quiz_results', 'activity_days', 'user_achievements', 'completed_decks']) {
        run(`DELETE FROM ${table} WHERE user_id = ?`, [id]);
      }
    });
    res.json({ cleared: true, id });
  } catch (error) { next(error); }
});

router.delete('/users/:id', requireRole('admin'), (req, res, next) => {
  try {
    const id = cleanId(req.params.id, 'Идентификатор пользователя');
    if (!get('SELECT id FROM users WHERE id = ?', [id])) throw new HttpError(404, 'Пользователь не найден.', 'USER_NOT_FOUND');
    if (Number(id) === Number(req.user.id)) throw new HttpError(400, 'Нельзя удалить собственный профиль.', 'SELF_DELETE');
    run('DELETE FROM users WHERE id = ?', [id]);
    res.json({ deleted: true, id });
  } catch (error) { next(error); }
});

export default router;
