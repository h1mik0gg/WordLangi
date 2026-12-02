/**
 * Минимальная работа с куками без внешних зависимостей: разбор Cookie-заголовка
 * и установка Set-Cookie с флагами HttpOnly / SameSite / Secure.
 */
const CACHE = Symbol.for('wordlangi.cookies');

function serialize(name, value, options = {}) {
  const parts = [`${encodeURIComponent(name)}=${encodeURIComponent(value)}`];
  if (options.maxAge !== undefined) parts.push(`Max-Age=${Math.floor(options.maxAge)}`);
  if (options.expires) parts.push(`Expires=${new Date(options.expires).toUTCString()}`);
  parts.push(`Path=${options.path || '/'}`);
  if (options.httpOnly) parts.push('HttpOnly');
  if (options.secure) parts.push('Secure');
  parts.push(`SameSite=${options.sameSite || 'Lax'}`);
  return parts.join('; ');
}

export function cookieParser(req, res, next) {
  const header = req.headers.cookie;
  req.cookies = {};
  if (typeof header === 'string') {
    for (const chunk of header.split(';')) {
      const index = chunk.indexOf('=');
      if (index < 0) continue;
      const key = chunk.slice(0, index).trim();
      const value = chunk.slice(index + 1).trim();
      if (!key || key in req.cookies) continue;
      try { req.cookies[key] = decodeURIComponent(value); } catch { req.cookies[key] = value; }
    }
  }

  res[CACHE] = [];
  res.cookie = (name, value, options) => {
    res[CACHE].push(serialize(name, String(value), options));
    res.setHeader('Set-Cookie', res[CACHE]);
    return res;
  };
  res.clearCookie = (name, options = {}) => {
    res[CACHE].push(serialize(name, '', { ...options, expires: new Date(0), maxAge: 0 }));
    res.setHeader('Set-Cookie', res[CACHE]);
    return res;
  };
  next();
}
