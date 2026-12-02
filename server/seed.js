/**
 * Начальное наполнение базы данных: роли, уровни сложности, темы и словарь.
 * Функция идемпотентна — при повторном запуске
 * ничего не дублируется.
 */
import { get, all, run, transaction, scalar } from './db.js';

import { courseWords } from './course-words.js';
import { languages, quizFormats } from '../js/courses.js';

const ROLES = [
  { name: 'user', description: 'Обычный пользователь: учит слова, проходит тесты, ведёт избранное' },
  { name: 'moderator', description: 'Модератор: наполняет словарь и темы, не видит данные пользователей' },
  { name: 'admin', description: 'Администратор: полный доступ к словарю, темам и пользователям' }
];

const LEVELS = [
  { name: 'Лёгкий', sort_order: 1 },
  { name: 'Средний', sort_order: 2 },
  { name: 'Сложный', sort_order: 3 }
];

const CATEGORIES = ['Путешествия', 'Работа', 'Повседневная жизнь', 'Образование'];

const WORDS = [
  ['serendipity', '/ˌser.ənˈdɪp.ə.ti/', 'счастливая случайность', 'Finding this little café was pure serendipity.', 'Повседневная жизнь', 'Средний'],
  ['fluent', '/ˈfluː.ənt/', 'беглый, свободный', 'She is fluent in English and Spanish.', 'Образование', 'Средний'],
  ['journey', '/ˈdʒɜː.ni/', 'путешествие', 'The journey takes about three hours.', 'Путешествия', 'Лёгкий'],
  ['deadline', '/ˈded.laɪn/', 'крайний срок', 'We need to finish before the deadline.', 'Работа', 'Средний'],
  ['thoughtful', '/ˈθɔːt.fəl/', 'внимательный, заботливый', 'That was a thoughtful gift.', 'Повседневная жизнь', 'Средний'],
  ['achieve', '/əˈtʃiːv/', 'достигать', 'Small steps help you achieve your goals.', 'Работа', 'Лёгкий'],
  ['destination', '/ˌdes.tɪˈneɪ.ʃən/', 'место назначения', 'Kyoto is our next destination.', 'Путешествия', 'Средний'],
  ['curious', '/ˈkjʊə.ri.əs/', 'любознательный', 'Curious minds learn something every day.', 'Образование', 'Лёгкий'],
  ['reliable', '/rɪˈlaɪ.ə.bəl/', 'надёжный', 'We need a reliable source of information.', 'Работа', 'Средний'],
  ['accommodation', '/əˌkɒm.əˈdeɪ.ʃən/', 'жильё, размещение', 'We booked our accommodation near the station.', 'Путешествия', 'Сложный'],
  ['schedule', '/ˈʃedʒ.uːl/', 'расписание, планировать', 'My schedule is flexible this week.', 'Работа', 'Лёгкий'],
  ['improve', '/ɪmˈpruːv/', 'улучшать', 'Reading every day will improve your vocabulary.', 'Образование', 'Лёгкий'],
  ['neighbourhood', '/ˈneɪ.bə.hʊd/', 'район, окрестности', 'There is a lovely park in our neighbourhood.', 'Повседневная жизнь', 'Средний'],
  ['reservation', '/ˌrez.əˈveɪ.ʃən/', 'бронирование', 'I have a reservation for two at seven.', 'Путешествия', 'Средний'],
  ['colleague', '/ˈkɒl.iːɡ/', 'коллега', 'I asked a colleague to review the report.', 'Работа', 'Лёгкий'],
  ['curiosity', '/ˌkjʊə.riˈɒs.ə.ti/', 'любопытство', 'Her curiosity led her to learn a new language.', 'Образование', 'Сложный']
];

export function ensureBaseData() {
  transaction(() => {
    for (const role of ROLES) {
      if (!get('SELECT id FROM roles WHERE name = ?', [role.name])) {
        run('INSERT INTO roles (name, description) VALUES (?, ?)', [role.name, role.description]);
      }
    }
    for (const level of LEVELS) {
      if (!get('SELECT id FROM levels WHERE name = ?', [level.name])) {
        run('INSERT INTO levels (name, sort_order) VALUES (?, ?)', [level.name, level.sort_order]);
      }
    }
    const now = new Date().toISOString();
    for (const title of CATEGORIES) {
      if (!get('SELECT id FROM categories WHERE title = ?', [title])) {
        run('INSERT INTO categories (title, created_at) VALUES (?, ?)', [title, now]);
      }
    }
    for (const [en, phonetic, ru, example, category, level] of WORDS) {
      if (get('SELECT id FROM words WHERE en = ? AND language = \'en\'', [en])) continue;
      const categoryId = scalar('SELECT id FROM categories WHERE title = ?', [category]);
      const levelId = scalar('SELECT id FROM levels WHERE name = ?', [level]);
      if (!categoryId || !levelId) continue;
      run(
        'INSERT INTO words (en, ru, phonetic, example, category_id, level_id, owner_id, is_custom, created_at) VALUES (?, ?, ?, ?, ?, ?, NULL, 0, ?)',
        [en, ru, phonetic, example, categoryId, levelId, now]
      );
    }
    seedCourses(now);
  });
}

function seedCourses(now) {
  if (get('SELECT version FROM schema_migrations WHERE version = 6')) return;

  const topics = [...new Set(courseWords.map(word => word.category))];
  for (const topic of topics) {
    run('INSERT OR IGNORE INTO categories (title, created_at) VALUES (?, ?)', [topic, now]);
    const categoryId = scalar('SELECT id FROM categories WHERE title = ?', [topic]);
    const vocabulary = courseWords.filter(word => word.category === topic);

    for (const language of Object.keys(languages)) {
      for (const word of vocabulary) {
        const term = word[language];
        if (get('SELECT id FROM words WHERE language = ? AND en = ? COLLATE NOCASE', [language, term])) continue;
        run(
          'INSERT INTO words (en, ru, category_id, level_id, created_at, language) VALUES (?, ?, ?, ?, ?, ?)',
          [term, word.ru, categoryId, scalar('SELECT id FROM levels WHERE sort_order = ?', [word.difficulty + 1]), now, language]
        );
      }

      const words = all(
        'SELECT id, en, ru FROM words WHERE language = ? AND category_id = ? AND is_custom = 0 ORDER BY id',
        [language, categoryId]
      );
      const ids = words.map(word => word.id);
      run('INSERT INTO study_materials (language, kind, title, category_id, word_ids) VALUES (?, ?, ?, ?, ?)',
        [language, 'cards', topic, categoryId, ids]);

      // Подборки разной длины, с материалом из всех трёх уровней.
      const lookup = new Map(words.map(word => [word.en, word.id]));
      const byLevel = [0, 1, 2].map(difficulty =>
        vocabulary.filter(word => word.difficulty === difficulty).map(word => lookup.get(word[language])).filter(Boolean)
      );
      const mixed = [];
      for (let offset = 0; offset < Math.max(...byLevel.map(group => group.length)); offset++) {
        for (const group of byLevel) {
          if (group[offset]) mixed.push(group[offset]);
        }
      }
      const quizIds = [...new Set([...mixed, ...ids])];
      Object.keys(quizFormats).forEach((kind, index) => {
        const count = [8, 12, 16][index];
        const start = index * 3 % quizIds.length;
        const selected = [...quizIds.slice(start), ...quizIds.slice(0, start)].slice(0, count);
        run('INSERT INTO study_materials (language, kind, title, category_id, word_ids) VALUES (?, ?, ?, ?, ?)',
          [language, kind, `${topic} — ${quizFormats[kind].toLowerCase()}`, categoryId, selected]);
      });
    }
  }
  run('INSERT INTO schema_migrations (version, name, applied_at) VALUES (6, ?, ?)', ['course-content', now]);
}

export function seed() {
  ensureBaseData();
}

export { ROLES, LEVELS };
