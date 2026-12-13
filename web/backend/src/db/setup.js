/**
 * Brings the database to a working state on every server start:
 * applies schema.sql and fills empty tables with the demo dataset (demo-data.json,
 * exported from the frontend by `npm run export-demo`).
 */
import { readFile } from 'node:fs/promises'
import { hashPassword } from '../auth.js'
import { pool } from '../db.js'

const read = (name) => readFile(new URL(name, import.meta.url), 'utf8')

/** Seeded staff accounts and their demo passwords (also listed in README). */
export const DEMO_STAFF = {
  'hr.hovhannisyan@example.am': 'hr12345',
  'hr.gevorgyan@example.am': 'hr12345',
  'admin@example.am': 'admin123',
}

const APP_STATUS = { new: 'pending', review: 'reviewing', invited: 'approved', rejected: 'rejected' }

export async function applySchema(client = pool) {
  // the first backend prototype used other columns: keep its tables aside instead of dropping them
  const legacy = await client.query(
    `SELECT 1 FROM information_schema.columns WHERE table_name = 'users' AND column_name = 'password_hash'`,
  )
  const hasUsers = await client.query(`SELECT to_regclass('public.users') AS t`)
  if (hasUsers.rows[0].t && legacy.rowCount === 0) {
    // a separate schema takes the tables together with their indexes, keys and sequences
    const schema = `legacy_${Date.now().toString(36)}`
    await client.query(`CREATE SCHEMA ${schema}`)
    for (const t of ['applications', 'vacancies', 'users']) {
      await client.query(`ALTER TABLE IF EXISTS public.${t} SET SCHEMA ${schema}`)
    }
    console.log(`old prototype tables moved to schema ${schema}`)
  }
  await client.query(await read('./schema.sql'))
}

/** Inserts the demo dataset. Dates are shifted so the data looks recent. */
export async function seedDemo(client) {
  const data = JSON.parse(await read('./demo-data.json'))
  const shiftMs = Date.now() - new Date(data.generatedAt).getTime()
  const at = (iso) => new Date(new Date(iso).getTime() + shiftMs).toISOString()

  const userIds = new Map()
  for (const u of data.users) {
    const password = DEMO_STAFF[u.email]
    const { rows } = await client.query(
      `INSERT INTO users (name, email, role, status, password_hash, created_at) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
      [u.name, u.email, u.role, u.active ? 'approved' : 'banned', password ? await hashPassword(password) : null, at(u.createdAt)],
    )
    userIds.set(u.email.toLowerCase(), rows[0].id)
  }
  // one of each moderation state for the admin to see
  await client.query(
    `INSERT INTO users (name, email, role, status, password_hash) VALUES
       ('Hovsep Davtyan', 'hr.davtyan@example.am', 'hr', 'pending', $1),
       ('Deleted Account', 'deleted.user@example.am', 'candidate', 'deleted', NULL)`,
    [await hashPassword('hr12345')],
  )

  const adminId = userIds.get('admin@example.am') ?? null
  const vacancyIds = new Map()
  for (const v of data.vacancies) {
    const { rows } = await client.query(
      `INSERT INTO vacancies (title, category, level, team, location, format, summary, required_skills, nice_skills,
                              min_years, requires_higher_education, status, created_by, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14) RETURNING id`,
      [v.title, v.category, v.level, v.team, v.location, v.format, v.summary, JSON.stringify(v.requiredSkills),
        JSON.stringify(v.niceSkills), v.minYears, v.requiresHigherEducation, v.active ? 'approved' : 'archived', adminId, at(v.createdAt)],
    )
    vacancyIds.set(v.id, rows[0].id)
  }

  for (const a of data.applications) {
    await client.query(
      `INSERT INTO applications (user_id, vacancy_id, name, email, resume_file_name, resume_text, cover_letter, analysis,
                                 status, notes, demo, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, true, $11)`,
      [userIds.get(a.email.toLowerCase()) ?? null, vacancyIds.get(a.vacancyId), a.name, a.email, a.resumeFileName, a.resumeText,
        a.coverLetter, JSON.stringify(a.analysis), APP_STATUS[a.status] ?? 'pending', a.notes, at(a.submittedAt)],
    )
  }

  for (const c of data.checks) {
    await client.query(
      `INSERT INTO checks (source, vacancy_id, title, category, score, submitted, url, draft, demo, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, true, $9)`,
      [c.source, c.vacancyId ? vacancyIds.get(c.vacancyId) ?? null : null, c.title, c.category, c.score, c.submitted, c.url ?? null,
        c.draft ? JSON.stringify(c.draft) : null, at(c.at)],
    )
  }

  for (const p of data.pool) {
    await client.query(
      `INSERT INTO pool (name, email, resume_file_name, resume_text, last_title, last_score, demo, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, true, $7)`,
      [p.name, p.email, p.resumeFileName, p.resumeText, p.lastTitle, p.lastScore, at(p.addedAt)],
    )
  }
}

const TABLES = 'screenings, pool, checks, applications, vacancies, users'

/** Wipes every row and loads the demo dataset again, in one transaction. */
export async function resetDemo() {
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    await client.query(`TRUNCATE ${TABLES} RESTART IDENTITY CASCADE`)
    await seedDemo(client)
    await client.query('COMMIT')
  } catch (err) {
    await client.query('ROLLBACK')
    throw err
  } finally {
    client.release()
  }
}

/** Schema + demo data when the database is empty. */
export async function setupDatabase() {
  await applySchema()
  const { rows } = await pool.query('SELECT count(*)::int AS n FROM users')
  if (rows[0].n === 0) {
    await resetDemo()
    console.log('empty database: demo data loaded')
  }
}
