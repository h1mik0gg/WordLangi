export function selectWords(state, {query='', category='', favoritesOnly=false} = {}) {
  const text = query.trim().toLocaleLowerCase('ru');
  return state.words.filter(word => {
    const matchesText = !text || [word.en,word.ru,word.phon,word.ex].some(value => value.toLocaleLowerCase('ru').includes(text));
    return matchesText && (!category || word.cat === category) && (!favoritesOnly || state.favorites.includes(word.id));
  });
}

export function getWord(state, id) {
  // В удалённом режиме id числовые, в локальном — строки. Сравниваем как строки.
  const key = String(id);
  return state.words.find(word => String(word.id) === key);
}
