import { Router } from 'express'
import { allow, isAdmin } from './auth.js'
import { query } from './db.js'
import { camelize, HttpError, snake } from './http.js'

/**
 * Generic REST resource over one table. Field names are camelCase in the API, snake_case in the DB.
 *   GET    /            list (?status=&<filter>=&limit=&offset=) — deleted rows only for the admin
 *   GET    /:id         one row
 *   POST   /            create                                     → 201 + Location
 *   PUT    /:id         full update (all required fields)
 *   PATCH  /:id         partial update
 *   PATCH  /:id/status  change status (tables with a status)
 *   DELETE /:id         soft delete (status = 'deleted'); ?hard=true or tables without a status remove the row → 204
 *
 * spec = {
 *   table, fields: { name: { type: 'text'|'int'|'bool'|'json', required, enum, max, min, email, nullable } },
 *   statuses (null = no status column), defaultStatus, filters,
 *   access: { list, read, create, update, status, remove, hard }   ('public' | 'auth' | Role[]),
 *   limitMax, toApi(row), beforeCreate(values, req), afterCreate(row, req)
 * }
 */
export function crudRouter(spec) {
  const { table, fields, statuses = null, filters = [], access } = spec
  const names = Object.keys(fields)
  const toApi = (row) => (spec.toApi ?? ((r) => r))({ ...camelize(row), id: String(row.id) })
  const router = Router()

  function check(name, value) {
    const f = fields[name]
    if (value === null) return f.required && !f.nullable ? 'не может быть null' : null
    switch (f.type) {
      case 'int':
        if (!Number.isInteger(value)) return 'должно быть целым числом'
        if (f.min !== undefined && value < f.min) return `не меньше ${f.min}`
        if (f.max !== undefined && value > f.max) return `не больше ${f.max}`
        return null
      case 'bool':
        return typeof value === 'boolean' ? null : 'должно быть true или false'
      case 'json':
        return typeof value === 'object' ? null : 'должно быть объектом или массивом'
      default:
        if (typeof value !== 'string') return 'должно быть строкой'
        if (f.required && !value.trim()) return 'не может быть пустым'
        if (f.max && value.length > f.max) return `не длиннее ${f.max} символов`
        if (f.enum && !f.enum.includes(value)) return `одно из: ${f.enum.join(', ')}`
        if (f.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return 'неверный email'
        return null
    }
  }

  /** Known fields of the body, validated; throws 400 with per-field errors. */
  function validate(body, { partial }) {
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new HttpError(400, 'Тело запроса должно быть JSON-объектом')
    const values = {}
    const errors = {}
    for (const name of names) {
      if (body[name] === undefined) {
        if (!partial && fields[name].required) errors[name] = 'обязательное поле'
        continue
      }
      const problem = check(name, body[name])
      if (problem) errors[name] = problem
      else values[name] = body[name]
    }
    if (Object.keys(errors).length) throw new HttpError(400, 'Ошибка валидации', errors)
    if (partial && !Object.keys(values).length) throw new HttpError(400, `Нет полей для обновления. Допустимые: ${names.join(', ')}`)
    return values
  }

  /** json fields are sent as text: pg would turn a JS array into a Postgres array */
  const param = (name, value) => (fields[name]?.type === 'json' && value !== null ? JSON.stringify(value) : value)

  function idOf(req) {
    const id = Number(req.params.id)
    if (!Number.isInteger(id) || id <= 0) throw new HttpError(400, 'id должен быть положительным целым числом')
    return id
  }

  async function findOr404(id) {
    const { rows } = await query(`SELECT * FROM ${table} WHERE id = $1`, [id])
    if (!rows[0]) throw new HttpError(404, `Запись ${table}#${id} не найдена`)
    return rows[0]
  }

  async function update(id, values) {
    const cols = Object.keys(values)
    const sets = cols.map((c, i) => `${snake(c)} = $${i + 2}`).join(', ')
    const { rows } = await query(`UPDATE ${table} SET ${sets}, updated_at = now() WHERE id = $1 RETURNING *`, [
      id,
      ...cols.map((c) => param(c, values[c])),
    ])
    if (!rows[0]) throw new HttpError(404, `Запись ${table}#${id} не найдена`)
    return rows[0]
  }

  router.get('/', allow(access.list), async (req, res) => {
    const where = []
    const params = []
    const { status } = req.query
    if (statuses) {
      if (status !== undefined) {
        if (!statuses.includes(status)) throw new HttpError(400, `status — одно из: ${statuses.join(', ')}`)
        if (status === 'deleted' && !isAdmin(req)) throw new HttpError(403, 'Удалённые записи видит только администратор')
        params.push(status)
        where.push(`status = $${params.length}`)
      } else if (!isAdmin(req)) {
        where.push(`status <> 'deleted'`)
      }
    }
    for (const f of filters) {
      if (req.query[f] === undefined) continue
      params.push(req.query[f])
      where.push(`${snake(f)} = $${params.length}`)
    }
    const max = spec.limitMax ?? 500
    const limit = Math.min(Math.max(Number.parseInt(req.query.limit ?? String(max), 10) || max, 1), max)
    const offset = Math.max(Number.parseInt(req.query.offset ?? '0', 10) || 0, 0)
    const clause = where.length ? `WHERE ${where.join(' AND ')}` : ''
    const [list, count] = await Promise.all([
      query(`SELECT * FROM ${table} ${clause} ORDER BY created_at DESC, id DESC LIMIT ${limit} OFFSET ${offset}`, params),
      query(`SELECT count(*)::int AS total FROM ${table} ${clause}`, params),
    ])
    res.json({ data: list.rows.map(toApi), total: count.rows[0].total, limit, offset })
  })

  router.get('/:id', allow(access.read ?? access.list), async (req, res) => {
    const row = await findOr404(idOf(req))
    if (row.status === 'deleted' && !isAdmin(req)) throw new HttpError(404, `Запись ${table}#${row.id} не найдена`)
    res.json(toApi(row))
  })

  router.post('/', allow(access.create), async (req, res) => {
    let values = validate(req.body, { partial: false })
    if (spec.beforeCreate) values = await spec.beforeCreate(values, req)
    if (statuses && values.status === undefined && spec.defaultStatus) values.status = spec.defaultStatus
    const cols = Object.keys(values)
    const { rows } = await query(
      `INSERT INTO ${table} (${cols.map(snake).join(', ')}) VALUES (${cols.map((_, i) => `$${i + 1}`).join(', ')}) RETURNING *`,
      cols.map((c) => param(c, values[c])),
    )
    if (spec.afterCreate) await spec.afterCreate(rows[0], req)
    res.status(201).location(`${req.baseUrl}/${rows[0].id}`).json(toApi(rows[0]))
  })

  router.put('/:id', allow(access.update), async (req, res) => {
    const id = idOf(req)
    res.json(toApi(await update(id, validate(req.body, { partial: false }))))
  })

  router.patch('/:id', allow(access.update), async (req, res) => {
    const id = idOf(req)
    res.json(toApi(await update(id, validate(req.body, { partial: true }))))
  })

  if (statuses) {
    router.patch('/:id/status', allow(access.status), async (req, res) => {
      const id = idOf(req)
      const status = req.body?.status
      if (!statuses.includes(status)) throw new HttpError(400, `status — одно из: ${statuses.join(', ')}`)
      res.json(toApi(await update(id, { status })))
    })
  }

  router.delete('/:id', allow(access.remove), async (req, res, next) => {
    const id = idOf(req)
    if (!statuses || req.query.hard === 'true') {
      if (statuses) {
        // hard delete of a moderated record: admin only
        const gate = await new Promise((resolve) => allow(access.hard ?? ['admin'])(req, res, resolve))
        if (gate) return next(gate)
      }
      const { rowCount } = await query(`DELETE FROM ${table} WHERE id = $1`, [id])
      if (!rowCount) throw new HttpError(404, `Запись ${table}#${id} не найдена`)
      return res.status(204).end()
    }
    const row = await findOr404(id)
    if (row.status === 'deleted') throw new HttpError(409, `Запись ${table}#${id} уже удалена`)
    res.json(toApi(await update(id, { status: 'deleted' })))
  })

  return router
}
