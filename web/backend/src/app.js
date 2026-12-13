import express from 'express'
import { allow, authenticate, authRouter, publicUser } from './auth.js'
import { crudRouter } from './crud.js'
import { query } from './db.js'
import { resetDemo } from './db/setup.js'
import { camelize, errorHandler, HttpError } from './http.js'

const HR = ['hr', 'admin']
const ADMIN = ['admin']
const SOURCES = ['catalog', 'url', 'text']

/** Foreign keys go out as strings, like every id. */
const fk = (...keys) => (o) => {
  for (const k of keys) if (o[k] !== null && o[k] !== undefined) o[k] = String(o[k])
  return o
}

export const RESOURCES = {
  users: {
    table: 'users',
    statuses: ['pending', 'approved', 'banned', 'deleted'],
    defaultStatus: 'pending',
    filters: ['role'],
    access: { list: ADMIN, create: ADMIN, update: ADMIN, status: ADMIN, remove: ADMIN },
    toApi: (o) => publicUser({ ...o, id: Number(o.id) }),
    fields: {
      name: { type: 'text', required: true, max: 200 },
      email: { type: 'text', required: true, max: 200, email: true },
      role: { type: 'text', enum: ['candidate', 'hr', 'admin'] },
    },
  },
  vacancies: {
    table: 'vacancies',
    statuses: ['pending', 'approved', 'rejected', 'archived', 'deleted'],
    defaultStatus: 'pending',
    filters: ['level', 'category'],
    access: { list: 'public', create: ADMIN, update: ADMIN, status: ADMIN, remove: ADMIN },
    toApi: fk('createdBy'),
    beforeCreate: (values, req) => ({ ...values, createdBy: req.user?.id ?? null }),
    fields: {
      title: { type: 'text', required: true, max: 200 },
      category: { type: 'text', max: 60 },
      level: { type: 'text', enum: ['Junior', 'Middle', 'Senior'] },
      team: { type: 'text', max: 200 },
      location: { type: 'text', max: 200 },
      format: { type: 'text', enum: ['Офис', 'Гибрид', 'Удалённо'] },
      summary: { type: 'text', max: 5000 },
      requiredSkills: { type: 'json' },
      niceSkills: { type: 'json' },
      minYears: { type: 'int', min: 0, max: 50 },
      requiresHigherEducation: { type: 'bool' },
      status: { type: 'text', enum: ['pending', 'approved', 'rejected', 'archived'] },
    },
  },
  applications: {
    table: 'applications',
    statuses: ['pending', 'reviewing', 'approved', 'rejected', 'deleted'],
    defaultStatus: 'pending',
    filters: ['userId', 'vacancyId'],
    access: { list: HR, create: 'auth', update: HR, status: HR, remove: HR },
    toApi: fk('userId', 'vacancyId'),
    async beforeCreate(values, req) {
      const { rows } = await query(`SELECT status FROM vacancies WHERE id = $1`, [values.vacancyId])
      if (!rows[0]) throw new HttpError(422, 'Вакансия не найдена')
      if (rows[0].status !== 'approved') throw new HttpError(409, 'Вакансия закрыта для откликов')
      return { ...values, userId: req.user.id }
    },
    async afterCreate(row, req) {
      // the analysis that led to this application counts as "submitted" in the statistics
      const checkId = Number(req.body.checkId)
      if (Number.isInteger(checkId) && checkId > 0) await query(`UPDATE checks SET submitted = true, updated_at = now() WHERE id = $1`, [checkId])
      if (req.body.joinPool === true) {
        const { rows } = await query(`SELECT title FROM vacancies WHERE id = $1`, [row.vacancy_id])
        await upsertPool({ name: row.name, email: row.email, resumeFileName: row.resume_file_name, resumeText: row.resume_text, lastTitle: rows[0]?.title ?? '', lastScore: row.score })
      }
    },
    fields: {
      vacancyId: { type: 'int', required: true, min: 1 },
      name: { type: 'text', required: true, max: 200 },
      email: { type: 'text', required: true, max: 200, email: true },
      resumeFileName: { type: 'text', max: 300, nullable: true },
      resumeText: { type: 'text', max: 100000 },
      coverLetter: { type: 'text', max: 20000 },
      analysis: { type: 'json', required: true },
      notes: { type: 'text', max: 10000 },
    },
  },
  checks: {
    table: 'checks',
    access: { list: ADMIN, create: 'public', update: ADMIN, remove: ADMIN },
    limitMax: 2000,
    toApi: fk('vacancyId'),
    fields: {
      source: { type: 'text', required: true, enum: SOURCES },
      vacancyId: { type: 'int', min: 1, nullable: true },
      title: { type: 'text', required: true, max: 300 },
      category: { type: 'text', max: 60 },
      score: { type: 'int', required: true, min: 0, max: 100 },
      submitted: { type: 'bool' },
      url: { type: 'text', max: 2000, nullable: true },
      draft: { type: 'json', nullable: true },
    },
  },
  pool: {
    table: 'pool',
    access: { list: HR, create: 'auth', update: HR, remove: HR },
    fields: {
      name: { type: 'text', required: true, max: 200 },
      email: { type: 'text', required: true, max: 200, email: true },
      resumeFileName: { type: 'text', max: 300, nullable: true },
      resumeText: { type: 'text', max: 100000 },
      lastTitle: { type: 'text', max: 300 },
      lastScore: { type: 'int', min: 0, max: 100 },
    },
  },
  screenings: {
    table: 'screenings',
    access: { list: HR, create: HR, update: HR, remove: HR },
    limitMax: 100,
    toApi: fk('createdBy'),
    beforeCreate: (values, req) => ({ ...values, createdBy: req.user?.id ?? null }),
    fields: {
      source: { type: 'text', required: true, enum: SOURCES },
      url: { type: 'text', max: 2000, nullable: true },
      vacancy: { type: 'json', required: true },
      results: { type: 'json', required: true },
    },
  },
}

/** A person joins the talent base once; joining again refreshes their resume. */
async function upsertPool(p) {
  const { rows } = await query(
    `INSERT INTO pool (name, email, resume_file_name, resume_text, last_title, last_score)
     VALUES ($1, $2, $3, $4, $5, $6)
     ON CONFLICT (lower(email)) DO UPDATE SET name = EXCLUDED.name, resume_file_name = EXCLUDED.resume_file_name,
       resume_text = EXCLUDED.resume_text, last_title = EXCLUDED.last_title, last_score = EXCLUDED.last_score, updated_at = now()
     RETURNING *, (xmax = 0) AS inserted`,
    [p.name, p.email, p.resumeFileName ?? null, p.resumeText ?? '', p.lastTitle ?? '', p.lastScore ?? 0],
  )
  return rows[0]
}

export function createApp() {
  const app = express()
  app.disable('x-powered-by')
  app.use(express.json({ limit: '2mb' }))

  // minimal CORS for the Vite frontend
  app.use((req, res, next) => {
    res.set('Access-Control-Allow-Origin', process.env.CORS_ORIGIN ?? 'http://localhost:5173')
    res.set('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS')
    res.set('Access-Control-Allow-Headers', 'Content-Type, Authorization')
    res.set('Access-Control-Expose-Headers', 'Location')
    if (req.method === 'OPTIONS') return res.status(204).end()
    next()
  })

  app.get('/api/health', async (_req, res) => {
    await query('SELECT 1')
    res.json({ status: 'ok' })
  })

  app.use(authenticate)
  app.use('/api/auth', authRouter)

  // joining the talent base is an upsert by email: 201 the first time, 200 after
  app.post('/api/pool', allow('auth'), async (req, res) => {
    const b = req.body ?? {}
    const errors = {}
    if (typeof b.name !== 'string' || !b.name.trim()) errors.name = 'обязательное поле'
    if (typeof b.email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(b.email)) errors.email = 'неверный email'
    if (b.resumeText !== undefined && typeof b.resumeText !== 'string') errors.resumeText = 'должно быть строкой'
    if (b.lastScore !== undefined && (!Number.isInteger(b.lastScore) || b.lastScore < 0 || b.lastScore > 100)) errors.lastScore = '0–100'
    if (Object.keys(errors).length) throw new HttpError(400, 'Ошибка валидации', errors)
    const row = await upsertPool({ ...b, name: b.name.trim(), email: b.email.trim() })
    const { inserted, ...rest } = row
    res.status(inserted ? 201 : 200).json({ ...camelize(rest), id: String(rest.id) })
  })

  for (const [name, spec] of Object.entries(RESOURCES)) app.use(`/api/${name}`, crudRouter(spec))

  // admin: how many records sit in each status, deleted and banned included
  app.get('/api/admin/stats', allow(ADMIN), async (_req, res) => {
    const result = {}
    for (const [name, spec] of Object.entries(RESOURCES)) {
      if (!spec.statuses) {
        const { rows } = await query(`SELECT count(*)::int AS n FROM ${spec.table}`)
        result[name] = { total: rows[0].n }
        continue
      }
      const { rows } = await query(`SELECT status, count(*)::int AS n FROM ${spec.table} GROUP BY status`)
      const byStatus = Object.fromEntries(spec.statuses.map((s) => [s, 0]))
      for (const r of rows) byStatus[r.status] = r.n
      result[name] = { total: rows.reduce((sum, r) => sum + r.n, 0), byStatus }
    }
    res.json(result)
  })

  // admin: wipe everything and load the demo dataset again
  app.post('/api/admin/reset', allow(ADMIN), async (_req, res) => {
    await resetDemo()
    res.json({ status: 'ok', message: 'Демо-данные восстановлены' })
  })

  app.use((req, _res, next) => next(new HttpError(404, `Маршрут ${req.method} ${req.path} не найден`)))
  app.use(errorHandler)
  return app
}
