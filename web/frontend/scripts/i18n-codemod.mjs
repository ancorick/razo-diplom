/**
 * One-off codemod: wraps Russian text in JSX with t().
 *   node scripts/i18n-codemod.mjs src/pages/Home.tsx ...
 * Handles JSX text, string attributes and Cyrillic string/template literals inside JSX expressions.
 * Prints what it could not handle (module-level constants etc.) for a manual pass.
 * Parser: oxc via rolldown (TypeScript 7 has no JS compiler API).
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { parse } from 'rolldown/experimental'

const CYR = /[А-Яа-яЁё]/
const SKIP_ATTRS = new Set(['className', 'key', 'id', 'href', 'to', 'value', 'name', 'type', 'autoComplete', 'role', 'htmlFor', 'accept', 'inputMode', 'method', 'target', 'rel', 'lang', 'd', 'viewBox'])
const q = (s) => JSON.stringify(s)
const FUNCS = new Set(['FunctionDeclaration', 'FunctionExpression'])

function isNode(v) {
  return v && typeof v === 'object' && typeof v.type === 'string'
}

function insideJsx(parents) {
  for (let i = parents.length - 1; i >= 0; i--) {
    const p = parents[i]
    if (p.type === 'JSXExpressionContainer' || p.type === 'JSXAttribute') return true
    if (FUNCS.has(p.type) || p.type === 'Program') return false
  }
  return false
}

function skipLiteral(node, parent) {
  if (!parent) return true
  if (parent.type.startsWith('TS')) return true // types, enums
  if (parent.type === 'CallExpression' && parent.callee.type === 'Identifier' && ['t', 'tr', 'plural'].includes(parent.callee.name)) return true
  if (parent.type === 'BinaryExpression' && ['===', '!==', '==', '!='].includes(parent.operator)) return true
  if (parent.type === 'Property' && parent.key === node) return true
  if (parent.type === 'MemberExpression' && parent.property === node) return true
  if (parent.type === 'SwitchCase') return true
  if (parent.type === 'ImportDeclaration' || parent.type === 'ExportNamedDeclaration') return true
  if (parent.type === 'JSXAttribute') return true // handled separately
  return false
}

const lineOf = (src, pos) => src.slice(0, pos).split('\n').length

// --functions: also wrap literals that run inside any function (handlers, validation, dialogs)
const IN_FUNCTIONS = process.argv.includes('--functions')
const KEEP = new Set(['е', 'Е', 'Москва', 'Гибрид', 'Офис', 'Удалённо', 'Другое'])
function insideFunction(parents) {
  return parents.some((p) => FUNCS.has(p.type) || p.type === 'ArrowFunctionExpression')
}
const wanted = (parents) => insideJsx(parents) || (IN_FUNCTIONS && insideFunction(parents))

for (const file of process.argv.slice(2).filter((a) => !a.startsWith('--'))) {
  const src = readFileSync(file, 'utf8')
  const { program, errors } = await parse(file, src)
  if (errors?.length) {
    console.log(`${file}: parse errors, skipped`)
    continue
  }
  const edits = []
  const manual = []

  function walk(node, parents) {
    const parent = parents[parents.length - 1]
    if (node.type === 'JSXText' && CYR.test(node.value)) {
      const raw = src.slice(node.start, node.end)
      const lead = raw.match(/^\s*/)[0].length
      const trail = raw.match(/\s*$/)[0].length
      const core = raw.slice(lead, raw.length - trail)
      if (core.includes('&') || core.includes('{')) manual.push(`L${lineOf(src, node.start)} JSX text with entity: ${core.slice(0, 60)}`)
      else edits.push([node.start + lead, node.start + lead + core.length, `{t(${q(core.replace(/\s+/g, ' '))})}`])
      return
    }
    if (node.type === 'JSXAttribute' && node.value?.type === 'Literal' && typeof node.value.value === 'string' && CYR.test(node.value.value)) {
      const name = node.name.type === 'JSXIdentifier' ? node.name.name : src.slice(node.name.start, node.name.end)
      if (!SKIP_ATTRS.has(name)) edits.push([node.value.start, node.value.end, `{t(${q(node.value.value)})}`])
      return
    }
    if (node.type === 'Literal' && typeof node.value === 'string' && CYR.test(node.value)) {
      if (skipLiteral(node, parent) || KEEP.has(node.value)) return
      if (wanted(parents)) edits.push([node.start, node.end, `t(${q(node.value)})`])
      else manual.push(`L${lineOf(src, node.start)} literal: ${node.value.slice(0, 70)}`)
      return
    }
    if (node.type === 'TemplateLiteral' && node.quasis.some((x) => CYR.test(x.value.cooked ?? x.value.raw))) {
      if (parent?.type === 'TaggedTemplateExpression') return
      if (wanted(parents)) {
        let key = node.quasis[0].value.cooked
        const vars = []
        node.expressions.forEach((expr, i) => {
          key += `{${i}}` + node.quasis[i + 1].value.cooked
          vars.push(`${i}: ${src.slice(expr.start, expr.end)}`)
        })
        edits.push([node.start, node.end, vars.length ? `t(${q(key)}, { ${vars.join(', ')} })` : `t(${q(key)})`])
        return
      }
      manual.push(`L${lineOf(src, node.start)} template: ${src.slice(node.start, node.end).slice(0, 80)}`)
    }
    for (const [key, value] of Object.entries(node)) {
      if (key === 'parent') continue
      if (Array.isArray(value)) value.forEach((v) => isNode(v) && walk(v, [...parents, node]))
      else if (isNode(value)) walk(value, [...parents, node])
    }
  }
  walk(program, [])

  // nested edits (a template inside a wrapped literal) cannot happen: walk returns after each edit
  edits.sort((a, b) => b[0] - a[0])
  let out = src
  for (const [s, e, text] of edits) out = out.slice(0, s) + text + out.slice(e)
  if (edits.length && !/import \{[^}]*\bt\b[^}]*\} from '(?:\.\.?\/)+i18n'/.test(out)) {
    const depth = resolve(file).replace(/\\/g, '/').split('/src/')[1].split('/').length - 1
    const rel = depth === 0 ? './i18n' : `${'../'.repeat(depth)}i18n`
    const lastImport = [...out.matchAll(/^import [\s\S]*? from '[^']+'$/gm)].pop()
    const at = lastImport ? lastImport.index + lastImport[0].length : 0
    out = out.slice(0, at) + `\nimport { t } from '${rel}'` + out.slice(at)
  }
  writeFileSync(file, out)
  console.log(`${file}: ${edits.length} wrapped${manual.length ? `, ${manual.length} manual:` : ''}`)
  for (const m of manual) console.log(`   - ${m}`)
}
