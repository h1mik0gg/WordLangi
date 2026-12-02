/**
 * Конфигурация сервера. Значения читаются из переменных окружения и файла .env
 * в корне проекта (собственный мини-парсер, чтобы не тянуть лишние зависимости).
 * Переменные окружения имеют приоритет над файлом .env.
 */
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
export const projectRoot = path.resolve(here, '..');

function parseEnvFile(filePath) {
  const result = {};
  if (!existsSync(filePath)) return result;
  for (const rawLine of readFileSync(filePath, 'utf8').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const separator = line.indexOf('=');
    if (separator < 0) continue;
    const key = line.slice(0, separator).trim();
    let value = line.slice(separator + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    result[key] = value;
  }
  return result;
}

const fromFile = parseEnvFile(path.join(projectRoot, '.env'));
const read = (key, fallback) => {
  const value = process.env[key] ?? fromFile[key];
  return value === undefined || value === '' ? fallback : value;
};

export const config = {
  port: Number(read('PORT', 3000)),
  dbPath: path.resolve(projectRoot, read('DB_PATH', './data/wordlangi.db')),
  sessionSecret: read('SESSION_SECRET', 'wordlangi-development-secret'),
  sessionTtlHours: Number(read('SESSION_TTL_HOURS', 720)),
  publicDir: projectRoot,
  isProduction: read('NODE_ENV', 'development') === 'production'
};

export default config;
