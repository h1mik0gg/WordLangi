/**
 * Избранное пользователя.
 *
 *   GET   /api/favorites          — id избранных слов
 *   POST  /api/favorites          — добавить слово { wordId }
 *   DELETE /api/favorites/:wordId — убрать слово
 */
import { Router } from 'express';
import { get, all, run } from '../db.js';
import { requireAuth } from '../auth.js';
import { HttpError, cleanId } from '../http.js';

const router = Router();

router.use(requireAuth);

export function favoriteIds(userId, language = 'en') {
  return all('SELECT f.word_id FROM favorites f JOIN words w ON w.id = f.word_id WHERE f.user_id = ? AND w.language = ? ORDER BY f.created_at', [userId, language]).map(row => Number(row.word_id));
}

router.get('/', (req, res) => {
  res.json(favoriteIds(req.user.id, req.user.language));
});

router.post('/', (req, res, next) => {
  try {
    const wordId = cleanId(req.body?.wordId, 'Идентификатор слова');
    if (!get('SELECT id FROM words WHERE id = ? AND language = ?', [wordId, req.user.language])) throw new HttpError(404, 'Слово не найдено.', 'WORD_NOT_FOUND');
    if (get('SELECT word_id FROM favorites WHERE user_id = ? AND word_id = ?', [req.user.id, wordId])) {
      return res.json({ added: false, wordId });
    }
    run('INSERT INTO favorites (user_id, word_id, created_at) VALUES (?, ?, ?)', [req.user.id, wordId, new Date().toISOString()]);
    res.status(201).json({ added: true, wordId });
  } catch (error) { next(error); }
});

router.delete('/:wordId', (req, res, next) => {
  try {
    const wordId = cleanId(req.params.wordId, 'Идентификатор слова');
    run('DELETE FROM favorites WHERE user_id = ? AND word_id = ?', [req.user.id, wordId]);
    res.json({ added: false, wordId });
  } catch (error) { next(error); }
});

export default router;
