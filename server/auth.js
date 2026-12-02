/**
 * Авторизация WordLangi: регистрация, вход, сессионные токены и проверка прав.
 *
 * Как хранятся секреты:
 *   • пароль — только bcrypt-хеш (cost 12), исходный пароль не сохраняется;
 *   • сессионный токен — в HttpOnly-куке у браузера, в базе только его SHA-256-хеш;
 *   • CSRF-токен — в обычной куке (его читает фронтенд), в базе тоже только хеш.
 *
 * Все запросы к базе идут через подготовленные выражения с плейсхолдерами,
 * поэтому данные пользователя не участвуют в формировании SQL-текста.
 */
import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import { get, run, all, scalar } from './db.js';
import { config } from './config.js';

export const SESSION_COOKIE = 'wl_session';
export const CSRF_COOKIE = 'wl_csrf';
const BCRYPT_ROUNDS = 12;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function isValidEmail(value) {
  return typeof value === 'string' && value.trim().length <= 190 && EMAIL_RE.test(value.trim());
}

export function passwordProblem(value) {
  if (typeof value !== 'string' || value.length < 8 || value.length > 128) {
    return 'Пароль должен содержать не менее 8 символов.';
  }
  if (!/[0-9]/.test(value) && !/[^0-9A-Za-zА-Яа-яЁё\s]/.test(value)) {
    return 'Добавьте в пароль цифру или специальный символ — так он надёжнее.';
  }
  return '';
}

export const hashPassword = plain => bcrypt.hashSync(plain, BCRYPT_ROUNDS);
export function verifyPassword(plain, hash) {
  try { return bcrypt.compareSync(String(plain || ''), String(hash || '')); } catch { return false; }
}

export const sha256 = value => crypto.createHash('sha256').update(String(value)).digest('hex');
const randomToken = bytes => crypto.randomBytes(bytes).toString('hex');

function cookieOptions({ maxAge, httpOnly }) {
  return {
    maxAge,
    httpOnly,
    sameSite: 'lax',
    path: '/',
    secure: config.isProduction
  };
}

/** Создаёт запись сессии и выдаёт обе куки. */
export function createSession(res, userId, userAgent = '') {
  const token = randomToken(32);
  const csrfToken = randomToken(16);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + config.sessionTtlHours * 3600_000).toISOString();
  run(
    `INSERT INTO auth_tokens (user_id, token_hash, csrf_token_hash, created_at, expires_at, last_used_at, user_agent)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [userId, sha256(token), sha256(csrfToken), now.toISOString(), expiresAt, now.toISOString(), String(userAgent).slice(0, 250)]
  );
  run('DELETE FROM auth_tokens WHERE expires_at < ?', [now.toISOString()]);
  const maxAge = config.sessionTtlHours * 3600;
  res.cookie(SESSION_COOKIE, token, cookieOptions({ maxAge, httpOnly: true }));
  res.cookie(CSRF_COOKIE, csrfToken, cookieOptions({ maxAge, httpOnly: false }));
  return { csrfToken };
}

export function destroySession(req, res) {
  if (req.session) run('DELETE FROM auth_tokens WHERE id = ?', [req.session.id]);
  res.clearCookie(SESSION_COOKIE, cookieOptions({ maxAge: 0, httpOnly: true }));
  res.clearCookie(CSRF_COOKIE, cookieOptions({ maxAge: 0, httpOnly: false }));
}

/**
 * Профиль для ответа клиенту. Пароли и хеши никогда не уходят на фронтенд.
 */
export function publicUser(row) {
  if (!row) return null;
  return {
    id: Number(row.id),
    name: row.name,
    email: row.email,
    role: row.role_name || 'user',
    roleDescription: row.role_description || '',
    avatar: row.avatar || '',
    language: row.language || 'en',
    interests: row.interests || '',
    dailyGoal: Number(row.daily_goal) || 30,
    isActive: Number(row.is_active ?? 1) === 1,
    createdAt: row.created_at,
    lastSeenAt: row.last_seen_at || null
  };
}

/**
 * Middleware: читает HttpOnly-куку сессии, находит токен по хешу, подвешивает
 * req.user и req.session. Истёкшая или деактивированная сессия сбрасывается.
 */
export function attachSession(req, res, next) {
  const token = req.cookies?.[SESSION_COOKIE];
  if (typeof token !== 'string' || token.length < 16 || token.length > 256) return next();
  try {
    const session = get(
      `SELECT t.id, t.user_id, t.expires_at, t.csrf_token_hash, r.name AS role_name, r.description AS role_description,
              u.name, u.email, u.avatar, u.interests, u.language, u.daily_goal, u.is_active, u.created_at, u.last_seen_at
       FROM auth_tokens t
       JOIN users u ON u.id = t.user_id
       JOIN roles r ON r.id = u.role_id
       WHERE t.token_hash = ?`,
      [sha256(token)]
    );
    if (!session) return next();
    if (new Date(session.expires_at).getTime() < Date.now() || !Number(session.is_active)) {
      run('DELETE FROM auth_tokens WHERE id = ?', [session.id]);
      res.clearCookie(SESSION_COOKIE, cookieOptions({ maxAge: 0, httpOnly: true }));
      res.clearCookie(CSRF_COOKIE, cookieOptions({ maxAge: 0, httpOnly: false }));
      return next();
    }

    const csrfFromClient = req.cookies?.[CSRF_COOKIE];
    if (typeof csrfFromClient !== 'string' || sha256(csrfFromClient) !== session.csrf_token_hash) {
      const fresh = randomToken(16);
      run('UPDATE auth_tokens SET csrf_token_hash = ? WHERE id = ?', [sha256(fresh), session.id]);
      res.cookie(CSRF_COOKIE, fresh, cookieOptions({ maxAge: config.sessionTtlHours * 3600, httpOnly: false }));
      session.csrf_token_hash = sha256(fresh);
    }

    req.session = session;
    req.user = publicUser({
      ...session,
      id: session.user_id
    });

    const lastSeen = session.last_seen_at ? new Date(session.last_seen_at).getTime() : 0;
    if (Date.now() - lastSeen > 60_000) {
      run('UPDATE users SET last_seen_at = ? WHERE id = ?', [new Date().toISOString(), session.user_id]);
    }
  } catch (error) {
    console.error('[attachSession]', error.message);
  }
  return next();
}

export function requireAuth(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'Нужно войти в профиль.', code: 'AUTH_REQUIRED' });
  next();
}

/** Проверка роли на сервере — фронтенду в этом вопросе доверять нельзя. */
export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: 'Нужно войти в профиль.', code: 'AUTH_REQUIRED' });
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Недостаточно прав для этого действия.', code: 'FORBIDDEN' });
    }
    next();
  };
}

/** CSRF: заголовок должен совпадать с хешем токена, привязанным к сессии. */
export function requireCsrf(req, res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  if (!req.user) return next();
  const provided = req.get('x-csrf-token') || '';
  if (typeof provided !== 'string' || provided.length < 16 || provided.length > 128) {
    return res.status(403).json({ error: 'Нет CSRF-токена. Обновите страницу и войдите снова.', code: 'CSRF_MISSING' });
  }
  const expected = Buffer.from(req.session.csrf_token_hash, 'hex');
  const actual = Buffer.from(sha256(provided), 'hex');
  if (expected.length !== actual.length || !crypto.timingSafeEqual(expected, actual)) {
    return res.status(403).json({ error: 'CSRF-токен не совпадает. Обновите страницу и войдите снова.', code: 'CSRF_MISMATCH' });
  }
  next();
}

/* ================== защита от подбора пароля ================== */
const attempts = new Map();
const MAX_ATTEMPTS = 8;
const WINDOW_MS = 10 * 60_000;

export function throttleLogin(key) {
  const now = Date.now();
  const record = attempts.get(key) || { count: 0, resetAt: now + WINDOW_MS };
  if (record.resetAt < now) { record.count = 0; record.resetAt = now + WINDOW_MS; }
  record.count += 1;
  attempts.set(key, record);
  return record.count > MAX_ATTEMPTS ? Math.ceil((record.resetAt - now) / 1000) : 0;
}

export function resetLoginThrottle(key) {
  attempts.delete(key);
}

/* ================== пользователи ================== */

export function findUserByEmail(email) {
  return get('SELECT * FROM users WHERE email = ?', [String(email).trim()]);
}

export function loadUserRow(userId) {
  return get(
    `SELECT u.*, r.name AS role_name, r.description AS role_description
     FROM users u JOIN roles r ON r.id = u.role_id WHERE u.id = ?`,
    [userId]
  );
}

export function registerUser({ name, email, password }) {
  const roleId = scalar('SELECT id FROM roles WHERE name = ?', ['user']);
  const now = new Date().toISOString();
  const { lastInsertRowid } = run(
    `INSERT INTO users (role_id, name, email, password_hash, avatar, interests, daily_goal, is_active, created_at, last_seen_at)
     VALUES (?, ?, ?, ?, '', '', 30, 1, ?, NULL)`,
    [roleId, name, email, hashPassword(password), now]
  );
  run('INSERT INTO user_settings (user_id, theme, daily_reminder) VALUES (?, ?, 0)', [lastInsertRowid, 'light']);
  return loadUserRow(lastInsertRowid);
}

export function sessionsOfUser(userId) {
  return all('SELECT id, created_at, expires_at, user_agent FROM auth_tokens WHERE user_id = ? ORDER BY created_at DESC', [userId]);
}
