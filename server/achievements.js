import { all, run } from './db.js';

export function achievementsFor(userId, language, metrics) {
  const { learned, favorites, tests, days, streak, decks, perfect, typed, matched, dailyGoals,
    hardPerfect, courseDone, courseTotal } = metrics;

  const definitions = [
    ['first_word', 'Первооткрыватель', 'Изучи своё первое слово', '🔎', 1, learned],
    ['first_favorite', 'Избранник', 'Добавь первое слово в избранное', '💚', 1, favorites],
    ['ten_words', 'Словарный запас', 'Изучи 10 слов', '📚', 10, learned],
    ['first_test', 'Проверка знаний', 'Пройди первый тест', '✍️', 1, tests],
    ['five_tests', 'На волне знаний', 'Заверши 5 тестов', '🧠', 5, tests],
    ['three_days', 'В своём ритме', 'Занимайся 3 дня подряд', '🔥', 3, streak],
    ['first_deck', 'Первая колода', 'Заверши первый набор карточек', '🗂️', 1, decks],
    ['two_decks', 'Новые темы', 'Заверши 2 набора карточек', '🧩', 2, decks],
    ['twenty_words', 'Слово за словом', 'Изучи 20 слов', '📖', 20, learned],
    ['thirty_words', 'Есть что сказать', 'Изучи 30 слов', '💬', 30, learned],
    ['five_favorites', 'Своя подборка', 'Добавь 5 слов в избранное', '⭐', 5, favorites],
    ['ten_favorites', 'На заметку', 'Добавь 10 слов в избранное', '🔖', 10, favorites],
    ['first_perfect', 'Без ошибок', 'Пройди тест без ошибок', '🎯', 1, perfect],
    ['first_typing', 'По памяти', 'Пройди тест с вводом перевода', '⌨️', 1, typed],
    ['first_matching', 'Пара найдена', 'Пройди тест на сопоставление пар', '🔗', 1, matched],
    ['first_goal', 'План выполнен', 'Выполни цель дня', '✅', 1, dailyGoals],
    ['five_days', 'Пять встреч', 'Проведи 5 активных дней', '📅', 5, days],
    ['seven_days', 'Сила привычки', 'Занимайся 7 дней подряд', '🏆', 7, streak],
    ['ten_days', 'Постоянство', 'Проведи 10 активных дней', '🌱', 10, days],
    ['thirty_days', 'Месяц практики', 'Проведи 30 активных дней', '🌙', 30, days],
    ['five_decks', 'Пять тем за плечами', 'Заверши 5 наборов карточек', '🗺️', 5, decks],
    ['sixty_words', 'Большой словарь', 'Изучи 60 слов', '📕', 60, learned],
    ['hundred_words', 'Сотня слов', 'Изучи 100 слов', '💯', 100, learned],
    ['fifteen_tests', 'Проверено практикой', 'Заверши 15 тестов', '📝', 15, tests],
    ['ten_perfect', 'Точная работа', 'Пройди 10 тестов без ошибок', '🏅', 10, perfect],
    ['thirty_favorites', 'Коллекционер слов', 'Добавь 30 слов в избранное', '💎', 30, favorites],
    ['ten_goals', 'Держу курс', 'Выполни дневную цель 10 раз', '🧭', 10, dailyGoals],
    ['hard_perfect', 'Высшая сложность', 'Пройди сложный тест на 20 слов без ошибок', '👑', 1, hardPerfect],
    ['hundred_days', 'Сто дней практики', 'Проведи 100 активных дней', '🔥', 100, days],
    ['full_course', 'Весь курс', 'Изучи все слова курса и пройди все наборы карточек и готовые тесты', '🎓', courseTotal || 1, courseDone]
  ];

  const unlockedAt = new Map(all(
    'SELECT achievement_key, unlocked_at FROM user_achievements WHERE user_id = ?', [userId]
  ).map(row => [row.achievement_key, row.unlocked_at]));

  return definitions.map(([key, title, description, icon, target, value], index) => {
    const storedKey = language === 'en' ? key : `${language}:${key}`;
    if (value >= target && !unlockedAt.has(storedKey)) {
      const date = new Date().toISOString();
      run('INSERT OR IGNORE INTO user_achievements (user_id, achievement_key, unlocked_at) VALUES (?, ?, ?)',
        [userId, storedKey, date]);
      unlockedAt.set(storedKey, date);
    }
    return {
      key, title, description, icon, target, value,
      rarity: index < 17 ? 'common' : index < 27 ? 'rare' : 'legendary',
      unlocked: unlockedAt.has(storedKey),
      unlockedAt: unlockedAt.get(storedKey) || null,
      progress: Math.min(100, Math.round(value / target * 100))
    };
  });
}
