/**
 * Manual database setup (the server also does this on start).
 *   npm run db:init            — create the database if missing, apply schema, seed when empty
 *   npm run db:init -- --reset — wipe all rows and load the demo data again
 */
import pg from 'pg'

const url = new URL(process.env.DATABASE_URL ?? '')
const dbName = url.pathname.slice(1)
if (!/^[a-z_][a-z0-9_]*$/i.test(dbName)) throw new Error(`Bad database name in DATABASE_URL: "${dbName}"`)

// create the database through the default "postgres" one
const adminUrl = new URL(url)
adminUrl.pathname = '/postgres'
const admin = new pg.Client({ connectionString: adminUrl.toString() })
await admin.connect()
const exists = await admin.query('SELECT 1 FROM pg_database WHERE datname = $1', [dbName])
if (exists.rowCount === 0) {
  await admin.query(`CREATE DATABASE "${dbName}"`)
  console.log(`created database ${dbName}`)
}
await admin.end()

const { pool } = await import('../db.js')
const { applySchema, resetDemo, setupDatabase } = await import('./setup.js')
if (process.argv.includes('--reset')) {
  await applySchema()
  await resetDemo()
  console.log('all rows removed, demo data loaded')
} else {
  await setupDatabase()
  console.log('database ready')
}
await pool.end()
