/** An error that carries the HTTP status to answer with. */
export class HttpError extends Error {
  constructor(status, message, details) {
    super(message)
    this.status = status
    this.details = details
  }
}

/** Maps PostgreSQL error codes to HTTP statuses. */
const PG_STATUS = {
  '23505': [409, 'Запись с такими данными уже существует'],
  '23503': [422, 'Связанная запись не найдена'],
  '23514': [400, 'Значение не проходит проверку'],
  '22P02': [400, 'Неверный формат значения'],
}

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, _req, res, _next) {
  if (err instanceof HttpError) return res.status(err.status).json({ error: err.message, ...(err.details ? { details: err.details } : {}) })
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Тело запроса — невалидный JSON' })
  if (err.type === 'entity.too.large') return res.status(413).json({ error: 'Слишком большое тело запроса' })
  const mapped = PG_STATUS[err.code]
  if (mapped) return res.status(mapped[0]).json({ error: mapped[1], detail: err.detail })
  console.error(err)
  res.status(500).json({ error: 'Внутренняя ошибка сервера' })
}

export const snake = (name) => name.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`)
const camel = (name) => name.replace(/_([a-z])/g, (_, c) => c.toUpperCase())

/** DB row (snake_case) → API object (camelCase). */
export function camelize(row) {
  const out = {}
  for (const [key, value] of Object.entries(row)) out[camel(key)] = value
  return out
}
