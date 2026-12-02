export const languages = {
  en: 'английский',
  de: 'немецкий',
  be: 'беларуский'
};

export const levels = ['Лёгкий', 'Средний', 'Сложный'];

export const quizFormats = {
  choice: 'Выбрать перевод',
  typing: 'Ввести перевод',
  matching: 'Сопоставить пары'
};

export function isLanguage(value) {
  return Object.hasOwn(languages, value);
}
