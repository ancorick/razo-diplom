import { createApp } from './app.js'
import { pool } from './db.js'
import { setupDatabase } from './db/setup.js'

const port = Number(process.env.PORT ?? 4000)

try {
  await setupDatabase()
} catch (err) {
  console.error(`Database is not reachable (${err.code ?? err.message}). Is it running? Try: npm run db:up`)
  process.exit(1)
}

const server = createApp().listen(port, () => console.log(`CV Match API: http://localhost:${port}/api/health`))

function shutdown() {
  server.close(() => pool.end().then(() => process.exit(0)))
}
process.on('SIGINT', shutdown)
process.on('SIGTERM', shutdown)
