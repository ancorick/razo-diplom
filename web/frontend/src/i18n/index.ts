/**
 * Interface languages. The Russian source text is the key: `t('Проверка резюме')`.
 * en.ts / hy.ts map it to English / Armenian; a missing entry falls back to Russian.
 *
 * `tr()` translates text that comes from data (stored analyses, server messages, demo
 * vacancies): exact entries first, then templates like 'Не найдены навыки: {list}'.
 */
import { useSyncExternalStore } from 'react'
import { EN, EN_PLURAL } from './en'
import { HY, HY_PLURAL } from './hy'

export type Lang = 'en' | 'hy' | 'ru'

export const LANGS: Array<{ value: Lang; label: string; short: string; locale: string }> = [
  { value: 'en', label: 'English', short: 'EN', locale: 'en-GB' },
  { value: 'hy', label: 'Հայերեն', short: 'HY', locale: 'hy-AM' },
]

export const DEFAULT_LANG: Lang = 'en'
const KEY = 'cvmatch:lang'

function readLang(): Lang {
  try {
    const saved = localStorage.getItem(KEY)
    if (saved === 'en' || saved === 'hy') return saved
  } catch {
    /* no storage: default */
  }
  return DEFAULT_LANG
}

let lang: Lang = typeof window === 'undefined' ? DEFAULT_LANG : readLang()
const listeners = new Set<() => void>()

function applyToDocument() {
  if (typeof document !== 'undefined') document.documentElement.lang = lang
}
applyToDocument()

export const getLang = () => lang
export const localeOf = (l: Lang = lang) => (l === 'ru' ? 'ru-RU' : LANGS.find((x) => x.value === l)?.locale ?? 'en-GB')

export function setLang(next: Lang) {
  if (next === lang) return
  lang = next
  try {
    localStorage.setItem(KEY, next)
  } catch {
    /* keep it for this tab only */
  }
  applyToDocument()
  listeners.forEach((l) => l())
}

export function useLang(): Lang {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => lang,
    () => lang,
  )
}

const DICTS: Record<Exclude<Lang, 'ru'>, Record<string, string>> = { en: EN, hy: HY }

type Vars = Record<string, string | number>

const fill = (s: string, vars?: Vars) => (vars ? s.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m)) : s)

/** Interface text. */
export function t(ru: string, vars?: Vars): string {
  if (lang === 'ru') return fill(ru, vars)
  return fill(DICTS[lang][ru] ?? ru, vars)
}

/* ---------- plurals ---------- */

/** Russian plural by the three forms; other languages look the "one" form up. */
export function plural(n: number, one: string, few: string, many: string): string {
  if (lang === 'en') {
    const forms = EN_PLURAL[one]
    if (forms) return Math.abs(n) === 1 ? forms[0] : forms[1]
  }
  if (lang === 'hy') {
    // Armenian nouns stay singular after a numeral
    const form = HY_PLURAL[one]
    if (form) return form
  }
  const mod10 = n % 10
  const mod100 = n % 100
  if (mod10 === 1 && mod100 !== 11) return one
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few
  return many
}

/* ---------- data text ---------- */

/** "4 лет", "2,5 года", "1 года" → number of years */
function yearsValue(text: string): number | null {
  const m = /^(\d+(?:[.,]\d)?)\s(?:год|года|лет)$/.exec(text.trim())
  return m ? Number(m[1].replace(',', '.')) : null
}

export function yearsText(years: number): string {
  const v = Math.round(years * 10) / 10
  if (lang === 'en') return `${v} ${v === 1 ? 'year' : 'years'}`
  if (lang === 'hy') return `${v} տարի`
  const whole = Math.floor(v)
  if (v !== whole) return `${String(v).replace('.', ',')} года`
  return `${whole} ${whole % 10 === 1 && whole % 100 !== 11 ? 'года' : 'лет'}`
}

interface Template {
  re: RegExp
  names: string[]
  target: string
}

const templateCache = new Map<Lang, Template[]>()

function templates(): Template[] {
  if (lang === 'ru') return []
  const cached = templateCache.get(lang)
  if (cached) return cached
  const list: Template[] = []
  for (const [ru, target] of Object.entries(DICTS[lang])) {
    if (!ru.includes('{')) continue
    const names: string[] = []
    const source = ru
      .split(/(\{\w+\})/)
      .map((part) => {
        const m = /^\{(\w+)\}$/.exec(part)
        if (!m) return part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
        names.push(m[1])
        return '(.+?)'
      })
      .join('')
    list.push({ re: new RegExp(`^${source}$`, 's'), names, target })
  }
  // longer templates first: the most specific one wins
  list.sort((a, b) => b.re.source.length - a.re.source.length)
  templateCache.set(lang, list)
  return list
}

function translateValue(name: string, value: string): string {
  if (name.startsWith('years')) {
    const y = yearsValue(value)
    return y === null ? value : yearsText(y)
  }
  if (name.startsWith('list')) return value.split(', ').map((v) => tr(v)).join(', ')
  if (/^\d+$/.test(value)) return value
  return tr(value)
}

/** Text from data: exact dictionary entry, else a matching template, else unchanged. */
export function tr(text: string | null | undefined): string {
  if (!text) return text ?? ''
  if (lang === 'ru') return text
  const exact = DICTS[lang][text]
  if (exact !== undefined) return exact
  for (const tpl of templates()) {
    const m = tpl.re.exec(text)
    if (!m) continue
    const vars: Vars = {}
    tpl.names.forEach((name, i) => (vars[name] = translateValue(name, m[i + 1])))
    return fill(tpl.target, vars)
  }
  return text
}

/* ---------- module-level labels ---------- */

/**
 * A constant whose labels depend on the language: `localized(() => ({ new: t('Новый') }))`.
 * It behaves like the object it builds and rebuilds it when the language changes.
 */
export function localized<T extends object>(make: () => T): T {
  let builtFor: Lang | null = null
  let value = make()
  builtFor = lang
  const current = (): T => {
    if (builtFor !== lang) {
      value = make()
      builtFor = lang
    }
    return value
  }
  const target = (Array.isArray(value) ? [] : {}) as T
  return new Proxy(target, {
    get(_, key) {
      const v = current()
      const out = Reflect.get(v, key)
      return typeof out === 'function' ? out.bind(v) : out
    },
    has: (_, key) => Reflect.has(current(), key),
    ownKeys: () => Reflect.ownKeys(current()),
    getOwnPropertyDescriptor(_, key) {
      const d = Reflect.getOwnPropertyDescriptor(current(), key)
      if (d && key !== 'length') d.configurable = true
      return d
    },
  })
}

/* ---------- people's names ---------- */

const LATIN: Record<string, string> = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'yo', ж: 'zh', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n',
  о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'kh', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'shch', ъ: '', ы: 'y', ь: '',
  э: 'e', ю: 'yu', я: 'ya',
}

/** A person's name: Latin letters outside the Russian interface ("Гусева Полина" → "Guseva Polina"). */
export function nameOf(name: string | null | undefined): string {
  if (!name || lang === 'ru' || !/[А-Яа-яЁё]/.test(name)) return name ?? ''
  return name.replace(/[А-Яа-яЁё]/g, (ch) => {
    const lower = ch.toLowerCase()
    const out = LATIN[lower] ?? ch
    return ch === lower ? out : out.charAt(0).toUpperCase() + out.slice(1)
  })
}
