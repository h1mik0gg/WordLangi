/**
 * Словарь: слова и темы.
 *
 *   GET    /api/words              — список слов (публично, фильтры q/category/level)
 *   GET    /api/words/:id          — одно слово
 *   POST   /api/words              — добавить своё слово (нужен вход)
 *   PATCH  /api/words/:id          — изменить слово (автор или персонал)
 *   DELETE /api/words/:id          — удалить слово (автор или персонал)
 *   GET    /api/words/meta/levels  — уровни сложности
 */
import { Router } from 'express';
import { get, all, run, scalar, transaction } from '../db.js';
import { requireAuth } from '../auth.js';
import { HttpError, cleanText, cleanId } from '../http.js';

const router = Router();

const WORD_SELECT = `
  SELECT w.id, w.en, w.ru, w.phonetic, w.example, w.is_custom, w.owner_id, w.created_at,
         w.language, c.title AS category, l.name AS level
  FROM words w
  JOIN categories c ON c.id = w.category_id
  JOIN levels l ON l.id = w.level_id`;

/** Строка БД → объект слова в том же формате, что использует фронтенд. */
export function toWord(row) {
  if (!row) return null;
  return {
    id: Number(row.id),
    en: row.en,
    ru: row.ru,
    phon: row.phonetic || '',
    ex: row.example || '',
    cat: row.category,
    level: row.level,
    language: row.language,
    custom: Boolean(Number(row.is_custom))
  };
}

export function findWordById(id) {
  return toWord(get(`${WORD_SELECT} WHERE w.id = ?`, [id]));
}

/** Модератор и админ могут править любой словарь, обычный пользователь — только свои слова. */
function canEditWord(user, wordRow) {
  if (['moderator', 'admin'].includes(user.role)) return true;
  return Boolean(Number(wordRow.is_custom)) && Number(wordRow.owner_id) === Number(user.id);
}

/** Проверяет существование темы/уровня по названию и возвращает id. */
export function resolveCategory(title, fallbackId = null) {
  const id = scalar('SELECT id FROM categories WHERE title = ?', [title]);
  if (id) return Number(id);
  if (fallbackId) return Number(fallbackId);
  throw new HttpError(400, 'Такой темы ещё нет в словаре.', 'INVALID_CATEGORY');
}

function resolveLevel(name, fallbackId = null) {
  const id = scalar('SELECT id FROM levels WHERE name = ?', [name]);
  if (id) return Number(id);
  if (fallbackId) return Number(fallbackId);
  throw new HttpError(400, 'Неизвестный уровень сложности.', 'INVALID_LEVEL');
}

router.get('/', (req, res) => {
  const where = ['w.language = ?'];
  const params = [req.user?.language || 'en'];
  if (req.query.category) { where.push('c.title = ?'); params.push(String(req.query.category).slice(0, 80)); }
  if (req.query.level) { where.push('l.name = ?'); params.push(String(req.query.level).slice(0, 40)); }
  if (req.query.q) {
    const needle = String(req.query.q).slice(0, 80).replace(/[\\%_]/g, match => `\\${match}`);
    where.push("(w.en LIKE ? ESCAPE '\\' OR w.ru LIKE ? ESCAPE '\\' OR w.phonetic LIKE ? ESCAPE '\\')");
    params.push(`%${needle}%`, `%${needle}%`, `%${needle}%`);
  }
  const rows = all(`${WORD_SELECT} ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY w.en COLLATE NOCASE`, params);
  res.json(rows.map(toWord));
});

/** Специальные маршруты должны стоять раньше /:id, иначе их «съест» параметр. */
router.get('/meta/levels', (req, res) => {
  res.json(all('SELECT name FROM levels ORDER BY sort_order').map(row => row.name));
});

router.get('/:id', (req, res, next) => {
  try {
    const word = findWordById(cleanId(req.params.id, 'Идентификатор слова'));
    if (!word) throw new HttpError(404, 'Слово не найдено.', 'WORD_NOT_FOUND');
    res.json(word);
  } catch (error) { next(error); }
});

router.post('/', requireAuth, (req, res, next) => {
  try {
    const en = cleanText(req.body?.en, { field: 'Слово', max: 60, required: true, min: 1 });
    const ru = cleanText(req.body?.ru, { field: 'Перевод', max: 160, required: true, min: 1 });
    const phonetic = cleanText(req.body?.phon, { field: 'Транскрипция', max: 80 });
    const example = cleanText(req.body?.ex, { field: 'Пример', max: 240 });
    const categoryId = resolveCategory(cleanText(req.body?.cat, { field: 'Тема', max: 80, required: true }));
    const defaultLevel = scalar('SELECT id FROM levels WHERE sort_order = 2');
    const levelId = resolveLevel(cleanText(req.body?.level, { field: 'Уровень', max: 40 }) || 'Средний', defaultLevel);
    if (get('SELECT id FROM words WHERE language = ? AND en = ? COLLATE NOCASE', [req.user.language, en])) {
      throw new HttpError(409, 'Такое слово уже есть в словаре.', 'DUPLICATE_WORD');
    }
    const { lastInsertRowid } = run(
      'INSERT INTO words (en, ru, phonetic, example, category_id, level_id, owner_id, is_custom, created_at, language) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?)',
      [en, ru, phonetic, example, categoryId, levelId, req.user.id, new Date().toISOString(), req.user.language]
    );
    res.status(201).json(findWordById(lastInsertRowid));
  } catch (error) { next(error); }
});

router.patch('/:id', requireAuth, (req, res, next) => {
  try {
    const id = cleanId(req.params.id, 'Идентификатор слова');
    const row = get('SELECT id, is_custom, owner_id, category_id, level_id FROM words WHERE id = ?', [id]);
    if (!row) throw new HttpError(404, 'Слово не найдено.', 'WORD_NOT_FOUND');
    if (!canEditWord(req.user, row)) throw new HttpError(403, 'Менять можно только собственные слова.', 'FORBIDDEN');
    const en = cleanText(req.body?.en, { field: 'Слово', max: 60, required: true });
    const ru = cleanText(req.body?.ru, { field: 'Перевод', max: 160, required: true });
    const phonetic = cleanText(req.body?.phon, { field: 'Транскрипция', max: 80 });
    const example = cleanText(req.body?.ex, { field: 'Пример', max: 240 });
    const categoryId = resolveCategory(cleanText(req.body?.cat, { field: 'Тема', max: 80 }) || '', row.category_id);
    const levelId = resolveLevel(cleanText(req.body?.level, { field: 'Уровень', max: 40 }) || '', row.level_id);
    run('UPDATE words SET en = ?, ru = ?, phonetic = ?, example = ?, category_id = ?, level_id = ? WHERE id = ?',
      [en, ru, phonetic, example, categoryId, levelId, id]);
    res.json(findWordById(id));
  } catch (error) { next(error); }
});

router.delete('/:id', requireAuth, (req, res, next) => {
  try {
    const id = cleanId(req.params.id, 'Идентификатор слова');
    const row = get('SELECT id, is_custom, owner_id FROM words WHERE id = ?', [id]);
    if (!row) throw new HttpError(404, 'Слово не найдено.', 'WORD_NOT_FOUND');
    if (!canEditWord(req.user, row)) throw new HttpError(403, 'Удалять можно только собственные слова.', 'FORBIDDEN');
    transaction(() => {
      const materials = all(`SELECT id, word_ids FROM study_materials
        WHERE ? IN (SELECT value FROM json_each(word_ids))`, [id]);
      for (const material of materials) {
        const remaining = JSON.parse(material.word_ids).filter(wordId => wordId !== id);
        run('UPDATE study_materials SET word_ids = ? WHERE id = ?', [remaining, material.id]);
      }
      run('DELETE FROM words WHERE id = ?', [id]);
    });
    res.json({ deleted: true, id });
  } catch (error) { next(error); }
});

export default router;
