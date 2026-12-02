/**
 * WordLangi — HTTP-сервер.
 *
 * Запуск:  npm start   (Node.js 22.5+, флаг --experimental-sqlite уже в скрипте)
 * Адрес:   http://localhost:3000
 *
 * Сервер отдаёт статикой существующие страницы проекта и подключает JSON API
 * на префиксе /api. Дизайн и разметка страниц не меняются: фронтенд тот же,
 * только данные приходят из SQLite вместо localStorage.
 */
import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { config } from './server/config.js';
import { seed } from './server/seed.js';
import { cookieParser } from './server/cookies.js';
import { attachSession, requireCsrf } from './server/auth.js';
import { HttpError } from './server/http.js';

import authRoutes from './server/routes/auth.js';
import wordsRoutes from './server/routes/words.js';
import categoriesRoutes from './server/routes/categories.js';
import favoritesRoutes from './server/routes/favorites.js';
import progressRoutes from './server/routes/progress.js';
import profileRoutes from './server/routes/profile.js';
import adminRoutes from './server/routes/admin.js';
import materialsRoutes from './server/routes/materials.js';
import bootstrapRoutes from './server/routes/bootstrap.js';

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.set('etag', 'strong');

seed();

/* ------------------------------ безопасность ------------------------------ */

/**
 * Заголовки безопасности.
 *
 * Content-Security-Policy запрещает выполнение произвольного JavaScript, поэтому
 * даже если в данные просочится <script>, браузер его не запустит. Разрешены
 * только собственные скрипты проекта, стили Google Fonts, картинка-логотип,
 * фото Unsplash из CSS и data:URL для аватаров.
 */
function securityHeaders(req, res, next) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'geolocation=(), camera=(), microphone=(), payment=()');
  res.setHeader(
    'Content-Security-Policy',
    [
      "default-src 'self'",
      "script-src 'self'",
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "font-src 'self' https://fonts.gstatic.com",
      "img-src 'self' data: https://images.unsplash.com",
      "connect-src 'self'",
      "form-action 'self'",
      "base-uri 'self'",
      "object-src 'none'",
      "frame-ancestors 'none'"
    ].join('; ')
  );
  if (config.isProduction) {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  next();
}

app.use(securityHeaders);
app.use(cookieParser);
app.use(express.json({ limit: '1.5mb' }));
app.use(express.urlencoded({ extended: false, limit: '64kb' }));

/** Кука сессии читается только на сервере, роль и права проверяются в API. */
app.use(attachSession);

/* --------------------------------- API ------------------------------------ */

const api = express.Router();
api.use(express.json({ limit: '1.5mb' }));
api.use(requireCsrf);

api.get('/health', (req, res) => res.json({ status: 'ok', time: new Date().toISOString() }));
api.use('/auth', authRoutes);
api.use('/bootstrap', bootstrapRoutes);
api.use('/words', wordsRoutes);
api.use('/categories', categoriesRoutes);
api.use('/favorites', favoritesRoutes);
api.use('/progress', progressRoutes);
api.use('/profile', profileRoutes);
api.use('/admin', adminRoutes);
api.use('/materials', materialsRoutes);

/** Всё, что не смонтировано выше, — несуществующий метод API. */
api.use((req, res, next) => {
  next(new HttpError(404, `Метод API не найден: ${req.method} ${req.originalUrl}`, 'API_NOT_FOUND'));
});

api.use((req, res) => {
  res.status(404).json({ error: 'Метод API не найден.', code: 'API_NOT_FOUND' });
});

app.use('/api', api);

/* ------------------------------ статика сайта ------------------------------ */

/**
 * HTML отдаём без кэша, чтобы после обновления всегда была актуальная версия.
 * Остальные файлы кэшируются браузером по ETag.
 */
app.use(express.static(config.publicDir, {
  index: false,
  extensions: ['html'],
  maxAge: config.isProduction ? '1h' : 0,
  etag: true,
  setHeaders(res, filePath) {
    if (filePath.endsWith('.html')) res.setHeader('Cache-Control', 'no-store');
  }
}));

app.get('/', attachSession, (req, res) => {
  res.setHeader('Cache-Control', 'no-store');

  if (req.user?.role === 'admin') {
    return res.redirect('/admin.html');
  }

  return res.sendFile(path.join(config.publicDir, 'index.html'));
});

const notFoundPage = path.join(config.publicDir, '404.html');
const serverErrorPage = path.join(config.publicDir, '500.html');

function sendPage(res, status, file, fallback) {
  fs.readFile(file, 'utf8', (error, html) => {
    if (error) {
      res.status(status).type('html').send(fallback);
      return;
    }
    res.status(status).type('html').send(html);
  });
}

/** Кастомная страница 404 для любого неизвестного адреса. */
app.use((req, res, next) => {
  if (req.path.startsWith('/api/')) {
    return res.status(404).json({ error: 'Метод API не найден.', code: 'API_NOT_FOUND' });
  }
  return sendPage(res, 404, notFoundPage, '<!doctype html><meta charset="utf-8"><title>404</title><h1>Страница не найдена</h1><p><a href="/">На главную</a></p>');
});

/**
 * Кастомная страница 500: неизвестные ошибки не «вытекают» в браузер текстом
 * стека, в консоли сервера остаётся полная информация.
 */
app.use((error, req, res, next) => {
  const status = error instanceof HttpError ? error.status : Number(error?.status || error?.statusCode) || 500;
  const detail = error?.message || 'Неизвестная ошибка сервера';
  console.error(`[${new Date().toISOString()}] ${req.method} ${req.originalUrl} → ${status}: ${detail}\n${error?.stack || ''}`);

  if (status >= 500) console.error(error);

  if (req.path.startsWith('/api/')) {
    return res.status(status).json({
      error: status >= 500 ? 'На сервере произошла ошибка. Попробуйте ещё раз.' : detail,
      code: error?.code || (status >= 500 ? 'INTERNAL_ERROR' : 'BAD_REQUEST')
    });
  }
  if (status === 404) {
    return sendPage(res, 404, notFoundPage, '<!doctype html><meta charset="utf-8"><title>404</title><h1>Страница не найдена</h1><p><a href="/">На главную</a></p>');
  }
  if (status >= 500) {
    return sendPage(res, 500, serverErrorPage, '<!doctype html><meta charset="utf-8"><title>500</title><h1>Ошибка сервера</h1><p><a href="/">На главную</a></p>');
  }
  return res.status(status).send(`<h1>${status}</h1><p>${String(detail).replace(/[<>&"']/g, '')}</p>`);
});

const server = app.listen(config.port, () => {
  console.log(`WordLangi запущен: http://localhost:${config.port}`);
  console.log(`База данных: ${config.dbPath}`);
});

/** Корректное завершение работы, чтобы WAL-файл базы не остался «висячим». */
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    server.close(() => process.exit(0));
  });
}

export default app;
