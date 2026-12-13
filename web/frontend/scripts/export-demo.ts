/**
 * Writes the demo dataset (the same one the UI was built on) to backend/src/db/demo-data.json.
 * Run: npm run export-demo   (from web/frontend)
 */
import { writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { buildDemoApplications, buildDemoChecks, buildDemoPool, buildDemoUsers } from '../src/data/seed'
import { DEMO_VACANCIES } from '../src/data/vacancies'

const now = new Date()
const applications = buildDemoApplications(DEMO_VACANCIES, now)
const data = {
  generatedAt: now.toISOString(),
  vacancies: DEMO_VACANCIES,
  applications,
  users: buildDemoUsers(applications),
  checks: buildDemoChecks(DEMO_VACANCIES, now),
  pool: buildDemoPool(applications),
}
const out = resolve(process.cwd(), '../backend/src/db/demo-data.json')
writeFileSync(out, JSON.stringify(data, null, 1))
console.log(`demo data: ${data.vacancies.length} vacancies, ${data.applications.length} applications, ${data.users.length} users, ${data.checks.length} checks, ${data.pool.length} pool → ${out}`)
