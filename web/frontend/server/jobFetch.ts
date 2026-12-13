/**
 * `GET /api/vacancy?url=…` — fetches a vacancy page on behalf of the browser (which cannot, because of CORS)
 * and returns it as a `FetchedVacancy` (see src/types.ts).
 *
 * The file has three layers, top to bottom:
 *   1. pure helpers (address checks, URL validation, HTML → text, JobPosting / hh.ru mapping);
 *   2. `fetchVacancy` — the whole pipeline, with injectable `fetch` / `lookup`;
 *   3. `vacancyMiddleware` / `jobFetchPlugin` — the HTTP and Vite wiring.
 * Layers 1–2 know nothing about Vite, so they can move to a real backend as they are.
 *
 * This endpoint fetches arbitrary user-supplied URLs, i.e. it is an SSRF surface. Every request, including
 * every redirect hop, goes through `validateTargetUrl` and a DNS check before it is sent.
 */
import { lookup as dnsLookup } from 'node:dns/promises'
import { isIP } from 'node:net'
import type { Connect, Plugin } from 'vite'
import type { FetchedVacancy } from '../src/types.ts'

/* ================================================================== */
/* errors                                                              */
/* ================================================================== */

export type VacancyErrorCode = 'bad_url' | 'blocked' | 'not_found' | 'unsupported' | 'too_large' | 'timeout' | 'upstream'

const ERROR_STATUS: Record<VacancyErrorCode, number> = {
  bad_url: 400,
  blocked: 403,
  not_found: 404,
  too_large: 413,
  unsupported: 422,
  upstream: 502,
  timeout: 504,
}

/** Messages are shown to the end user as they are. */
const ERROR_MESSAGE: Record<VacancyErrorCode, string> = {
  bad_url: 'Укажите ссылку на вакансию, начинающуюся с http:// или https://',
  blocked: 'Ссылки на внутренние адреса не поддерживаются',
  not_found: 'Вакансия по этой ссылке не найдена — возможно, она закрыта',
  unsupported: 'Не удалось прочитать вакансию с этой страницы. Скопируйте текст вакансии и вставьте его вручную',
  too_large: 'Страница слишком большая. Скопируйте текст вакансии и вставьте его вручную',
  timeout: 'Сайт не ответил вовремя. Попробуйте ещё раз или вставьте текст вакансии',
  upstream: 'Не удалось загрузить страницу вакансии. Проверьте ссылку или вставьте текст вакансии вручную',
}

export class VacancyFetchError extends Error {
  readonly code: VacancyErrorCode
  readonly status: number
  /** Short technical reason for the server log. Never sent to the client, never contains upstream content. */
  readonly detail: string

  constructor(code: VacancyErrorCode, detail = '') {
    super(ERROR_MESSAGE[code])
    this.name = 'VacancyFetchError'
    this.code = code
    this.status = ERROR_STATUS[code]
    this.detail = detail
  }
}

function hasCode(err: unknown, code: VacancyErrorCode): boolean {
  return err instanceof VacancyFetchError && err.code === code
}

/* ================================================================== */
/* limits                                                              */
/* ================================================================== */

const MAX_URL_LENGTH = 2048
const MAX_BODY_BYTES = 2 * 1024 * 1024
/** Cap for anything handed to the HTML scanner, in UTF-16 code units. */
const MAX_HTML_LENGTH = 2 * 1024 * 1024
const MAX_TEXT_LENGTH = 30_000
/** A page that yields less text than this is treated as "nothing could be extracted". */
const MIN_TEXT_LENGTH = 200
const MAX_REDIRECTS = 4
const DEFAULT_TIMEOUT_MS = 8000
const ALLOWED_TYPES = new Set(['text/html', 'application/xhtml+xml', 'application/json', 'application/ld+json'])

const BROWSER_HEADERS: Record<string, string> = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  // What a browser sends for a navigation. Do not list application/json here: hh.ru answers 406 to that.
  // The type of the answer is still checked against ALLOWED_TYPES.
  Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  'Accept-Language': 'ru,en;q=0.8',
}

/** Generic on purpose: no personal data, e-mail or project path may ever go into outgoing requests. */
const HH_API_HEADERS: Record<string, string> = {
  'User-Agent': 'CVMatch/0.1 (educational project)',
  Accept: 'application/json',
}

/* ================================================================== */
/* address classification                                              */
/* ================================================================== */

function ipv4Bytes(ip: string): number[] | null {
  const parts = ip.split('.')
  if (parts.length !== 4) return null
  const bytes: number[] = []
  for (const part of parts) {
    if (part.length === 0 || part.length > 3) return null
    for (let i = 0; i < part.length; i++) {
      const c = part.charCodeAt(i)
      if (c < 48 || c > 57) return null
    }
    const n = Number(part)
    if (n > 255) return null
    bytes.push(n)
  }
  return bytes
}

function isPublicV4(a: number, b: number, c: number): boolean {
  if (a === 0) return false // 0.0.0.0/8 "this network"
  if (a === 10) return false // 10/8 private
  if (a === 100 && b >= 64 && b <= 127) return false // 100.64/10 carrier-grade NAT
  if (a === 127) return false // 127/8 loopback
  if (a === 169 && b === 254) return false // 169.254/16 link-local, cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return false // 172.16/12 private
  if (a === 192 && b === 0 && c === 0) return false // 192.0.0/24 IETF protocol assignments
  if (a === 192 && b === 0 && c === 2) return false // 192.0.2/24 documentation
  if (a === 192 && b === 168) return false // 192.168/16 private
  if (a === 198 && (b === 18 || b === 19)) return false // 198.18/15 benchmarking
  if (a === 198 && b === 51 && c === 100) return false // 198.51.100/24 documentation
  if (a === 203 && b === 0 && c === 113) return false // 203.0.113/24 documentation
  if (a >= 224) return false // 224/4 multicast, 240/4 reserved, broadcast
  return true
}

/** Expands an IPv6 literal (already accepted by `net.isIP`) into its eight 16-bit groups. */
function ipv6Groups(ip: string): number[] | null {
  let text = ip
  const zone = text.indexOf('%')
  if (zone !== -1) text = text.slice(0, zone)

  const lastColon = text.lastIndexOf(':')
  const tail = text.slice(lastColon + 1)
  if (tail.includes('.')) {
    const v4 = ipv4Bytes(tail)
    if (!v4) return null
    text = `${text.slice(0, lastColon + 1)}${((v4[0] << 8) | v4[1]).toString(16)}:${((v4[2] << 8) | v4[3]).toString(16)}`
  }

  const halves = text.split('::')
  if (halves.length > 2) return null
  const head = halves[0] ? halves[0].split(':') : []
  const rest = halves.length === 2 && halves[1] ? halves[1].split(':') : []
  const gap = halves.length === 2 ? 8 - head.length - rest.length : 0
  if (gap < 0) return null
  const groups = [...head, ...new Array<string>(gap).fill('0'), ...rest].map((group) => parseInt(group, 16))
  if (groups.length !== 8 || groups.some((g) => !(g >= 0 && g <= 0xffff))) return null
  return groups
}

function isPublicV6(g: number[]): boolean {
  const v4 = (hi: number, lo: number) => isPublicV4(hi >> 8, hi & 0xff, lo >> 8)
  const zeroUpTo = (end: number) => g.slice(0, end).every((group) => group === 0)

  if (zeroUpTo(5) && g[5] === 0xffff) return v4(g[6], g[7]) // ::ffff:a.b.c.d IPv4-mapped
  if (zeroUpTo(6)) return false // ::, ::1 and the deprecated ::a.b.c.d
  if (g[0] === 0x64 && g[1] === 0xff9b && g.slice(2, 6).every((group) => group === 0)) return v4(g[6], g[7]) // NAT64
  if (g[0] === 0x2002) return v4(g[1], g[2]) // 6to4 embeds an IPv4 address
  if (g[0] === 0x2001 && g[1] === 0) return false // Teredo
  if (g[0] === 0x2001 && g[1] === 0xdb8) return false // documentation
  // Everything else outside global unicast 2000::/3 is not public:
  // fc00::/7 unique-local, fe80::/10 link-local, fec0::/10 site-local, ff00::/8 multicast, 100::/64 discard …
  return (g[0] & 0xe000) === 0x2000
}

/**
 * True only for an IP literal that is routable on the public internet.
 * Anything that is not an IP address at all is "not public", so callers fail closed.
 */
export function isPublicAddress(ip: string): boolean {
  let text = typeof ip === 'string' ? ip.trim() : ''
  if (text.startsWith('[') && text.endsWith(']')) text = text.slice(1, -1)
  const family = isIP(text)
  if (family === 4) {
    const bytes = ipv4Bytes(text)
    return bytes !== null && isPublicV4(bytes[0], bytes[1], bytes[2])
  }
  if (family === 6) {
    const groups = ipv6Groups(text)
    return groups !== null && isPublicV6(groups)
  }
  return false
}

/* ================================================================== */
/* URL validation                                                      */
/* ================================================================== */

const INTERNAL_SUFFIXES = ['.localhost', '.local', '.internal', '.localdomain', '.lan', '.intranet', '.home.arpa']

/** Hostname as DNS sees it: lower-case, no IPv6 brackets, no trailing dot. */
function bareHost(url: URL): string {
  let host = url.hostname.toLowerCase()
  if (host.startsWith('[') && host.endsWith(']')) host = host.slice(1, -1)
  if (host.endsWith('.')) host = host.slice(0, -1)
  return host
}

/**
 * Syntactic gate for a URL we are about to request. Throws `bad_url` or `blocked`.
 * `new URL` already normalises decimal / hex / octal / short IPv4 hosts (`2130706433`, `0x7f.0.0.1`, `127.1`)
 * to dotted form, so checking the parsed hostname is enough to catch those tricks.
 */
export function validateTargetUrl(raw: string): URL {
  const text = typeof raw === 'string' ? raw.trim() : ''
  if (!text || text.length > MAX_URL_LENGTH) throw new VacancyFetchError('bad_url', text ? 'too long' : 'empty')

  let url: URL
  try {
    url = new URL(text)
  } catch {
    throw new VacancyFetchError('bad_url', 'unparseable')
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new VacancyFetchError('bad_url', 'scheme')
  if (url.username || url.password) throw new VacancyFetchError('bad_url', 'credentials')

  const host = bareHost(url)
  if (!host) throw new VacancyFetchError('bad_url', 'no host')
  if (host === 'localhost' || INTERNAL_SUFFIXES.some((suffix) => host.endsWith(suffix))) {
    throw new VacancyFetchError('blocked', 'internal name')
  }
  if (isIP(host) && !isPublicAddress(host)) throw new VacancyFetchError('blocked', 'non-public address')
  return url
}

function siteOf(url: string): string {
  try {
    const host = bareHost(new URL(url))
    return host.startsWith('www.') ? host.slice(4) : host
  } catch {
    return ''
  }
}

/* ================================================================== */
/* HTML → text                                                         */
/* ================================================================== */

/** Line-break marker used while scanning; real "\n" in the source is plain whitespace. */
const BREAK = '\u0001'

/** Elements whose content is not markup: skipped up to the literal closing tag. */
const RAW_ELEMENTS = ['script', 'style', 'noscript', 'title', 'textarea', 'iframe']
const RAW_CLOSERS = new Map(RAW_ELEMENTS.map((name) => [name, new RegExp(`</${name}(?![a-z0-9-])`, 'gi')]))

/** Page chrome and controls: dropped together with everything inside them. */
const SKIPPED_ELEMENTS = new Set(['svg', 'nav', 'header', 'footer', 'form', 'template', 'button', 'select', 'canvas', 'object'])

const BLOCK_ELEMENTS = new Set([
  ...['address', 'article', 'aside', 'blockquote', 'body', 'br', 'caption', 'dd', 'details', 'div', 'dl', 'dt'],
  ...['fieldset', 'figcaption', 'figure', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'hr', 'html', 'li', 'main', 'ol'],
  ...['option', 'p', 'pre', 'section', 'summary', 'table', 'tbody', 'tfoot', 'thead', 'tr', 'ul'],
])

const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  ensp: ' ',
  emsp: ' ',
  thinsp: ' ',
  shy: '',
  zwnj: '',
  zwj: '',
  laquo: '«',
  raquo: '»',
  lsquo: '‘',
  rsquo: '’',
  sbquo: '‚',
  ldquo: '“',
  rdquo: '”',
  bdquo: '„',
  mdash: '—',
  ndash: '–',
  minus: '−',
  hellip: '…',
  bull: '•',
  middot: '·',
  copy: '©',
  reg: '®',
  trade: '™',
  deg: '°',
  plusmn: '±',
  times: '×',
  frac12: '½',
  sect: '§',
  para: '¶',
  numero: '№',
  euro: '€',
  pound: '£',
  rarr: '→',
  larr: '←',
  check: '✓',
}

/** Bounded quantifiers and no nesting: one short attempt per "&", so the scan is linear. */
const ENTITY_RE = /&(#x[0-9a-f]{1,6}|#[0-9]{1,7}|[a-z][a-z0-9]{1,31});/gi
const INVISIBLE_RE = /[\u00ad\u200b-\u200d\u2060\ufeff]/g
const WHITESPACE_RE = /\s+/g

function decodeEntities(text: string): string {
  if (!text.includes('&')) return text
  return text.replace(ENTITY_RE, (match: string, body: string) => {
    if (body.charCodeAt(0) === 35 /* # */) {
      const hex = body.charCodeAt(1) === 120 || body.charCodeAt(1) === 88 /* x X */
      const code = parseInt(body.slice(hex ? 2 : 1), hex ? 16 : 10)
      if (!(code >= 32 && code <= 0x10ffff) || code === 127 || (code >= 0xd800 && code <= 0xdfff)) return ' '
      return String.fromCodePoint(code)
    }
    return NAMED_ENTITIES[body] ?? NAMED_ENTITIES[body.toLowerCase()] ?? match
  })
}

function isAsciiLetter(code: number): boolean {
  return (code >= 97 && code <= 122) || (code >= 65 && code <= 90)
}

function isTagNameChar(code: number): boolean {
  return isAsciiLetter(code) || (code >= 48 && code <= 57) || code === 45 /* - */ || code === 58 /* : */
}

/**
 * Index of the ">" that ends a tag, scanning from `from`, or -1. A quote only opens an attribute value
 * right after "=", as in the HTML tokenizer, so `<p title="a > b">` works and `<p don't>` is not swallowed.
 * Single forward pass.
 */
function tagEnd(html: string, from: number): number {
  let quote = 0
  let previous = 0
  for (let i = from; i < html.length; i++) {
    const c = html.charCodeAt(i)
    if (quote) {
      if (c === quote) quote = 0
      continue
    }
    if (c === 62 /* > */) return i
    if ((c === 34 || c === 39) && previous === 61 /* = */) quote = c
    if (c > 32) previous = c
  }
  return -1
}

/** Position just after the closing tag of a raw-text element, or the end of input when it never closes. */
function afterRawElement(html: string, name: string, from: number): number {
  const closer = RAW_CLOSERS.get(name)
  if (!closer) return from
  closer.lastIndex = from
  const match = closer.exec(html)
  if (!match) return html.length
  const end = html.indexOf('>', match.index)
  return end === -1 ? html.length : end + 1
}

interface ScannedDocument {
  all: string[]
  main: string[]
  article: string[]
}

/**
 * One forward pass over the markup. Every branch either advances past what it consumed or stops at the end
 * of input, and nothing is rescanned after a failed lookahead, so the cost is linear in the input size —
 * including for hostile input such as megabytes of "<", unterminated tags or unterminated comments.
 */
function scanHtml(input: string): ScannedDocument {
  const html = input.length > MAX_HTML_LENGTH ? input.slice(0, MAX_HTML_LENGTH) : input
  const length = html.length
  const doc: ScannedDocument = { all: [], main: [], article: [] }
  let mainDepth = 0
  let articleDepth = 0
  let skippedName = ''
  let skippedDepth = 0

  const emit = (piece: string) => {
    if (skippedDepth > 0) return
    doc.all.push(piece)
    if (mainDepth > 0) doc.main.push(piece)
    if (articleDepth > 0) doc.article.push(piece)
  }

  let i = 0
  while (i < length) {
    const lt = html.indexOf('<', i)
    if (lt === -1) {
      emit(html.slice(i))
      break
    }
    if (lt > i) emit(html.slice(i, lt))

    const next = html.charCodeAt(lt + 1)
    if (next === 33 /* ! */ || next === 63 /* ? */) {
      // comment, doctype, CDATA or processing instruction
      const isComment = html.startsWith('<!--', lt)
      const end = isComment ? html.indexOf('-->', lt + 4) : html.indexOf('>', lt + 2)
      if (end === -1) break
      i = end + (isComment ? 3 : 1)
      continue
    }

    const closing = next === 47 /* / */
    const nameStart = lt + (closing ? 2 : 1)
    let nameEnd = nameStart
    if (isAsciiLetter(html.charCodeAt(nameStart))) {
      nameEnd = nameStart + 1
      while (nameEnd < length && nameEnd - nameStart < 32 && isTagNameChar(html.charCodeAt(nameEnd))) nameEnd++
    }
    if (nameEnd === nameStart) {
      // not a tag: a literal "<" in the text, e.g. "опыт < 3 лет"
      emit('<')
      i = lt + 1
      continue
    }

    const end = tagEnd(html, nameEnd)
    if (end === -1) break // unterminated tag: nothing after it is text
    i = end + 1
    const name = html.slice(nameStart, nameEnd).toLowerCase()

    if (!closing && RAW_CLOSERS.has(name)) {
      i = afterRawElement(html, name, i)
      continue
    }

    if (skippedDepth > 0) {
      if (name === skippedName) {
        if (closing) skippedDepth -= 1
        else if (html.charCodeAt(end - 1) !== 47) skippedDepth += 1
      }
      continue
    }

    if (closing) {
      if (BLOCK_ELEMENTS.has(name)) emit(BREAK)
      if (name === 'main' && mainDepth > 0) mainDepth -= 1
      if (name === 'article' && articleDepth > 0) articleDepth -= 1
      continue
    }

    if (SKIPPED_ELEMENTS.has(name)) {
      if (html.charCodeAt(end - 1) !== 47 /* self-closing */) {
        skippedName = name
        skippedDepth = 1
      }
      continue
    }

    if (name === 'main') mainDepth += 1
    if (name === 'article') articleDepth += 1
    if (BLOCK_ELEMENTS.has(name)) emit(BREAK)
    else if (name === 'td' || name === 'th') emit(' ')
  }
  return doc
}

function piecesToText(pieces: string[]): string {
  const text = decodeEntities(pieces.join('')).replace(INVISIBLE_RE, '').replace(WHITESPACE_RE, ' ')
  const lines: string[] = []
  for (const line of text.split(BREAK)) {
    const trimmed = line.trim()
    if (trimmed) lines.push(trimmed)
  }
  return lines.join('\n')
}

/**
 * Plain text of an HTML fragment or page: paragraphs and list items on their own lines, entities decoded,
 * whitespace collapsed; scripts, styles, comments, navigation, header, footer and forms dropped.
 * Reads at most 2 MB of input.
 */
export function htmlToText(html: string): string {
  return piecesToText(scanHtml(typeof html === 'string' ? html : '').all)
}

/** Text of `<main>`, else of `<article>`, else of the whole page — whichever first has enough text. */
function mainContentText(html: string): string {
  const doc = scanHtml(html)
  for (const region of [doc.main, doc.article]) {
    if (region.length === 0) continue
    const text = piecesToText(region)
    if (text.length >= MIN_TEXT_LENGTH) return text
  }
  return piecesToText(doc.all)
}

/** One line of plain text from a value that may carry markup or entities. */
function inlineText(value: unknown, max: number): string {
  if (typeof value === 'number' && Number.isFinite(value)) return String(value)
  if (typeof value !== 'string') return ''
  const text = /[<&]/.test(value) ? htmlToText(value).replace(/\n/g, ' ') : value.replace(WHITESPACE_RE, ' ').trim()
  return text.length > max ? text.slice(0, max).trimEnd() : text
}

const MARKUP_HINT_RE = /<\/?(?:p|br|li|ul|ol|div|span|strong|b|em|i|h[1-6])\b/i

/**
 * Text of a vacancy description that may be HTML, entity-encoded HTML (common in JSON-LD) or plain text
 * whose line breaks matter.
 */
function descriptionText(value: unknown): string {
  if (typeof value !== 'string') return ''
  const source = value.length > MAX_HTML_LENGTH ? value.slice(0, MAX_HTML_LENGTH) : value
  let text = htmlToText(MARKUP_HINT_RE.test(source) ? source : source.replace(/\r?\n/g, '<br>'))
  if (MARKUP_HINT_RE.test(text)) text = htmlToText(text)
  return text
}

function capText(text: string): string {
  if (text.length <= MAX_TEXT_LENGTH) return text
  const cut = text.slice(0, MAX_TEXT_LENGTH)
  const lineEnd = cut.lastIndexOf('\n')
  return (lineEnd > MAX_TEXT_LENGTH - 1000 ? cut.slice(0, lineEnd) : cut).trimEnd()
}

/* ---------- head: <title>, <meta> ---------- */

/** Start tags of one element, in document order. Each tag is scanned once, so the walk is linear. */
function* startTags(html: string, name: string): Generator<{ tag: string; end: number }> {
  const opener = new RegExp(`<${name}(?![a-z0-9-])`, 'gi')
  for (let match = opener.exec(html); match; match = opener.exec(html)) {
    const end = tagEnd(html, opener.lastIndex)
    if (end === -1) return
    yield { tag: html.slice(match.index, Math.min(end + 1, match.index + 4000)), end }
    opener.lastIndex = end + 1
  }
}

/** Attributes of one start tag (the caller caps its length, which bounds this regex). */
function tagAttributes(tag: string): Record<string, string> {
  const attributes: Record<string, string> = {}
  const pattern = /([a-z][a-z0-9:_-]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/gi
  for (let match = pattern.exec(tag); match; match = pattern.exec(tag)) {
    const key = match[1].toLowerCase()
    if (!(key in attributes)) attributes[key] = match[2] ?? match[3] ?? match[4] ?? ''
  }
  return attributes
}

function pageTitle(input: string): string {
  const html = input.length > MAX_HTML_LENGTH ? input.slice(0, MAX_HTML_LENGTH) : input
  for (const { tag } of startTags(html, 'meta')) {
    const attributes = tagAttributes(tag)
    if ((attributes.property ?? attributes.name ?? '').toLowerCase() !== 'og:title') continue
    const title = inlineText(decodeEntities(attributes.content ?? ''), 300)
    if (title) return title
  }
  for (const { end } of startTags(html, 'title')) {
    const close = afterRawElement(html, 'title', end + 1)
    const closeStart = html.lastIndexOf('<', close - 1)
    const raw = html.slice(end + 1, Math.min(closeStart > end ? closeStart : close, end + 1 + 1000))
    return decodeEntities(raw).replace(WHITESPACE_RE, ' ').trim().slice(0, 300)
  }
  return ''
}

/* ================================================================== */
/* schema.org JobPosting                                               */
/* ================================================================== */

type Json = Record<string, unknown>

function asRecord(value: unknown): Json | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? (value as Json) : null
}

function asList(value: unknown): unknown[] {
  if (Array.isArray(value)) return value
  return value === undefined || value === null ? [] : [value]
}

/** Trimmed unique non-empty strings, compared case-insensitively. */
function unique(values: string[], limit: number): string[] {
  const seen = new Set<string>()
  const result: string[] = []
  for (const value of values) {
    const key = value.toLowerCase()
    if (!value || seen.has(key)) continue
    seen.add(key)
    result.push(value)
    if (result.length >= limit) break
  }
  return result
}

function isJobPostingType(type: unknown): boolean {
  return asList(type).some((item) => typeof item === 'string' && /(?:^|[/#:])JobPosting$/.test(item.trim()))
}

const NESTED_KEYS = ['@graph', 'mainEntity', 'mainEntityOfPage', 'itemListElement', 'item']

function findJobPosting(node: unknown, depth = 0): Json | null {
  if (depth > 6) return null
  if (Array.isArray(node)) {
    for (const item of node.slice(0, 200)) {
      const found = findJobPosting(item, depth + 1)
      if (found) return found
    }
    return null
  }
  const record = asRecord(node)
  if (!record) return null
  if (isJobPostingType(record['@type'])) return record
  for (const key of NESTED_KEYS) {
    const found = findJobPosting(record[key], depth + 1)
    if (found) return found
  }
  return null
}

function nameOf(value: unknown, max = 200): string {
  return inlineText(asRecord(value)?.name ?? value, max)
}

function postingLocation(jobLocation: unknown): string {
  const places = asList(jobLocation).map((place) => {
    const record = asRecord(place)
    if (!record) return inlineText(place, 120)
    const address = asRecord(record.address)
    if (!address) return inlineText(record.address, 120) || nameOf(record.name, 120)
    return nameOf(address.addressLocality, 120) || nameOf(address.addressRegion, 120) || nameOf(address.addressCountry, 120)
  })
  return unique(places, 3).join(', ')
}

function postingSkills(skills: unknown): string[] {
  const names = asList(skills).flatMap((item) => {
    if (typeof item === 'string') return item.split(/[,;\n•|]/).map((part) => inlineText(part, 200))
    return [nameOf(item)]
  })
  return unique(
    names.filter((name) => name.length > 0 && name.length <= 60),
    50,
  )
}

/** "от N лет" needs the genitive: 1 → года, 21 → года, everything else → лет. */
function genitive(n: number, one: string, many: string): string {
  return n % 10 === 1 && n % 100 !== 11 ? one : many
}

function monthsToWords(months: number): string {
  if (months <= 0) return 'Без опыта'
  if (months % 12 === 0) {
    const years = months / 12
    return `От ${years} ${genitive(years, 'года', 'лет')}`
  }
  return `От ${months} ${genitive(months, 'месяца', 'месяцев')}`
}

function postingExperience(requirements: unknown): string {
  for (const item of asList(requirements)) {
    const record = asRecord(item)
    if (!record) {
      const text = inlineText(item, 200)
      if (text) return text
      continue
    }
    const months = Number(record.monthsOfExperience)
    if (record.monthsOfExperience !== undefined && record.monthsOfExperience !== null && Number.isFinite(months)) {
      return monthsToWords(Math.round(months))
    }
    const text = inlineText(record.description ?? record.name, 200)
    if (text) return text
  }
  return ''
}

const EMPLOYMENT_TYPES: Record<string, string> = {
  FULL_TIME: 'Полная занятость',
  PART_TIME: 'Частичная занятость',
  CONTRACTOR: 'Проектная работа',
  TEMPORARY: 'Временная работа',
  INTERN: 'Стажировка',
  VOLUNTEER: 'Волонтёрство',
  PER_DIEM: 'Подённая оплата',
  OTHER: '',
}

function postingSchedule(employmentType: unknown, jobLocationType: unknown): string {
  const parts: string[] = []
  for (const item of asList(employmentType)) {
    if (typeof item !== 'string') continue
    for (const part of item.split(',')) {
      const key = part.trim().toUpperCase().replace(/[\s-]+/g, '_')
      parts.push(key in EMPLOYMENT_TYPES ? EMPLOYMENT_TYPES[key] : inlineText(part, 80))
    }
  }
  if (asList(jobLocationType).some((item) => typeof item === 'string' && item.trim().toUpperCase() === 'TELECOMMUTE')) {
    parts.push('Удалённая работа')
  }
  return unique(parts, 6).join(', ')
}

type PostingFields = Pick<FetchedVacancy, 'title' | 'company' | 'location' | 'text' | 'keySkills' | 'experience' | 'schedule'>

function mapJobPosting(posting: Json): PostingFields {
  return {
    title: inlineText(posting.title ?? posting.name, 300),
    company: nameOf(posting.hiringOrganization),
    location: postingLocation(posting.jobLocation),
    text: capText(descriptionText(posting.description)),
    keySkills: postingSkills(posting.skills),
    experience: postingExperience(posting.experienceRequirements),
    schedule: postingSchedule(posting.employmentType, posting.jobLocationType),
  }
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text)
  } catch {
    return undefined
  }
}

/** JSON-LD in the wild is often wrapped in comments / CDATA or has raw line breaks inside strings. */
function parseJsonLd(block: string): unknown {
  let text = block.trim()
  if (text.startsWith('<!--')) text = text.slice(4)
  if (text.endsWith('-->')) text = text.slice(0, -3)
  if (text.startsWith('<![CDATA[')) text = text.slice(9)
  if (text.endsWith(']]>')) text = text.slice(0, -3)
  return parseJson(text) ?? parseJson(text.replace(/[\u0000-\u001f]/g, ' '))
}

/**
 * Finds a schema.org JobPosting in the page's `<script type="application/ld+json">` blocks (a bare object,
 * an array, or an entry of `@graph`) and maps it. Returns null when the page has none.
 */
export function extractJobPosting(html: string): Partial<FetchedVacancy> | null {
  const source = typeof html === 'string' ? html : ''
  const page = source.length > MAX_HTML_LENGTH ? source.slice(0, MAX_HTML_LENGTH) : source
  for (const { tag, end } of startTags(page, 'script')) {
    if (!/type\s*=\s*["']?\s*application\/ld\+json/i.test(tag)) continue
    const after = afterRawElement(page, 'script', end + 1)
    const closeStart = page.lastIndexOf('<', after - 1)
    const body = page.slice(end + 1, closeStart > end ? closeStart : after)
    const posting = findJobPosting(parseJsonLd(body))
    if (posting) return mapJobPosting(posting)
  }
  return null
}

/* ================================================================== */
/* hh.ru                                                               */
/* ================================================================== */

/** Sites of the HeadHunter network that share vacancy ids with api.hh.ru. */
const HH_DOMAINS = ['hh.ru', 'hh.kz', 'hh.uz', 'rabota.by', 'headhunter.ge', 'headhunter.kg']

/** Numeric vacancy id when the URL is a vacancy page of the HeadHunter network, otherwise null. */
function isHhHost(url: URL): boolean {
  const host = bareHost(url)
  return HH_DOMAINS.some((domain) => host === domain || host.endsWith(`.${domain}`))
}

export function hhVacancyId(url: URL): string | null {
  if (!isHhHost(url)) return null
  return /^\/vacancy\/(\d{1,15})\/?$/.exec(url.pathname)?.[1] ?? null
}

/** "Удаленная работа" and "Удалённо" say the same thing; "Полный день" and "Гибрид" do not. */
function wordingStem(text: string): string {
  return text.toLowerCase().replace(/ё/g, 'е').slice(0, 6)
}

/** Joins schedule / work-format wordings, leaving out the ones that repeat an earlier one. */
function joinWordings(wordings: string[]): string {
  const kept: string[] = []
  for (const wording of wordings) {
    if (wording && !kept.some((known) => wordingStem(known) === wordingStem(wording))) kept.push(wording)
  }
  return kept.join(', ')
}

/** Markup of the element whose start tag begins at `start`, without its end tag. Looks at most 4000 characters ahead. */
function elementHtml(html: string, start: number): string {
  const window = html.slice(start, start + 4000)
  const name = /^<([a-z][a-z0-9]*)/i.exec(window)?.[1]
  if (!name) return ''
  const sameTags = new RegExp(`<(/?)${name}(?![a-z0-9-])`, 'gi')
  let depth = 0
  for (let match = sameTags.exec(window); match; match = sameTags.exec(window)) {
    depth += match[1] ? -1 : 1
    if (depth === 0) return window.slice(0, match.index)
  }
  return window
}

/** One-line text of every element marked `data-qa="<marker>"` — the way hh.ru pages label their fields. */
function textsByDataQa(html: string, marker: string, limit: number): string[] {
  const needle = `data-qa="${marker}"`
  const texts: string[] = []
  for (let at = html.indexOf(needle); at !== -1 && texts.length < limit; at = html.indexOf(needle, at + needle.length)) {
    const start = html.lastIndexOf('<', at)
    const text = start === -1 ? '' : inlineText(elementHtml(html, start), 200)
    if (text) texts.push(text)
  }
  return texts
}

/**
 * What a hh.ru vacancy page states only in its markup and not in its JobPosting: key skills, experience
 * and work format. Used when api.hh.ru refuses to answer. Any field hh.ru stops marking simply stays empty.
 */
function hhPageDetails(input: string): { keySkills: string[]; experience: string; workFormat: string } {
  const html = input.length > MAX_HTML_LENGTH ? input.slice(0, MAX_HTML_LENGTH) : input
  return {
    keySkills: unique(textsByDataQa(html, 'skills-element', 60), 50),
    experience: textsByDataQa(html, 'vacancy-experience', 1)[0] ?? '',
    // "Формат работы: удалённо" → "удалённо"
    workFormat: (textsByDataQa(html, 'work-formats-text', 1)[0] ?? '').replace(/^[^:]{1,40}:\s*/, ''),
  }
}

/**
 * Maps an answer of `GET https://api.hh.ru/vacancies/<id>` to a FetchedVacancy.
 * Throws `unsupported` when the JSON is not a vacancy with a description (error object, captcha, …).
 */
export function mapHhVacancy(json: unknown, url: string): FetchedVacancy {
  const vacancy = asRecord(json)
  const title = inlineText(vacancy?.name, 300)
  const text = capText(descriptionText(vacancy?.description) || descriptionText(vacancy?.branded_description))
  if (!vacancy || !title || !text) throw new VacancyFetchError('unsupported', 'hh api: not a vacancy')

  return {
    url,
    site: siteOf(url),
    title,
    company: nameOf(vacancy.employer),
    location: nameOf(vacancy.area),
    text,
    keySkills: unique(
      asList(vacancy.key_skills).map((skill) => nameOf(skill, 100)),
      50,
    ),
    experience: nameOf(vacancy.experience),
    schedule: joinWordings([vacancy.schedule, ...asList(vacancy.work_format)].map((item) => nameOf(item, 80))),
  }
}

/* ================================================================== */
/* fetching                                                            */
/* ================================================================== */

export interface FetchVacancyDeps {
  fetch?: typeof fetch
  /** Resolves a hostname to all of its addresses. */
  lookup?: (host: string) => Promise<string[]>
  /** Budget for the whole operation, all hops included. Default 8000. */
  timeoutMs?: number
}

interface FetchContext {
  fetch: typeof fetch
  lookup: (host: string) => Promise<string[]>
  signal: AbortSignal
  /**
   * Runs one network step against the deadline and turns whatever it throws into a VacancyFetchError,
   * so no raw upstream / network error ever escapes.
   */
  guard<T>(work: () => Promise<T>): Promise<T>
}

interface FetchedPage {
  /** Final URL after redirects */
  url: string
  isJson: boolean
  body: string
}

async function systemLookup(host: string): Promise<string[]> {
  const records = await dnsLookup(host, { all: true })
  return records.map((record) => record.address)
}

/** A short, safe label for the log: an errno-style code or the error class, never a message with URLs. */
function reasonOf(err: unknown): string {
  const cause = asRecord(asRecord(err)?.cause)
  const code = cause?.code ?? asRecord(err)?.code
  if (typeof code === 'string' && /^[A-Z0-9_]{1,40}$/.test(code)) return code
  return err instanceof Error ? err.name.slice(0, 40) : 'error'
}

function discardBody(res: Response): void {
  try {
    res.body?.cancel().catch(() => {})
  } catch {
    // body already locked or closed — nothing to release
  }
}

/** Throws `blocked` unless every address the host resolves to is public. */
async function assertPublicTarget(url: URL, ctx: FetchContext): Promise<void> {
  validateTargetUrl(url.href)
  const host = bareHost(url)
  if (isIP(host)) return // literal address: already checked by validateTargetUrl
  const addresses = await ctx.guard(() => ctx.lookup(host))
  if (!Array.isArray(addresses) || addresses.length === 0) throw new VacancyFetchError('upstream', 'no addresses')
  if (!addresses.every((address) => isPublicAddress(address))) throw new VacancyFetchError('blocked', 'resolves to non-public')
}

function redirectTarget(location: string, from: URL): URL {
  let next: URL
  try {
    next = new URL(location, from)
  } catch {
    throw new VacancyFetchError('upstream', 'bad redirect')
  }
  try {
    return validateTargetUrl(next.href)
  } catch (err) {
    // a redirect to ftp:, file:, a URL with credentials … is the site's fault, not the user's
    if (hasCode(err, 'bad_url')) throw new VacancyFetchError('upstream', 'bad redirect')
    throw err
  }
}

async function readBody(res: Response, ctx: FetchContext): Promise<Uint8Array> {
  if (Number(res.headers.get('content-length')) > MAX_BODY_BYTES) {
    discardBody(res)
    throw new VacancyFetchError('too_large')
  }
  if (!res.body) return new Uint8Array(0)

  const reader = res.body.getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  try {
    for (;;) {
      const { done, value } = await ctx.guard(() => reader.read())
      if (done) break
      total += value.byteLength
      if (total > MAX_BODY_BYTES) throw new VacancyFetchError('too_large')
      chunks.push(value)
    }
  } catch (err) {
    reader.cancel().catch(() => {})
    throw err
  }
  return Buffer.concat(chunks)
}

function decodeBody(bytes: Uint8Array, contentType: string): string {
  let charset = /charset\s*=\s*["']?([\w-]{1,40})/i.exec(contentType)?.[1]
  if (!charset) {
    const head = Buffer.from(bytes.buffer, bytes.byteOffset, Math.min(bytes.byteLength, 2048)).toString('latin1')
    charset = /<meta[^>]{0,200}charset\s*=\s*["']?([\w-]{1,40})/i.exec(head)?.[1]
  }
  try {
    return new TextDecoder(charset ?? 'utf-8').decode(bytes)
  } catch {
    return new TextDecoder('utf-8').decode(bytes)
  }
}

/**
 * GET with manual redirects. Every hop is validated and resolved before it is requested; only the fixed
 * `headers` are sent — nothing from the caller's request (cookies, authorization, referer) is forwarded.
 */
async function safeFetch(start: URL, headers: Record<string, string>, ctx: FetchContext): Promise<FetchedPage> {
  let current = start
  for (let hop = 0; ; hop++) {
    await assertPublicTarget(current, ctx)
    const target = current.href
    const res = await ctx.guard(() => ctx.fetch(target, { method: 'GET', redirect: 'manual', headers, signal: ctx.signal }))

    if (res.status >= 300 && res.status < 400 && res.status !== 304) {
      discardBody(res)
      const location = res.headers.get('location')
      if (!location) throw new VacancyFetchError('upstream', `HTTP ${res.status} without Location`)
      if (hop >= MAX_REDIRECTS) throw new VacancyFetchError('upstream', 'too many redirects')
      current = redirectTarget(location, current)
      continue
    }
    if (res.status === 404 || res.status === 410) {
      discardBody(res)
      throw new VacancyFetchError('not_found', `HTTP ${res.status}`)
    }
    if (!res.ok) {
      discardBody(res)
      throw new VacancyFetchError('upstream', `HTTP ${res.status}`)
    }

    const contentType = res.headers.get('content-type') ?? ''
    const mediaType = contentType.split(';')[0].trim().toLowerCase()
    if (!ALLOWED_TYPES.has(mediaType)) {
      discardBody(res)
      throw new VacancyFetchError('unsupported', 'content type')
    }
    const bytes = await readBody(res, ctx)
    return { url: target, isJson: mediaType.endsWith('json'), body: decodeBody(bytes, contentType) }
  }
}

async function fetchFromHhApi(id: string, pageUrl: URL, ctx: FetchContext): Promise<FetchedVacancy> {
  const answer = await safeFetch(new URL(`https://api.hh.ru/vacancies/${id}`), HH_API_HEADERS, ctx)
  // `url` is the page the user asked for — the same value the page fallback would report
  return mapHhVacancy(parseJson(answer.body), pageUrl.href)
}

async function fetchFromPage(target: URL, ctx: FetchContext): Promise<FetchedVacancy> {
  const page = await safeFetch(target, BROWSER_HEADERS, ctx)

  let posting: Partial<FetchedVacancy> | null
  let title = ''
  let text = ''
  let hh: ReturnType<typeof hhPageDetails> | null = null
  if (page.isJson) {
    const found = findJobPosting(parseJson(page.body))
    posting = found ? mapJobPosting(found) : null
    text = posting?.text ?? ''
  } else {
    posting = extractJobPosting(page.body)
    text = posting?.text ?? ''
    if (text.length < MIN_TEXT_LENGTH) text = mainContentText(page.body)
    title = posting?.title ? '' : pageTitle(page.body)
    if (isHhHost(new URL(page.url))) hh = hhPageDetails(page.body)
  }
  if (text.length < MIN_TEXT_LENGTH) throw new VacancyFetchError('unsupported', 'no vacancy text')

  return {
    url: page.url,
    site: siteOf(page.url),
    title: posting?.title || title,
    company: posting?.company ?? '',
    location: posting?.location ?? '',
    text: capText(text),
    keySkills: posting?.keySkills?.length ? posting.keySkills : (hh?.keySkills ?? []),
    experience: posting?.experience || hh?.experience || '',
    schedule: joinWordings([...(posting?.schedule ?? '').split(', '), hh?.workFormat ?? '']),
  }
}

/**
 * The whole pipeline: validate → (hh.ru public API) → page → JobPosting → main-content fallback.
 * Rejects only with VacancyFetchError.
 */
export async function fetchVacancy(rawUrl: string, deps: FetchVacancyDeps = {}): Promise<FetchedVacancy> {
  const target = validateTargetUrl(rawUrl)

  const controller = new AbortController()
  let timedOut = false
  let expire: (reason: VacancyFetchError) => void = () => {}
  const deadline = new Promise<never>((_resolve, reject) => {
    expire = reject
  })
  deadline.catch(() => {}) // the deadline may pass while nothing is waiting on it
  const timer = setTimeout(() => {
    timedOut = true
    expire(new VacancyFetchError('timeout'))
    controller.abort()
  }, deps.timeoutMs ?? DEFAULT_TIMEOUT_MS)

  const ctx: FetchContext = {
    fetch: deps.fetch ?? globalThis.fetch,
    lookup: deps.lookup ?? systemLookup,
    signal: controller.signal,
    async guard(work) {
      try {
        return await Promise.race([(async () => work())(), deadline])
      } catch (err) {
        if (err instanceof VacancyFetchError) throw err
        throw timedOut ? new VacancyFetchError('timeout') : new VacancyFetchError('upstream', reasonOf(err))
      }
    },
  }

  try {
    const hhId = hhVacancyId(target)
    if (hhId) {
      try {
        return await fetchFromHhApi(hhId, target, ctx)
      } catch (err) {
        // the API refused (403, captcha, …) or answered with something else: read the page itself
        if (hasCode(err, 'timeout')) throw err
      }
    }
    return await fetchFromPage(target, ctx)
  } catch (err) {
    if (err instanceof VacancyFetchError) throw err
    throw new VacancyFetchError('upstream', reasonOf(err))
  } finally {
    clearTimeout(timer)
    controller.abort() // releases any connection that is still open
  }
}

/* ================================================================== */
/* HTTP wiring                                                         */
/* ================================================================== */

const ROUTE = '/api/vacancy'

function sendJson(res: Parameters<Connect.NextHandleFunction>[1], status: number, body: unknown): void {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.end(JSON.stringify(body))
}

/** Host only: paths and query strings may carry tokens and do not belong in logs. */
function hostForLog(raw: string): string {
  try {
    return new URL(raw.trim()).hostname.slice(0, 100) || '-'
  } catch {
    return '-'
  }
}

/**
 * Connect middleware for `GET /api/vacancy?url=…`; everything else is passed to `next()`.
 * Same-origin only: no CORS headers are set.
 */
export function vacancyMiddleware(deps: FetchVacancyDeps = {}, warn: (message: string) => void = () => {}): Connect.NextHandleFunction {
  return (req, res, next) => {
    const requestUrl = req.url ?? ''
    const queryStart = requestUrl.indexOf('?')
    const pathname = queryStart === -1 ? requestUrl : requestUrl.slice(0, queryStart)
    if (pathname !== ROUTE) {
      next()
      return
    }
    if (req.method !== 'GET') {
      res.setHeader('Allow', 'GET')
      sendJson(res, 405, { error: 'Метод не поддерживается', code: 'method_not_allowed' })
      return
    }

    const target = new URLSearchParams(queryStart === -1 ? '' : requestUrl.slice(queryStart + 1)).get('url') ?? ''
    fetchVacancy(target, deps).then(
      (vacancy) => sendJson(res, 200, vacancy),
      (err: unknown) => {
        const failure = err instanceof VacancyFetchError ? err : new VacancyFetchError('upstream', reasonOf(err))
        warn(`[api/vacancy] ${failure.code}${failure.detail ? ` (${failure.detail})` : ''} host=${hostForLog(target)}`)
        sendJson(res, failure.status, { error: failure.message, code: failure.code })
      },
    )
  }
}

/** Serves `/api/vacancy` from the Vite dev server and from `vite preview`. */
export function jobFetchPlugin(): Plugin {
  return {
    name: 'cv-match:job-fetch',
    configureServer(server) {
      server.middlewares.use(vacancyMiddleware({}, (message) => server.config.logger.warn(message, { timestamp: true })))
    },
    configurePreviewServer(server) {
      server.middlewares.use(vacancyMiddleware({}, (message) => server.config.logger.warn(message, { timestamp: true })))
    },
  }
}
