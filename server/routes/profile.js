/**
 * Профиль и настройки пользователя.
 *
 *   GET   /api/profile          — свои данные + настройки
 *   PATCH /api/profile          — имя, интересы, цель дня, напоминания
 *   PUT   /api/profile/avatar   — аватар (data-URL изображения)
 *   PUT   /api/profile/password — смена пароля, все сессии сбрасываются
 */
import { isLanguage } from '../../js/courses.js';
import { Router } from 'express';
import { get, run } from '../db.js';
import { requireAuth, publicUser, loadUserRow, hashPassword, verifyPassword, passwordProblem, destroySession } from '../auth.js';
import { HttpError, cleanText, cleanInt, cleanBoolean } from '../http.js';

const router = Router();
router.use(requireAuth);

/** Аватар приходит как data-URL: разрешаем только изображения и ограничиваем размер. */
const AVATAR_RE = /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/;
const AVATAR_MAX_LENGTH = 1_500_000; // ~1 МБ в бинарном виде

function settingsOf(userId) {
  return get('SELECT theme, daily_reminder FROM user_settings WHERE user_id = ?', [userId])
    || { theme: 'light', daily_reminder: 0 };
}

router.get('/', (req, res) => {
  const settings = settingsOf(req.user.id);
  res.json({
    user: publicUser(loadUserRow(req.user.id)),
    settings: { theme: settings.theme, dailyReminder: Boolean(Number(settings.daily_reminder)) }
  });
});

router.patch('/', (req, res, next) => {
  try {
    if (req.body?.language !== undefined) {
      if (!isLanguage(req.body.language)) throw new HttpError(400, 'Неизвестный язык.', 'INVALID_LANGUAGE');
      run('UPDATE users SET language = ? WHERE id = ?', [req.body.language, req.user.id]);
    }
    if (req.body?.name !== undefined) {
      const name = cleanText(req.body.name, { field: 'Имя', max: 60, required: true, min: 2 });
      run('UPDATE users SET name = ? WHERE id = ?', [name, req.user.id]);
    }
    if (req.body?.interests !== undefined) {
      const interests = cleanText(req.body.interests, { field: 'Интересы', max: 160 });
      run('UPDATE users SET interests = ? WHERE id = ?', [interests, req.user.id]);
    }
    if (req.body?.dailyGoal !== undefined) {
      const goal = cleanInt(req.body.dailyGoal, { field: 'Цель на день', min: 5, max: 200 });
      run('UPDATE users SET daily_goal = ? WHERE id = ?', [goal, req.user.id]);
    }
    if (req.body?.dailyReminder !== undefined) {
      const reminder = cleanBoolean(req.body.dailyReminder);
      run(
        `INSERT INTO user_settings (user_id, theme, daily_reminder) VALUES (?, 'light', ?)
         ON CONFLICT (user_id) DO UPDATE SET daily_reminder = excluded.daily_reminder`,
        [req.user.id, reminder]
      );
    }
    res.json({ user: publicUser(loadUserRow(req.user.id)), message: 'Изменения сохранены.' });
  } catch (error) { next(error); }
});

router.put('/avatar', (req, res, next) => {
  try {
    const value = String(req.body?.avatar || '');
    if (value && (!AVATAR_RE.test(value) || value.length > AVATAR_MAX_LENGTH)) {
      throw new HttpError(400, 'Аватар должен быть изображением JPEG, PNG или WebP не больше 1 МБ.', 'INVALID_AVATAR');
    }
    run('UPDATE users SET avatar = ? WHERE id = ?', [value, req.user.id]);
    res.json({ user: publicUser(loadUserRow(req.user.id)), message: value ? 'Фото профиля обновлено.' : 'Фото профиля удалено.' });
  } catch (error) { next(error); }
});

router.put('/password', (req, res, next) => {
  try {
    const current = String(req.body?.current || '');
    const password = String(req.body?.password || '');
    const user = get('SELECT password_hash FROM users WHERE id = ?', [req.user.id]);
    if (!verifyPassword(current, user?.password_hash)) {
      throw new HttpError(401, 'Текущий пароль указан неверно.', 'WRONG_PASSWORD');
    }
    const problem = passwordProblem(password);
    if (problem) throw new HttpError(400, problem, 'WEAK_PASSWORD');
    run('UPDATE users SET password_hash = ? WHERE id = ?', [hashPassword(password), req.user.id]);
    // После смены пароля существующая сессия больше не действительна.
    run('DELETE FROM auth_tokens WHERE user_id = ?', [req.user.id]);
    destroySession(req, res);
    res.json({ message: 'Пароль изменён. Войдите заново.' });
  } catch (error) { next(error); }
});

export default router;
