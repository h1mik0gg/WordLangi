import { Router } from 'express';
import { all, get, run } from '../db.js';
import { requireAuth, requireRole } from '../auth.js';
import { cleanId, cleanText, HttpError } from '../http.js';
import { levels, quizFormats } from '../../js/courses.js';
import { resolveCategory } from './words.js';

const router = Router();
const selectMaterial = `
  SELECT m.*, c.title AS category FROM study_materials m
  JOIN categories c ON c.id = m.category_id`;

function toMaterial(row) {
  if (!row) return null;
  const { id, language, kind, title, category, level, word_ids } = row;
  return { id, language, kind, title, category, level, wordIds: JSON.parse(word_ids) };
}

export function getMaterials(language) {
  return all(`${selectMaterial} WHERE m.language = ? ORDER BY m.id`, [language]).map(toMaterial);
}

export function getMaterial(id, language) {
  return toMaterial(get(`${selectMaterial} WHERE m.id = ? AND m.language = ?`, [id, language]));
}

router.post('/', requireAuth, requireRole('admin', 'moderator'), (req, res, next) => {
  try {
    const { language } = req.user;
    const { kind, wordIds } = req.body || {};
    const title = cleanText(req.body?.title, { field: 'Название', max: 80, required: true, min: 2 });
    const category = cleanText(req.body?.category, { field: 'Тема', max: 60, required: true });
    const level = cleanText(req.body?.level, { field: 'Сложность', max: 20 });
    const categoryId = resolveCategory(category);
    if ((kind !== 'cards' && !Object.hasOwn(quizFormats, kind)) || (level && !levels.includes(level))) {
      throw new HttpError(400, 'Проверьте формат и сложность.', 'INVALID_MATERIAL');
    }
    const min = kind === 'cards' ? 1 : kind === 'matching' ? 2 : kind === 'choice' ? 4 : 1;
    if (!Array.isArray(wordIds) || wordIds.length < min || wordIds.length > 100) {
      throw new HttpError(400, `Выберите от ${min} до 100 слов.`, 'INVALID_MATERIAL');
    }
    const ids = [...new Set(wordIds.map(id => cleanId(id, 'Слово')))];
    if (ids.length !== wordIds.length || !ids.every(id => get(
      `SELECT w.id FROM words w JOIN levels l ON l.id = w.level_id
       WHERE w.id = ? AND w.language = ? AND w.category_id = ? AND (? = '' OR l.name = ?)`,
      [id, language, categoryId, level, level]
    ))) {
      throw new HttpError(400, 'Выберите разные слова из указанной темы и сложности.', 'INVALID_MATERIAL');
    }
    const { lastInsertRowid } = run(
      'INSERT INTO study_materials (language, kind, title, category_id, word_ids, level) VALUES (?, ?, ?, ?, ?, ?)',
      [language, kind, title, categoryId, ids, level]
    );
    res.status(201).json(getMaterial(lastInsertRowid, language));
  } catch (error) { next(error); }
});

export default router;
