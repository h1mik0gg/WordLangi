/**
 * Общие помощники HTTP: формат ошибок ответов и серверная валидация ввода.
 *
 * Значения полей сохраняются «как есть» (после trimming и срезки длины), а
 * экранированием при выводе занимается фронтенд. Такой порядок нужен, чтобы в
 * базе не накапливалось экранированного мусора, а XSS оставался невозможным:
 * ни один ответ API не содержит HTML, а клиент вставляет текст только через
 * esc()/textContent.
 */

export function createErrorResponse(message, code = 'ERROR', extra = {}) {
  return { error: message, code, ...extra };
}

/** Ошибка-исключение с HTTP-статусом для проброса вверх по middleware. */
export class HttpError extends Error {
  constructor(status, message, code = 'ERROR', extra = {}) {
    super(message);
    this.status = status;
    this.code = code;
    this.extra = extra;
  }
}

const CONTROL_CHARS = /[\u0000-\u001F\u007F]/g;

/**
 * Приводит значение к безопасной строке: тип, trimming, удаление управляющих
 * символов и ограничение длины.
 */
export function cleanText(value, { field = 'Значение', max = 200, required = false, min = 0 } = {}) {
  if (value === undefined || value === null || value === '') {
    if (required) throw new HttpError(400, `Поле «${field}» обязательно.`, 'MISSING_FIELD');
    return '';
  }
  if (typeof value !== 'string') throw new HttpError(400, `Поле «${field}» должно быть текстом.`, 'INVALID_INPUT');
  const cleaned = value.replace(CONTROL_CHARS, '').trim();
  if (cleaned.length < min) {
    throw new HttpError(400, `Поле «${field}» слишком короткое (минимум ${min} символов).`, 'INVALID_INPUT');
  }
  if (cleaned.length > max) {
    throw new HttpError(400, `Поле «${field}» длиннее ${max} символов.`, 'INVALID_INPUT');
  }
  return cleaned;
}

export function cleanInt(value, { field = 'Значение', min = 0, max = Number.MAX_SAFE_INTEGER, fallback = null } = {}) {
  if (value === undefined || value === null || value === '') {
    if (fallback !== null) return fallback;
    throw new HttpError(400, `Поле «${field}» обязательно.`, 'MISSING_FIELD');
  }
  const number = Number(value);
  if (!Number.isInteger(number) || number < min || number > max) {
    throw new HttpError(400, `Поле «${field}» должно быть целым числом от ${min} до ${max}.`, 'INVALID_INPUT');
  }
  return number;
}

export function cleanBoolean(value) {
  return value === true || value === 1 || value === '1' || value === 'true';
}

/** Положительный целочисленный параметр пути (id). */
export function cleanId(value, field = 'Идентификатор') {
  const number = Number(value);
  if (!Number.isInteger(number) || number <= 0) {
    throw new HttpError(400, `Некорректный ${field.toLowerCase()}.`, 'INVALID_ID');
  }
  return number;
}

/** Дата в формате YYYY-MM-DD. */
export function isDateKey(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
}

export const todayKey = () => new Date().toISOString().slice(0, 10);
