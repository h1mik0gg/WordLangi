import {markActivity, saveState} from './storage.js';

export function getDueWords(state) {
  const now = Date.now();
  return state.review.filter(item => new Date(item.dueAt).getTime() <= now)
    .map(item => ({...item, word:state.words.find(word => word.id === item.wordId)}))
    .filter(item => item.word);
}

export function markLearned(state, wordId) {
  if (!state.learned.includes(wordId)) state.learned.push(wordId);
  const review = state.review.find(item => item.wordId === wordId);
  if (review) { review.stage = Math.max(review.stage,1); review.interval = Math.max(review.interval,1); review.dueAt = new Date(Date.now()+86400000).toISOString(); }
  markActivity(state, 1);
  saveState(state);
}

export function rateReview(state, wordId, rating) {
  let item = state.review.find(entry => entry.wordId === wordId);
  if (!item) { item={wordId,dueAt:new Date().toISOString(),interval:0,stage:0};state.review.push(item); }
  const days = rating === 'easy' ? Math.max(3,item.interval*2||3) : rating === 'hard' ? 1 : Math.max(2,item.interval||2);
  item.interval = days;
  item.stage += 1;
  item.dueAt = new Date(Date.now()+days*86400000).toISOString();
  if (!state.learned.includes(wordId)) state.learned.push(wordId);
  markActivity(state, 1);
  saveState(state);
}

export function createCardDeck(state, ids = null) {
  const selected = ids ? new Set(ids) : null;
  const cards = state.words.filter(word => !selected || selected.has(word.id));
  return cards.length ? cards : state.words;
}
