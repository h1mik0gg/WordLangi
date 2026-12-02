/**
 * Темы словаря.
 *
 *   GET    /api/categories           — список тем (публично)
 *   POST   /api/categories           — добавить тему (модератор/админ)
 *   DELETE /api/categories/:title    — удалить тему (модератор/админ)
 */
import { Router } from 'express';
import { get, all, run } from '../db.js';
import { requireAuth, requireRole } from '../auth.js';
import { HttpError, cleanText } from '../http.js';

const router = Router();

router.get('/', (req, res) => {
  res.json(all('SELECT title FROM categories ORDER BY title').map(row => row.title));
});

router.post('/', requireAuth, requireRole('moderator', 'admin'), (req, res, next) => {
  try {
    const title = cleanText(req.body?.title, { field: 'Название темы', max: 60, required: true, min: 2 });
    if (get('SELECT id FROM categories WHERE title = ? COLLATE NOCASE', [title])) {
      throw new HttpError(409, 'Такая тема уже есть.', 'DUPLICATE_CATEGORY');
    }
    const { lastInsertRowid } = run('INSERT INTO categories (title, created_at) VALUES (?, ?)', [title, new Date().toISOString()]);
    res.status(201).json({ id: lastInsertRowid, title });
  } catch (error) { next(error); }
});

router.delete('/:title', requireAuth, requireRole('moderator', 'admin'), (req, res, next) => {
  try {
    const title = cleanText(req.params.title, { field: 'Название темы', max: 60, required: true });
    const category = get('SELECT id FROM categories WHERE title = ? COLLATE NOCASE', [title]);
    if (!category) throw new HttpError(404, 'Тема не найдена.', 'CATEGORY_NOT_FOUND');
    const used = get('SELECT COUNT(*) AS total FROM words WHERE category_id = ?', [category.id]);
    if (Number(used?.total || 0) > 0) {
      throw new HttpError(409, 'Сначала переместите или удалите слова из этой темы.', 'CATEGORY_IN_USE');
    }
    if (get('SELECT id FROM study_materials WHERE category_id = ?', [category.id])) {
      throw new HttpError(409, 'Тема используется в карточках или тестах.', 'CATEGORY_IN_USE');
    }
    run('DELETE FROM categories WHERE id = ?', [category.id]);
    res.json({ deleted: true, title });
  } catch (error) { next(error); }
});

export default router;
