/**
 * Маршруты авторизации.
 *
 *   POST /api/auth/register — создать профиль
 *   POST /api/auth/login    — войти
 *   POST /api/auth/logout   — выйти
 *   GET  /api/auth/me       — текущий пользователь
 *   GET  /api/auth/sessions — список активных сессий
 */
import { Router } from 'express';
import {
  createSession, destroySession, findUserByEmail, loadUserRow,
  publicUser, registerUser, requireAuth, resetLoginThrottle,
  sessionsOfUser, throttleLogin, isValidEmail, passwordProblem, verifyPassword
} from '../auth.js';
import { HttpError, cleanText } from '../http.js';

const router = Router();

const clientKey = req => `${req.ip || 'unknown'}|${String(req.body?.email || '').toLowerCase()}`;

router.post('/register', (req, res, next) => {
  try {
    const name = cleanText(req.body?.name, { field: 'Имя', max: 60, required: true, min: 2 });
    const emailRaw = cleanText(req.body?.email, { field: 'Электронная почта', max: 190, required: true });
    const email = emailRaw.toLowerCase();
    const password = String(req.body?.password || '');
    const confirm = String(req.body?.confirm || '');

    if (!isValidEmail(email)) throw new HttpError(400, 'Проверьте формат электронной почты.', 'INVALID_EMAIL');
    const weak = passwordProblem(password);
    if (weak) throw new HttpError(400, weak, 'WEAK_PASSWORD');
    if (password !== confirm) throw new HttpError(400, 'Пароли не совпадают.', 'PASSWORD_MISMATCH');
    if (findUserByEmail(email)) throw new HttpError(409, 'Профиль с такой почтой уже существует.', 'EMAIL_TAKEN');

    const row = registerUser({ name, email, password });
    createSession(res, Number(row.id), req.get('user-agent') || '');
    res.status(201).json({ user: publicUser(row), message: 'Профиль создан.' });
  } catch (error) { next(error); }
});

router.post('/login', (req, res, next) => {
  try {
    const email = cleanText(req.body?.email, { field: 'Электронная почта', max: 190, required: true }).toLowerCase();
    const password = String(req.body?.password || '');
    const key = clientKey(req);
    const waitSeconds = throttleLogin(key);
    if (waitSeconds > 0) {
      throw new HttpError(429, `Слишком много попыток входа. Подождите ${waitSeconds} с.`, 'TOO_MANY_ATTEMPTS', { retryAfter: waitSeconds });
    }

    const row = findUserByEmail(email);
    if (!row || !verifyPassword(password, row.password_hash)) {
      throw new HttpError(401, 'Неверная почта или пароль.', 'INVALID_CREDENTIALS');
    }
    if (!Number(row.is_active)) throw new HttpError(403, 'Профиль отключён администратором.', 'USER_DISABLED');

    resetLoginThrottle(key);
    createSession(res, Number(row.id), req.get('user-agent') || '');
    res.json({ user: publicUser(loadUserRow(row.id)), message: 'Вы вошли.' });
  } catch (error) { next(error); }
});

router.post('/logout', (req, res) => {
  destroySession(req, res);
  res.json({ message: 'Вы вышли из профиля.', authenticated: false });
});

router.get('/me', (req, res) => {
  res.json({ user: req.user || null, authenticated: Boolean(req.user) });
});

router.get('/sessions', requireAuth, (req, res) => {
  res.json(sessionsOfUser(req.user.id).map(row => ({
    id: Number(row.id),
    createdAt: row.created_at,
    expiresAt: row.expires_at,
    agent: row.user_agent
  })));
});

export default router;
