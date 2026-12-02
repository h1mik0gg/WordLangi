import { markActivity, saveState } from './storage.js';

export function shuffle(list) {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

const normalize = text => text.trim().toLocaleLowerCase('ru').replace(/[.,!?;:]/g, '').replace(/ё/g, 'е');

export function quizPool(state, { category = '', level = '' } = {}) {
  return state.words.filter(word => (!category || word.cat === category) && (!level || word.level === level));
}

export function makeQuiz(state, { type = 'choice', category = '', level = '', count = 5, material } = {}) {
  const words = material
    ? state.words.filter(word => material.wordIds.includes(word.id))
    : quizPool(state, { category, level });
  if (!words.length || (!material && words.length < count)) return null;
  return {
    type: material?.kind || type,
    category: material?.category || category,
    level: material?.level || level,
    title: material?.title || category || 'Все темы',
    materialId: material?.id ?? null,
    attemptKey: globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`,
    questions: shuffle(words).slice(0, material ? words.length : count),
    answers: [],
    index: 0,
    correct: 0
  };
}

export function choicesFor(state, word) {
  const alternatives = [...new Set(state.words.map(item => item.ru))].filter(answer => answer !== word.ru);
  return shuffle([word.ru, ...shuffle(alternatives).slice(0, 3)]);
}

export function checkTypedAnswer(word, answer) {
  return normalize(word.ru) === normalize(answer) || word.ru.split(',').some(value => normalize(value) === normalize(answer));
}

export function quizResult(quiz) {
  return {
    date: new Date().toISOString(),
    total: quiz.questions.length,
    correct: quiz.correct,
    type: quiz.type,
    title: quiz.title,
    level: quiz.level,
    materialId: quiz.materialId,
    answers: quiz.answers
  };
}

export function recordQuizResult(state, quiz) {
  const result = quizResult(quiz);
  state.quizResults.unshift(result);
  markActivity(state, 0);
  saveState(state);
  return result;
}
