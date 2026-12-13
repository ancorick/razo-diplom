// Lists every t('…') key in src (string literal first argument) → JSON array
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { parse } from 'rolldown/experimental'
const files = []
const walk = (d) => readdirSync(d).forEach((f) => { const p = join(d, f); statSync(p).isDirectory() ? walk(p) : /\.tsx?$/.test(f) && !/\.test\.|i18n[\\/]/.test(p) && files.push(p) })
walk('src')
const keys = new Set()
for (const f of files) {
  const src = readFileSync(f, 'utf8')
  if (!src.includes('t(')) continue
  const { program } = await parse(f, src, { lang: f.endsWith('x') ? 'tsx' : 'ts', sourceType: 'module' })
  const visit = (n) => {
    if (!n || typeof n.type !== 'string') return
    if (n.type === 'CallExpression' && n.callee.type === 'Identifier' && n.callee.name === 't' && n.arguments[0]?.type === 'Literal') keys.add(n.arguments[0].value)
    for (const v of Object.values(n)) Array.isArray(v) ? v.forEach(visit) : v && typeof v === 'object' && visit(v)
  }
  visit(program)
}
console.log(JSON.stringify([...keys].sort(), null, 1))
