/**
 * Подключение к базе данных WordLangi и работа со схемой.
 *
 * Используется встроенный модуль node:sqlite (Node.js >= 22.5), поэтому
 * проект не требует нативных зависимостей и внешнего СУБД-сервера.
 *
 * Все запросы в проекте выполняются только через подготовленные выражения
 * с плейсхолдерами "?" — пользовательские данные никогда не подставляются
 * в SQL-строку, что исключает SQL-инъекции.
 */
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { config } from './config.js';

mkdirSync(path.dirname(config.dbPath), { recursive: true });

export const db = new DatabaseSync(config.dbPath);

db.exec('PRAGMA journal_mode = WAL');
db.exec('PRAGMA foreign_keys = ON');
db.exec('PRAGMA busy_timeout = 5000');

/**
 * Миграции применяются строго по одной, в порядке возрастания версии.
 * Таблица schema_migrations хранит уже выполненные версии, поэтому повторный
 * запуск сервера безопасен.
 */
const migrations = [
  {
    version: 1,
    name: 'initial-schema',
    sql: `
      CREATE TABLE roles (
        id          INTEGER PRIMARY KEY,
        name        TEXT NOT NULL UNIQUE,
        description TEXT NOT NULL
      );

      CREATE TABLE users (
        id            INTEGER PRIMARY KEY,
        role_id       INTEGER NOT NULL REFERENCES roles(id),
        name          TEXT NOT NULL,
        email         TEXT NOT NULL UNIQUE COLLATE NOCASE,
        password_hash TEXT NOT NULL,
        avatar        TEXT NOT NULL DEFAULT '',
        interests     TEXT NOT NULL DEFAULT '',
        daily_goal    INTEGER NOT NULL DEFAULT 30,
        is_active     INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
        created_at    TEXT NOT NULL,
        last_seen_at  TEXT
      );

      CREATE TABLE auth_tokens (
        id              INTEGER PRIMARY KEY,
        user_id         INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        token_hash      TEXT NOT NULL UNIQUE,
        csrf_token_hash TEXT NOT NULL DEFAULT '',
        created_at      TEXT NOT NULL,
        expires_at      TEXT NOT NULL,
        last_used_at    TEXT,
        user_agent      TEXT NOT NULL DEFAULT ''
      );

      CREATE TABLE categories (
        id         INTEGER PRIMARY KEY,
        title      TEXT NOT NULL UNIQUE COLLATE NOCASE,
        created_at TEXT NOT NULL
      );

      CREATE TABLE levels (
        id         INTEGER PRIMARY KEY,
        name       TEXT NOT NULL UNIQUE,
        sort_order INTEGER NOT NULL
      );

      CREATE TABLE words (
        id          INTEGER PRIMARY KEY,
        en          TEXT NOT NULL,
        ru          TEXT NOT NULL,
        phonetic    TEXT NOT NULL DEFAULT '',
        example     TEXT NOT NULL DEFAULT '',
        category_id INTEGER NOT NULL REFERENCES categories(id),
        level_id    INTEGER NOT NULL REFERENCES levels(id),
        owner_id    INTEGER REFERENCES users(id) ON DELETE CASCADE,
        is_custom   INTEGER NOT NULL DEFAULT 0 CHECK (is_custom IN (0, 1)),
        created_at  TEXT NOT NULL
      );

      CREATE TABLE favorites (
        user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        word_id    INTEGER NOT NULL REFERENCES words(id) ON DELETE CASCADE,
        created_at TEXT NOT NULL,
        PRIMARY KEY (user_id, word_id)
      );

      CREATE TABLE user_word_progress (
        id             INTEGER PRIMARY KEY,
        user_id        INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        word_id        INTEGER NOT NULL REFERENCES words(id) ON DELETE CASCADE,
        stage          INTEGER NOT NULL DEFAULT 0,
        interval_days  INTEGER NOT NULL DEFAULT 0,
        due_at         TEXT NOT NULL,
        learned_at     TEXT,
        last_review_at TEXT,
        UNIQUE (user_id, word_id)
      );

      CREATE TABLE quiz_results (
        id         INTEGER PRIMARY KEY,
        user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        quiz_type  TEXT NOT NULL CHECK (quiz_type IN ('choice', 'typing', 'matching')),
        total      INTEGER NOT NULL CHECK (total >= 0),
        correct    INTEGER NOT NULL CHECK (correct >= 0),
        created_at TEXT NOT NULL,
        CHECK (correct <= total)
      );

      CREATE TABLE activity_days (
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        day     TEXT NOT NULL,
        count   INTEGER NOT NULL DEFAULT 0 CHECK (count >= 0),
        words   INTEGER NOT NULL DEFAULT 0 CHECK (words >= 0),
        PRIMARY KEY (user_id, day)
      );

      CREATE TABLE user_settings (
        user_id        INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
        theme          TEXT NOT NULL DEFAULT 'light',
        daily_reminder INTEGER NOT NULL DEFAULT 0 CHECK (daily_reminder IN (0, 1))
      );

      CREATE INDEX idx_words_category ON words(category_id);
      CREATE INDEX idx_words_level ON words(level_id);
      CREATE INDEX idx_words_owner ON words(owner_id);
      CREATE INDEX idx_progress_user_due ON user_word_progress(user_id, due_at);
      CREATE INDEX idx_quiz_user ON quiz_results(user_id, created_at);
      CREATE INDEX idx_tokens_expiry ON auth_tokens(expires_at);
    `
  },
  {
    version: 4,
    name: 'user-achievements',
    sql: `
      CREATE TABLE user_achievements (
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        achievement_key TEXT NOT NULL,
        unlocked_at TEXT NOT NULL,
        PRIMARY KEY (user_id, achievement_key)
      );
      CREATE INDEX idx_user_achievements_user ON user_achievements(user_id);
    `
  },
  {
    version: 5,
    name: 'language-courses-and-study-history',
    sql: `
      ALTER TABLE users ADD COLUMN language TEXT NOT NULL DEFAULT 'en';
      ALTER TABLE words ADD COLUMN language TEXT NOT NULL DEFAULT 'en';
      CREATE INDEX idx_words_language ON words(language);
      ALTER TABLE quiz_results ADD COLUMN language TEXT NOT NULL DEFAULT 'en';
      ALTER TABLE quiz_results ADD COLUMN title TEXT NOT NULL DEFAULT '';
      ALTER TABLE quiz_results ADD COLUMN level TEXT NOT NULL DEFAULT '';
      ALTER TABLE quiz_results ADD COLUMN material_id INTEGER;
      ALTER TABLE quiz_results ADD COLUMN answers TEXT NOT NULL DEFAULT '[]';
      ALTER TABLE quiz_results ADD COLUMN attempt_key TEXT;
      CREATE UNIQUE INDEX idx_quiz_attempt ON quiz_results(user_id, attempt_key);
      ALTER TABLE activity_days RENAME TO old_activity_days;
      CREATE TABLE activity_days (
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        language TEXT NOT NULL DEFAULT 'en',
        day TEXT NOT NULL,
        count INTEGER NOT NULL DEFAULT 0 CHECK (count >= 0),
        words INTEGER NOT NULL DEFAULT 0 CHECK (words >= 0),
        PRIMARY KEY (user_id, language, day)
      );
      INSERT INTO activity_days (user_id, day, count, words)
      SELECT user_id, day, count, words FROM old_activity_days;
      DROP TABLE old_activity_days;

      CREATE TABLE study_materials (
        id INTEGER PRIMARY KEY,
        language TEXT NOT NULL,
        kind TEXT NOT NULL CHECK (kind IN ('cards', 'choice', 'typing', 'matching')),
        title TEXT NOT NULL,
        category_id INTEGER NOT NULL REFERENCES categories(id),
        word_ids TEXT NOT NULL,
        level TEXT NOT NULL DEFAULT ''
      );
      CREATE INDEX idx_materials_language ON study_materials(language);
      CREATE TABLE completed_decks (
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        material_id INTEGER NOT NULL REFERENCES study_materials(id),
        completed_at TEXT NOT NULL,
        words TEXT NOT NULL,
        PRIMARY KEY (user_id, material_id)
      );
    `
  }
];

db.exec(`
  CREATE TABLE IF NOT EXISTS schema_migrations (
    version    INTEGER PRIMARY KEY,
    name       TEXT NOT NULL,
    applied_at TEXT NOT NULL
  );
`);

const applied = new Set(
  db.prepare('SELECT version FROM schema_migrations').all().map(row => Number(row.version))
);

for (const migration of migrations) {
  if (applied.has(migration.version)) continue;
  db.exec('BEGIN');
  try {
    db.exec(migration.sql);
    db.prepare('INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)')
      .run(migration.version, migration.name, new Date().toISOString());
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw new Error(`Миграция ${migration.version} (${migration.name}) не применена: ${error.message}`);
  }
}

/**
 * node:sqlite принимает только null, number, bigint и string.
 * Этот помощник приводит boolean к 0/1, а undefined — к null.
 */
function normalizeParams(params) {
  return params.map(value => {
    if (value === undefined || value === null) return null;
    if (typeof value === 'boolean') return value ? 1 : 0;
    if (typeof value === 'number' && !Number.isFinite(value)) return null;
    if (typeof value === 'bigint') return value;
    if (Array.isArray(value) || (typeof value === 'object' && !(value instanceof Uint8Array))) {
      return JSON.stringify(value);
    }
    return value;
  });
}

function plain(row) {
  return row ? { ...row } : row;
}

export function all(sql, params = []) {
  return db.prepare(sql).all(...normalizeParams(params)).map(plain);
}

export function get(sql, params = []) {
  return plain(db.prepare(sql).get(...normalizeParams(params)));
}

export function run(sql, params = []) {
  const result = db.prepare(sql).run(...normalizeParams(params));
  return { changes: Number(result.changes), lastInsertRowid: Number(result.lastInsertRowid) };
}

export function transaction(callback) {
  db.exec('BEGIN');
  try {
    const result = callback();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

export function scalar(sql, params = [], fallback = null) {
  const row = get(sql, params);
  if (!row) return fallback;
  const value = Object.values(row)[0];
  return value === undefined || value === null ? fallback : value;
}

export default { db, all, get, run, transaction, scalar };
