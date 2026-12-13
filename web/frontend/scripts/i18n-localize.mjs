// Wraps top-level constants that hold Russian labels: const X = localized(() => (...t('…')...))
import { readFileSync, writeFileSync } from 'node:fs'
import { parse } from 'rolldown/experimental'
const CYR = /[А-Яа-яЁё]/
const KEEP = new Set(['Офис', 'Гибрид', 'Удалённо'])
for (const file of process.argv.slice(2)) {
  let src = readFileSync(file, 'utf8')
  const { program } = await parse(file, src, { lang: 'tsx', sourceType: 'module' })
  const edits = []
  let used = false
  const decls = program.body.flatMap((s) => {
    const d = s.type === 'ExportNamedDeclaration' ? s.declaration : s
    return d && d.type === 'VariableDeclaration' ? d.declarations : []
  })
  for (const decl of decls) {
    const init = decl.init
    if (!init || ['ArrowFunctionExpression', 'FunctionExpression', 'CallExpression'].includes(init.type)) continue
    const inner = []
    const walk = (node, parent) => {
      if (!node || typeof node.type !== 'string') return
      if (node.type === 'CallExpression' && node.callee.type === 'Identifier' && ['t', 'tr'].includes(node.callee.name)) return
      if (node.type.startsWith('TS') && node.type !== 'TSAsExpression' && node.type !== 'TSSatisfiesExpression') return
      if (node.type === 'Literal' && typeof node.value === 'string' && CYR.test(node.value) && !KEEP.has(node.value)) {
        if (parent && parent.type === 'Property' && parent.key === node) return
        inner.push([node.start, node.end, `t(${JSON.stringify(node.value)})`])
        return
      }
      if (node.type === 'TemplateLiteral' && node.quasis.some((q) => CYR.test(q.value.cooked))) {
        let key = ''
        const vars = []
        node.quasis.forEach((q, i) => {
          key += q.value.cooked
          if (i < node.expressions.length) {
            key += `{${i}}`
            vars.push(`${i}: ${src.slice(node.expressions[i].start, node.expressions[i].end)}`)
          }
        })
        inner.push([node.start, node.end, `t(${JSON.stringify(key)}, { ${vars.join(', ')} })`])
        return
      }
      for (const [k, v] of Object.entries(node)) {
        if (k === 'parent') continue
        if (Array.isArray(v)) v.forEach((c) => walk(c, node))
        else if (v && typeof v === 'object') walk(v, node)
      }
    }
    walk(init, null)
    if (!inner.length) continue
    used = true
    edits.push([init.end, init.end, '))'], ...inner, [init.start, init.start, 'localized(() => ('])
    console.log(`${file}: ${src.slice(decl.id.start, decl.id.end)} (${inner.length})`)
  }
  if (!used) continue
  edits.sort((a, b) => b[0] - a[0] || b[1] - a[1])
  for (const [s, e, text] of edits) src = src.slice(0, s) + text + src.slice(e)
  // import localized (and t) from the i18n module that the file already imports t from
  const m = /import \{ ([^}]*) \} from '((?:\.\.?\/)+i18n)'/.exec(src)
  if (m) {
    const names = new Set(m[1].split(',').map((x) => x.trim()).filter(Boolean))
    names.add('localized'); names.add('t')
    src = src.replace(m[0], `import { ${[...names].join(', ')} } from '${m[2]}'`)
  } else console.log(`  !! ${file}: add import manually`)
  writeFileSync(file, src)
}
