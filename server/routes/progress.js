/**
 * Прогресс пользователя: изученные слова, интервальные повторения, результаты
 * тестов и активность по дням.
 *
 *   GET  /api/progress              — снимок прогресса для bootstrap
 *   GET  /api/progress/due          — слова, которые пора повторить
 *   POST /api/progress/learn        — отметить слово изученным { wordId }
 *   POST /api/progress/review       — оценить повтор { wordId, rating }
 *   POST /api/progress/quiz-result  — сохранить результат теста
 */
import { Router } from 'express';
import { get, all, run, transaction } from '../db.js';
import { requireAuth } from '../auth.js';
import { HttpError, cleanId, cleanText, todayKey } from '../http.js';

import { getMaterial, getMaterials } from './materials.js';
import { achievementsFor } from '../achievements.js';
import { checkTypedAnswer } from '../../js/quiz.js';
import { levels } from '../../js/courses.js';

const DAY_MS = 86_400_000;
const router = Router();

router.use(requireAuth);

/** Приблизительный интервал следующего повтора по оценке сложности. */
function nextInterval(rating, current) {
  if (rating === 'easy') return Math.max(3, (current || 0) * 2 || 3);
  if (rating === 'hard') return 1;
  return Math.max(2, current || 2);
}

/** Счётчик занятий и выученных слов за конкретный день. */
function bumpActivity(userId, language, day, words) {
  run(
    `INSERT INTO activity_days (user_id, language, day, count, words) VALUES (?, ?, ?, 1, ?)
     ON CONFLICT (user_id, language, day) DO UPDATE SET count = count + 1, words = words + ?`,
    [userId, language, day, words, words]
  );
}

function quizRow(row) {
  return {
    id: row.id, date: row.created_at, total: row.total, correct: row.correct,
    type: row.quiz_type, title: row.title, level: row.level, materialId: row.material_id,
    answers: JSON.parse(row.answers)
  };
}

/** Снимок прогресса по выбранному языку. */
export function snapshot(userId, language = 'en') {
  const progress = all(`
    SELECT p.word_id, p.learned_at, p.due_at, p.interval_days, p.stage
    FROM user_word_progress p JOIN words w ON w.id = p.word_id
    WHERE p.user_id = ? AND w.language = ? ORDER BY p.learned_at, p.id`, [userId, language]);
  const learned = progress.filter(row => row.learned_at).map(row => row.word_id);
  const learnedHistory = progress.filter(row => row.learned_at)
    .map(row => ({ wordId: row.word_id, date: row.learned_at }));
  const review = progress.filter(row => row.due_at <= new Date().toISOString())
    .map(row => ({ wordId: row.word_id, dueAt: row.due_at, interval: row.interval_days, stage: row.stage }));

  const deckHistory = all(`
    SELECT d.*, m.title FROM completed_decks d JOIN study_materials m ON m.id = d.material_id
    WHERE d.user_id = ? AND m.language = ? ORDER BY d.completed_at DESC`, [userId, language])
    .map(row => ({ id: row.material_id, title: row.title, date: row.completed_at, words: JSON.parse(row.words) }));
  const quizResults = all(`SELECT * FROM quiz_results WHERE user_id = ? AND language = ?
    ORDER BY created_at DESC, id DESC`, [userId, language]).map(quizRow);

  const days = all('SELECT day, count, words FROM activity_days WHERE user_id = ? AND language = ?', [userId, language]);
  const cutoff = new Date();
  cutoff.setUTCDate(cutoff.getUTCDate() - 20);
  const activity = Object.fromEntries(days.filter(row => row.day >= cutoff.toISOString().slice(0, 10))
    .map(row => [row.day, row.count]));
  const todayCount = days.find(row => row.day === todayKey())?.words || 0;
  const todayGoal = get('SELECT daily_goal FROM users WHERE id = ?', [userId])?.daily_goal || 30;
  const activeDates = new Set(days.filter(row => row.count > 0).map(row => row.day));
  let streak = 0;
  const cursor = new Date();
  if (!activeDates.has(todayKey())) cursor.setUTCDate(cursor.getUTCDate() - 1);
  while (activeDates.has(cursor.toISOString().slice(0, 10))) {
    streak++;
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  }

  const favorites = get(`SELECT COUNT(*) AS total FROM favorites f JOIN words w ON w.id = f.word_id
    WHERE f.user_id = ? AND w.language = ?`, [userId, language]).total;
  const materials = getMaterials(language).filter(item => item.wordIds.length);
  const currentWordIds = new Set(all('SELECT id FROM words WHERE language = ?', [language]).map(row => row.id));
  const courseWordIds = new Set(materials.flatMap(item => item.wordIds).filter(id => currentWordIds.has(id)));
  const learnedIds = new Set(learned);
  const completedMaterials = new Set([...deckHistory.map(deck => deck.id), ...quizResults.map(quiz => quiz.materialId)]);
  const achievements = achievementsFor(userId, language, {
    learned: learned.length, favorites, tests: quizResults.length, days: activeDates.size, streak,
    decks: deckHistory.length,
    perfect: quizResults.filter(quiz => quiz.total > 0 && quiz.total === quiz.correct).length,
    typed: quizResults.filter(quiz => quiz.type === 'typing').length,
    matched: quizResults.filter(quiz => quiz.type === 'matching').length,
    dailyGoals: days.filter(row => row.words >= todayGoal).length,
    hardPerfect: Number(quizResults.some(quiz => quiz.level === 'Сложный' && quiz.total === 20 && quiz.correct === 20)),
    courseTotal: courseWordIds.size + materials.length,
    courseDone: [...courseWordIds].filter(id => learnedIds.has(id)).length
      + materials.filter(item => completedMaterials.has(item.id)).length
  });

  return { learned, learnedHistory, review, deckHistory, quizResults, activity, achievements, streak,
    totalActivityDays: activeDates.size, todayCount, todayGoal };
}

router.get('/', (req, res) => {
  res.json(snapshot(req.user.id, req.user.language));
});

router.get('/due', (req, res) => {
  const rows = all(
    `SELECT p.word_id, w.en, w.ru, w.phonetic, w.example, c.title AS category
     FROM user_word_progress p
     JOIN words w ON w.id = p.word_id
     JOIN categories c ON c.id = w.category_id
     WHERE p.user_id = ? AND w.language = ? AND p.due_at <= ?
     ORDER BY p.due_at ASC, p.id ASC`,
    [req.user.id, req.user.language, new Date().toISOString()]
  );
  res.json(rows.map(row => ({
    wordId: Number(row.word_id),
    en: row.en,
    ru: row.ru,
    phon: row.phonetic || '',
    ex: row.example || '',
    cat: row.category
  })));
});

router.post('/learn', (req, res, next) => {
  try {
    const wordId = cleanId(req.body?.wordId, 'Идентификатор слова');
    if (!get('SELECT id FROM words WHERE id = ? AND language = ?', [wordId, req.user.language])) throw new HttpError(404, 'Слово не найдено.', 'WORD_NOT_FOUND');
    const now = new Date().toISOString();
    const dueAt = new Date(Date.now() + DAY_MS).toISOString();
    transaction(() => {
      const previous = get('SELECT learned_at FROM user_word_progress WHERE user_id = ? AND word_id = ?', [req.user.id, wordId]);
      if (previous?.learned_at) return;
      run(
      `INSERT INTO user_word_progress (user_id, word_id, stage, interval_days, due_at, learned_at, last_review_at)
       VALUES (?, ?, 1, 1, ?, ?, ?)
       ON CONFLICT (user_id, word_id) DO UPDATE SET
         stage = MAX(stage, 1),
         interval_days = MAX(interval_days, 1),
         due_at = excluded.due_at,
         learned_at = COALESCE(user_word_progress.learned_at, excluded.learned_at),
         last_review_at = excluded.last_review_at`,
      [req.user.id, wordId, dueAt, now, now]
      );
      bumpActivity(req.user.id, req.user.language, todayKey(), 1);
    });
    res.json({ learned: true, wordId, dueAt });
  } catch (error) { next(error); }
});

router.post('/review', (req, res, next) => {
  try {
    const wordId = cleanId(req.body?.wordId, 'Идентификатор слова');
    if (!get('SELECT id FROM words WHERE id = ? AND language = ?', [wordId, req.user.language])) throw new HttpError(404, 'Слово не найдено.', 'WORD_NOT_FOUND');
    const rating = String(req.body?.rating || '').toLowerCase();
    if (!['easy', 'good', 'hard'].includes(rating)) {
      throw new HttpError(400, 'Оценка повтора: easy, good или hard.', 'INVALID_RATING');
    }
    const current = get('SELECT interval_days FROM user_word_progress WHERE user_id = ? AND word_id = ?', [req.user.id, wordId]);
    const days = nextInterval(rating, Number(current?.interval_days || 0));
    const now = new Date().toISOString();
    const dueAt = new Date(Date.now() + days * DAY_MS).toISOString();
    run(
      `INSERT INTO user_word_progress (user_id, word_id, stage, interval_days, due_at, learned_at, last_review_at)
       VALUES (?, ?, 1, ?, ?, ?, ?)
       ON CONFLICT (user_id, word_id) DO UPDATE SET
         stage = stage + 1,
         interval_days = excluded.interval_days,
         due_at = excluded.due_at,
         learned_at = COALESCE(user_word_progress.learned_at, excluded.learned_at),
         last_review_at = excluded.last_review_at`,
      [req.user.id, wordId, days, dueAt, now, now]
    );
    bumpActivity(req.user.id, req.user.language, todayKey(), 1);
    res.json({ rated: true, wordId, rating, interval: days, dueAt });
  } catch (error) { next(error); }
});

router.post('/deck-complete', (req, res, next) => {
  try {
    const { id: userId, language } = req.user;
    const material = getMaterial(cleanId(req.body?.materialId, 'Набор карточек'), language);
    if (material?.kind !== 'cards') throw new HttpError(404, 'Набор не найден.', 'MATERIAL_NOT_FOUND');
    const words = all(`SELECT w.id, w.en, w.ru, w.phonetic AS phon, w.example AS ex, p.learned_at
      FROM words w LEFT JOIN user_word_progress p ON p.word_id = w.id AND p.user_id = ?
      WHERE w.id IN (SELECT value FROM json_each(?)) AND w.language = ?`,
    [userId, material.wordIds, language]);
    if (!words.length || words.some(word => !word.learned_at)) {
      throw new HttpError(400, 'Сначала отметьте все слова набора изученными.', 'DECK_INCOMPLETE');
    }
    run('INSERT OR IGNORE INTO completed_decks (user_id, material_id, completed_at, words) VALUES (?, ?, ?, ?)',
      [userId, material.id, new Date().toISOString(), words.map(({ id, en, ru, phon, ex }) => ({ id, en, ru, phon, ex }))]);
    res.json({ completed: true });
  } catch (error) { next(error); }
});

router.post('/quiz-result', (req, res, next) => {
  try {
    const { id: userId, language } = req.user;
    const type = String(req.body?.type || 'choice').toLowerCase();
    if (!['choice', 'typing', 'matching'].includes(type)) throw new HttpError(400, 'Неизвестный формат теста.', 'INVALID_QUIZ_TYPE');
    const total = cleanId(req.body?.total, 'Количество вопросов');
    if (total > 100) throw new HttpError(400, 'Слишком много вопросов.', 'INVALID_DATA');

    const attemptKey = cleanText(req.body?.attemptKey, { field: 'Попытка', max: 80 }) || null;
    if (attemptKey) {
      const previous = get('SELECT * FROM quiz_results WHERE user_id = ? AND attempt_key = ?', [userId, attemptKey]);
      if (previous) return res.json(quizRow(previous));
    }

    const materialId = req.body?.materialId == null ? null : cleanId(req.body.materialId, 'Тест');
    const material = materialId ? getMaterial(materialId, language) : null;
    if (materialId && material?.kind !== type) throw new HttpError(404, 'Тест не найден.', 'MATERIAL_NOT_FOUND');
    const title = material?.title || cleanText(req.body?.title, { field: 'Название теста', max: 80 });
    const level = material?.level || cleanText(req.body?.level, { field: 'Сложность', max: 20 });
    if (level && !levels.includes(level)) throw new HttpError(400, 'Неизвестная сложность.', 'INVALID_DATA');
    let correct = Number(req.body?.correct);
    let answers = [];
    if (req.body?.answers !== undefined || materialId || level) {
      if (!Array.isArray(req.body.answers) || req.body.answers.length !== total) {
        throw new HttpError(400, 'Нужен ответ на каждый вопрос.', 'INVALID_DATA');
      }
      const ids = new Set();
      answers = req.body.answers.map(entry => {
        const wordId = cleanId(entry?.wordId, 'Слово');
        const word = get(`SELECT w.en, w.ru, l.name AS level FROM words w JOIN levels l ON l.id = w.level_id
          WHERE w.id = ? AND w.language = ?`, [wordId, language]);
        if (!word || ids.has(wordId) || (level && word.level !== level) ||
            (material && !material.wordIds.includes(wordId))) {
          throw new HttpError(400, 'Ответ содержит слово вне теста.', 'INVALID_DATA');
        }
        ids.add(wordId);
        const answer = cleanText(entry.answer, { field: 'Ответ', max: 160, required: true });
        return { wordId, word: word.en, answer, expected: word.ru,
          correct: type === 'typing' ? checkTypedAnswer(word, answer) : word.ru === answer };
      });
      if (material) {
        const available = get(`SELECT COUNT(*) AS total FROM words WHERE language = ?
          AND id IN (SELECT value FROM json_each(?))`, [language, material.wordIds]);
        if (total !== available.total) throw new HttpError(400, 'Нужны все вопросы теста.', 'INVALID_DATA');
      }
      correct = answers.filter(answer => answer.correct).length;
    }
    if (!Number.isInteger(correct) || correct < 0 || correct > total) {
      throw new HttpError(400, 'Количество верных ответов некорректно.', 'INVALID_DATA');
    }

    const result = transaction(() => {
      const { lastInsertRowid } = run(`
        INSERT INTO quiz_results (user_id, quiz_type, total, correct, created_at, language, title, level, material_id, answers, attempt_key)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [userId, type, total, correct, new Date().toISOString(), language, title, level, materialId, answers, attemptKey]);
      bumpActivity(userId, language, todayKey(), 0);
      return quizRow(get('SELECT * FROM quiz_results WHERE id = ?', [lastInsertRowid]));
    });
    res.status(201).json(result);
  } catch (error) { next(error); }
});

export default router;
