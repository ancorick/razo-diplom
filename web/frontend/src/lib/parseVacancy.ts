/**
 * Turns a free-text vacancy description (pasted or fetched by URL) into the
 * structured requirements the analyzer scores a resume against.
 *
 * Heuristics only, no LLM: the text is cut into sections by their headings,
 * skills come from the dictionary in `skills.ts`. Every pattern here is
 * anchored on a literal or bounded, so parsing stays linear in the text size.
 */
import type { Level, Skill, VacancyDraft } from '../types'
import { MAX_TEXT_CHARS } from './analyzer'
import { findSkills, inferCategory, toSkill } from './skills'

export interface VacancyHints {
  title?: string
  company?: string
  location?: string
  /** Skills the source lists explicitly; always treated as required */
  keySkills?: string[]
  /** Experience requirement as the source words it, e.g. «От 1 года до 3 лет» */
  experience?: string
  /** Schedule / work format as the source words it, e.g. «Удаленная работа» */
  schedule?: string
}

const UNTITLED = 'Вакансия без названия'
const MAX_REQUIRED = 12
const MAX_NICE = 8
const MAX_TITLE_CHARS = 90
const MAX_SUMMARY_CHARS = 240
const MAX_YEARS = 20

const fold = (value: string): string => value.toLowerCase().replace(/ё/g, 'е')
const asText = (value: unknown): string => (typeof value === 'string' ? value : '')
const oneLine = (value: unknown): string => asText(value).replace(/\s+/g, ' ').trim()

/* ---------- lines ---------- */

interface Line {
  /** Text without the bullet and markdown decoration */
  body: string
  /** `body` lower-cased, same length */
  norm: string
  bullet: boolean
}

const BULLET_RE = /^(?:[•·●▪◦■□✓✔]\s*|[-–—*]\s+|\d{1,2}[.)]\s+)/

/** Trims markdown decoration without a regex, so a long run of «*» costs nothing. */
function stripWrap(value: string): string {
  let from = 0
  let to = value.length
  while (from < to && '#*_ '.includes(value[from])) from++
  while (to > from && '*_ '.includes(value[to - 1])) to--
  return value.slice(from, to)
}

function toLine(raw: string): Line {
  const text = raw.trim()
  const bullet = BULLET_RE.test(text)
  const body = stripWrap(bullet ? text.replace(BULLET_RE, '') : text)
  return { body, norm: fold(body), bullet }
}

const SENTENCE_RE = /(?<=[.!?;…])\s+/

/* ---------- sections ---------- */

type Kind = 'intro' | 'required' | 'nice' | 'tasks' | 'ignored'

const NICE_SRC =
  'будет (?:[а-я]+ )?(?:плюсом|преимуществом)|(?<![а-я])плюс(?:ом)?(?![а-я])|преимуществом|желательн|приветству|опциональн|необязательн|не обязательн' +
  '|nice[ -]to[ -]have|good to have|(?<![a-z])(?:a|big|huge|strong|definite) plus(?![a-z])|bonus(?!es)|(?<![a-z])preferred|desirable|(?<![a-z])optional|an advantage' +
  '|в идеале|дополнительные (?:требования|навыки)'
/** Markers that come before what they describe: «желательно X», «nice to have: X» */
const NICE_PREFIX_RE = /желательн|опциональн|необязательн|не обязательн|плюсом будет|преимуществом будет|nice[ -]to[ -]have|good to have|bonus(?!es)|(?<![a-z])optional|в идеале/
/** Markers that come after: «X будет плюсом», «X is a plus» */
const NICE_POSTFIX_RE = /будет (?:[а-я]+ )?(?:плюсом|преимуществом)|как плюс|приветству|(?<![a-z])(?:a|big|huge|strong|definite) plus(?![a-z])|(?<![a-z])preferred|desirable|an advantage/

const IGNORED_SRC =
  'условия|мы предлагаем|предлагаем|о компании|о нас(?![а-я])|кто мы|почему мы|мы гарантируем|вы получите|ты получишь|получаете|льгот|компенсаци|бонусы|плюшки|наши преимущества|преимущества работы' +
  '|benefits|we offer|what we offer|about us|about the company|about company|who we are|why us|why join|perks|compensation|what you(?:\'ll| will) get' +
  '|контакт|этапы (?:отбора|собеседован)|процесс (?:найма|отбора)|hiring process|how to apply|как откликнуться'

const REQUIRED_STRONG_SRC =
  'требовани|мы ожидаем|ожидаем от|ожидани|что мы ждем|ждем от|мы ждем|что нужно(?! делать| будет делать)|от вас|от тебя|от кандидата|мы ищем|кого мы ищем|кого ищем' +
  '|ты нам подходишь|вы нам подходите|нам подойдет|наш(?:его)? кандидат|идеальн[а-я]{1,3} кандидат|портрет кандидата|навыки|компетенци|квалификаци|(?<![а-я])стек|технологи|инструмент' +
  '|requirements?|must[ -]haves?|qualifications?|(?<![a-z])skills?(?![a-z])|(?<![a-z])stack|what we expect|what we(?:\'re| are) looking for|who you are|about you|you have|you bring' +
  '|your (?:profile|skills|background|experience)|you(?:\'ll| will)? need|we need|ideal candidate|знания и опыт|опыт и знания|ваш опыт|твой опыт'
/** Ordinary words: a heading only when they stand alone («Необходимо:», «Обязательно») */
const REQUIRED_WEAK_SRC = 'необходим|(?<!не)(?<!не )обязательн|нам важно|для нас важно'

const TASKS_SRC =
  'обязанност|задач|предстоит|что нужно (?:будет )?делать|что (?:надо )?делать|функционал|чем (?:вы |ты )?буде(?:те|шь) заниматься|чем заниматься' +
  '|responsibilit|what you(?:\'ll| will) (?:do|be doing)|your role|duties|(?<![a-z])tasks|о проекте|о продукте|о роли|о команде|о вакансии|about the (?:role|job|position|team|project|product)|the role|day[ -]to[ -]day'

const MARKERS: Array<{ kind: Kind; re: RegExp; all: RegExp; atStart: RegExp }> = (
  [
    ['nice', NICE_SRC],
    ['ignored', IGNORED_SRC],
    ['required', `${REQUIRED_STRONG_SRC}|${REQUIRED_WEAK_SRC}`],
    ['tasks', TASKS_SRC],
  ] as const
).map(([kind, src]) => ({ kind, re: new RegExp(src), all: new RegExp(src, 'g'), atStart: new RegExp(`^(?:${src})`) }))

const NICE_RE = MARKERS[0].re
const REQUIRED_STRONG_RE = new RegExp(REQUIRED_STRONG_SRC)

/** Labels of one-line facts («График: 5/2»): not a section, not a place to look for skills. */
const META_RE =
  /^(?:требуемый опыт(?: работы)?|опыт работы|опыт|занятость|тип занятости|график(?: работы)?|формат(?: работы)?|режим работы|зарплата|заработная плата|оклад|доход|вилка|локация|город|адрес|офис|местоположение|компания|образование|дата публикации|уровень|грейд|location|salary|employment(?: type)?|schedule|job type|company|experience|education|work format|level|grade)$/

const LEADING_FILLER_RE = /^(?:(?:наши|наш|основные|ключевые|главные|обязательные|минимальные|базовые|профессиональные|our|key|main|basic|minimum|required|the)\s)+/
const FILLER = new Set(
  'к для на в и а по наши наш наше основные ключевые главные ваши твои кандидату кандидата кандидатам работы проекте позиции вакансии также еще если вы ты у вас тебя есть большим огромным что мы чем как the our your key main for this role position candidate and also is it be would to of we'.split(' '),
)

function markerOf(norm: string): (typeof MARKERS)[number] | null {
  return MARKERS.find((m) => m.re.test(norm)) ?? null
}

const startsWithMarker = (norm: string, marker: (typeof MARKERS)[number]): boolean =>
  marker.atStart.test(norm.replace(LEADING_FILLER_RE, ''))

/**
 * A heading is a short line built around a known marker: «Требования:»,
 * «Будет плюсом», «Требования: опыт от 3 лет…» (the rest stays as content).
 * Unknown lines with a colon («Языки:», «Базы данных:») are sub-headings of
 * the current section and do not end it.
 */
function headingOf(line: Line): { kind: Kind | 'meta'; rest: string } | null {
  const { norm, body } = line
  const colon = norm.indexOf(':')

  if (colon > 0 && colon <= 60) {
    const head = norm.slice(0, colon).trim()
    if (head.split(' ').length > 7) return null
    const rest = stripWrap(body.slice(colon + 1))
    if (rest) {
      // «- Желательно: Kubernetes» is one item of a list, not a new section
      if (line.bullet) return null
      if (META_RE.test(head) && !findSkills(rest).length) return { kind: 'meta', rest: '' }
    }
    const marker = markerOf(head)
    if (!marker) return null
    // «Желательно: Kubernetes» describes this line only
    if (rest && marker.kind === 'nice') return null
    // «Опыт с Python, требования к коду:» is content unless the marker leads
    if (!startsWithMarker(head, marker) && findSkills(head).length) return null
    return { kind: marker.kind, rest }
  }
  if (colon !== -1) return null

  // no colon: the marker has to be nearly the whole line
  if (line.bullet || norm.length > 60 || /[.,;!?]$/.test(norm) || /\d/.test(norm)) return null
  const marker = markerOf(norm)
  if (!marker) return null
  const extra = norm
    .replace(marker.all, ' ')
    .split(/[^a-zа-я]+/)
    .filter((w) => w && !FILLER.has(w))
  if (marker.kind === 'required' && extra.length && !REQUIRED_STRONG_RE.test(norm)) return null
  const allowed = marker.kind !== 'nice' && startsWithMarker(norm, marker) ? 2 : 1
  return extra.length <= allowed ? { kind: marker.kind, rest: '' } : null
}

/* ---------- skills ---------- */

class Bucket {
  readonly skills: Skill[] = []
  private readonly seen = new Set<string>()

  add(skills: Skill[]): void {
    for (const skill of skills) {
      const key = fold(skill.name)
      if (!key || this.seen.has(key)) continue
      this.seen.add(key)
      this.skills.push(skill)
    }
  }

  has(skill: Skill): boolean {
    return this.seen.has(fold(skill.name))
  }
}

const PAREN_RE = /\(([^()]{1,200})\)/g

/** Sorts the skills of one sentence into «the section says» and «nice to have». */
function sortUnit(unit: string, kind: Kind, section: Bucket, nice: Bucket): void {
  const all = findSkills(unit)
  if (!all.length) return
  if (kind === 'nice') return nice.add(all)
  if (!NICE_RE.test(fold(unit))) return section.add(all)

  // «SQL (PostgreSQL будет плюсом)»: the remark covers only what is inside the brackets
  let rest = unit
  if (unit.includes('(')) {
    rest = unit.replace(PAREN_RE, (whole, inner: string) => {
      if (!NICE_RE.test(fold(inner))) return whole
      const inside = findSkills(inner)
      if (!inside.length) return whole
      nice.add(inside)
      return ' '
    })
  }
  const norm = fold(rest)
  if (!NICE_RE.test(norm)) return section.add(findSkills(rest))

  // «Знание SQL, желательно PostgreSQL»: only what follows the marker is optional
  const at = norm.search(NICE_PREFIX_RE)
  if (at > 0 && !NICE_POSTFIX_RE.test(norm)) {
    const before = findSkills(rest.slice(0, at))
    const after = findSkills(rest.slice(at))
    if (before.length && after.length) {
      section.add(before)
      nice.add(after)
      return
    }
  }
  nice.add(findSkills(rest))
}

/* ---------- experience ---------- */

const clampYears = (value: number): number => Math.max(0, Math.min(MAX_YEARS, Math.floor(value)))

const NO_EXPERIENCE_RE = /без опыта|нет опыта|опыт(?: работы)?:? не (?:требуется|обязателен|нужен|важен)|не требуется опыт|no ?experience|without experience/
const SUFFIX = '(?:-?(?:х|ех|ти|и)(?![а-я]))?'
const YEARS_RE = new RegExp(
  `(?<![\\d.,])(\\d{1,2})(?:[.,]\\d)?${SUFFIX}(?:\\s?(?:-|–|—|до)\\s?\\d{1,2}${SUFFIX})?\\s?\\+?\\s?(?:лет|года|год|years?|yrs?)(?![a-zа-я])`,
  'g',
)
const MONTHS_RE = /(?<![\d.,])(\d{1,2})\s?(?:месяц[а-я]{0,2}|мес(?![а-я])|months?)(?![a-zа-я])/g
const WORD_YEARS: Record<string, number> = {
  полугода: 0, года: 1, 'одного года': 1, 'полутора лет': 1, 'двух лет': 2, 'трех лет': 3, 'четырех лет': 4, 'пяти лет': 5,
  'шести лет': 6, 'семи лет': 7, 'восьми лет': 8, 'десяти лет': 10,
  'one year': 1, 'two years': 2, 'three years': 3, 'four years': 4, 'five years': 5, 'six years': 6, 'seven years': 7, 'eight years': 8, 'ten years': 10,
}
const WORD_YEARS_RE = new RegExp(`(?<![a-zа-я])(?:${Object.keys(WORD_YEARS).sort((a, b) => b.length - a.length).join('|')})(?![a-zа-я])`, 'g')

const AT_LEAST_RE = /(?:(?<![а-яa-z])от|не менее|не меньше|минимум|at least|minimum|(?<![a-z])min\.?|(?<![a-z])from)\s?$/
const MORE_THAN_RE = /(?:более|больше|свыше|(?<![a-z])over|more than)\s?$/
const EXPERIENCE_WORD_RE = /опыт|стаж|experience/
const NOT_A_PERSON_BEFORE_RE = /возраст|старше|моложе|(?<![a-z])age(?![a-z])|(?:компани[а-я]{0,3}|рынке|работаем|существу[а-я]{0,3}|(?<![а-я])нам|(?<![а-я])мы)\s(?:уже\s)?(?:более\s|больше\s|свыше\s|over\s)?$/
const NOT_A_PERSON_AFTER_RE = /^\s?(?:на рынке|в бизнесе|в отрасли|in business|on the market|in the market|of history)/

/** Is the number at [at, end) a requirement for the candidate's experience? */
function isExperience(line: string, at: number, end: number, value: number, plus: boolean, needsQualifier: boolean): boolean {
  const before = line.slice(Math.max(0, at - 48), at)
  const after = line.slice(end, end + 40)
  if (NOT_A_PERSON_BEFORE_RE.test(before) || NOT_A_PERSON_AFTER_RE.test(after)) return false
  const atLeast = AT_LEAST_RE.test(before)
  const mentioned = EXPERIENCE_WORD_RE.test(before) || EXPERIENCE_WORD_RE.test(after)
  if (needsQualifier) return atLeast || MORE_THAN_RE.test(before)
  // «от 18 лет» without the word «опыт» is an age
  if (value >= 15 && !mentioned) return false
  return atLeast || plus || mentioned
}

/** Earliest experience statement of a lower-cased line. */
function yearsInLine(line: string): number | null {
  let best: { at: number; value: number } | null = null
  const consider = (at: number, value: number) => {
    if (!best || at < best.at) best = { at, value }
  }
  const none = line.search(NO_EXPERIENCE_RE)
  if (none !== -1) consider(none, 0)
  for (const m of line.matchAll(YEARS_RE)) {
    const value = Number(m[1])
    if (isExperience(line, m.index, m.index + m[0].length, value, m[0].includes('+'), false)) {
      consider(m.index, clampYears(value))
      break
    }
  }
  for (const m of line.matchAll(WORD_YEARS_RE)) {
    if (isExperience(line, m.index, m.index + m[0].length, WORD_YEARS[m[0]], false, true)) {
      consider(m.index, WORD_YEARS[m[0]])
      break
    }
  }
  for (const m of line.matchAll(MONTHS_RE)) {
    if (isExperience(line, m.index, m.index + m[0].length, 0, false, false)) {
      consider(m.index, clampYears(Number(m[1]) / 12))
      break
    }
  }
  return (best as { at: number; value: number } | null)?.value ?? null
}

/** hh.ru words it as «От 1 года до 3 лет» or as an id like `between1And3`. */
function yearsFromHint(hint: string): number | null {
  const h = fold(hint).trim()
  if (!h) return null
  if (NO_EXPERIENCE_RE.test(h) || /^(?:нет|не требуется|не имеет значения|no|none)$/.test(h)) return 0
  const digits = /\d{1,2}/.exec(h)
  if (digits) return clampYears(Number(digits[0]))
  for (const m of h.matchAll(WORD_YEARS_RE)) return WORD_YEARS[m[0]]
  return null
}

/* ---------- level ---------- */

const ROLE = '(?:[a-z#+.]{1,20}[\\s-])?(?:разработчик|программист|инженер|аналитик|дизайнер|тестировщик|специалист|менеджер|developer|engineer)'
const LEVELS: Level[] = ['Junior', 'Middle', 'Senior']

/** In a title every level word counts. */
const TITLE_LEVEL_RES = [
  /(?<![a-zа-я])(?:junior|jun|jr|джун[а-я]{0,5}|джуниор[а-я]{0,3}|младш[а-я]{2,3}|стажер[а-я]{0,3}|intern|internship|trainee|начинающ[а-я]{2,3})(?![a-zа-я])/,
  /(?<![a-zа-я])(?:middle|mid|мидл[а-я]{0,3}|миддл[а-я]{0,3})(?![a-zа-я])/,
  /(?<![a-zа-я])(?:senior|sr|сеньор[а-я]{0,3}|синьор[а-я]{0,3}|старш[а-я]{2,3}|ведущ[а-я]{2,3}|lead|тимлид[а-я]{0,3}|техлид[а-я]{0,3}|principal|staff|главн[а-я]{2,3})(?![a-zа-я])/,
]
/** In running text «старший» and «ведущий» count only next to a role: «ведущая компания» is not a grade. */
const TEXT_LEVEL_RES = [
  new RegExp(`(?<![a-zа-я])(?:junior|джун[а-я]{0,5}|джуниор[а-я]{0,3}|стажер[а-я]{0,3}|intern|trainee|entry[- ]level|(?:младш[а-я]{2,3}|начинающ[а-я]{2,3})\\s${ROLE})`),
  /(?<![a-zа-я])(?:middle|мидл[а-я]{0,3}|миддл[а-я]{0,3})(?![a-zа-я])/,
  new RegExp(`(?<![a-zа-я])(?:senior|сеньор[а-я]{0,3}|синьор[а-я]{0,3}|team ?lead|tech ?lead|тимлид[а-я]{0,3}|техлид[а-я]{0,3}|principal|(?:старш[а-я]{2,3}|ведущ[а-я]{2,3})\\s${ROLE})`),
]
const GRADE_LINE_RE = /уровень|уровня|грейд|(?<![a-z])grade|(?<![a-z])level/
const HIRING_LINE_RE = /ищем|ищет|разыскива|looking for|в поиск|приглаша|требуется|позици|position|вакансия|hiring|seeking|нужен|нужна|we need|join us as|в команду/
const HIRING_LINES = 12

function firstLevel(text: string, patterns: RegExp[]): Level | null {
  let best: Level | null = null
  let bestAt = Infinity
  patterns.forEach((re, i) => {
    const at = text.search(re)
    if (at !== -1 && at < bestAt) {
      best = LEVELS[i]
      bestAt = at
    }
  })
  return best
}

function levelFromText(lines: Line[]): Level | null {
  for (let i = 0; i < lines.length; i++) {
    const { norm } = lines[i]
    if (!GRADE_LINE_RE.test(norm) && !(i < HIRING_LINES && HIRING_LINE_RE.test(norm))) continue
    const level = firstLevel(norm, TEXT_LEVEL_RES)
    if (level) return level
  }
  return null
}

/* ---------- education, format ---------- */

const DEGREE_RE =
  /высше[ем]\s(?:[а-я-]{1,30}\s){0,3}?образовани|образование[:\s—–-]{1,3}(?:не ниже\s)?высшее|(?:оконченное|законченное) высшее|высшее (?:техническое|профильное|математическое|экономическое|инженерное)|(?<![a-z])(?:bachelor|master)(?:'s|’s|s)?(?![a-z])|degree in|university degree|(?<![a-z])(?:bsc?|msc?|phd)(?: degree)? in(?![a-z])|диплом (?:о высшем|вуза)/
const DEGREE_OPTIONAL_RE =
  /неважно|не важно|не обязательн|необязательн|не требуется|не имеет значения|не критично|некритично|желательн|плюс|приветству|преимуществ|неоконченное|незаконченное|неполное|студент|not required|nice to have|preferred|or equivalent|optional|a plus|bonus/

function requiresDegree(text: string): boolean {
  const norm = fold(text)
  if (!DEGREE_RE.test(norm)) return false
  return norm.split(SENTENCE_RE).some((s) => DEGREE_RE.test(s) && !DEGREE_OPTIONAL_RE.test(s))
}

const REMOTE_RE = /удаленн|удаленк|дистанционн|(?<![a-z])remote(?:ly)?(?![a-z])|work from home|из дома/g
const HYBRID_RE = /гибрид|hybrid/
const NEGATED_BEFORE_RE = /(?<![а-яa-z])(?:не|без|нет|no|not|non)[\s-](?:[а-яa-z]{1,20}\s){0,2}$/
const NEGATED_AFTER_RE = /^[а-яa-z]{0,12}\s(?:[а-яa-z]{1,20}\s){0,3}(?:не предусмотрен|не рассматрива|невозможн|не предлага|не практику|is not|not possible|not available)/

/** Whichever of «удалённо» / «гибрид» is named first; null when neither is. */
function formatOf(text: string): VacancyDraft['format'] | null {
  const norm = fold(text)
  let remoteAt = -1
  for (const m of norm.matchAll(REMOTE_RE)) {
    const end = m.index + m[0].length
    if (NEGATED_BEFORE_RE.test(norm.slice(Math.max(0, m.index - 40), m.index))) continue
    if (NEGATED_AFTER_RE.test(norm.slice(end, end + 70))) continue
    remoteAt = m.index
    break
  }
  const hybridAt = norm.search(HYBRID_RE)
  if (remoteAt === -1 && hybridAt === -1) return null
  if (hybridAt === -1) return 'Удалённо'
  if (remoteAt === -1) return 'Гибрид'
  return remoteAt < hybridAt ? 'Удалённо' : 'Гибрид'
}

/* ---------- title, summary ---------- */

const TITLE_LABEL_RE = /^(?:вакансия|должность|позиция|vacancy|position|job title|title)\s?:\s?/i

function titleOfLine(line: Line): string | null {
  if (line.bullet) return null
  const labelled = TITLE_LABEL_RE.test(line.body)
  const body = labelled ? line.body.replace(TITLE_LABEL_RE, '').trim() : line.body
  if (body.length < 2 || body.length > MAX_TITLE_CHARS) return null
  if (!/[a-zа-яё]/i.test(body) || /[.!?;:,]$/.test(body) || body.split(' ').length > 12) return null
  if (!labelled && headingOf(line)) return null
  return body
}

function summarize(source: string): string {
  const sentences = source.split(/(?<=[.!?…])\s+/)
  let summary = sentences[0] ?? ''
  if (sentences.length > 1 && summary.length + 1 + sentences[1].length <= MAX_SUMMARY_CHARS) {
    summary = `${summary} ${sentences[1]}`
  }
  if (summary.length <= MAX_SUMMARY_CHARS) return summary
  const cut = summary.slice(0, MAX_SUMMARY_CHARS - 1)
  const space = cut.lastIndexOf(' ')
  return `${(space > MAX_SUMMARY_CHARS / 2 ? cut.slice(0, space) : cut).replace(/[,;:—–-]$/, '')}…`
}

/* ---------- parseVacancy ---------- */

/**
 * Structured requirements of a vacancy described in free text, Russian or
 * English. Never throws: empty or meaningless input gives a draft with empty
 * skill lists.
 */
export function parseVacancy(text: string, hints: VacancyHints = {}): VacancyDraft {
  const h: VacancyHints = hints && typeof hints === 'object' ? hints : {}
  const clean = asText(text)
    .slice(0, MAX_TEXT_CHARS)
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t   ]+/g, ' ')
  const lines = clean
    .split('\n')
    .map(toLine)
    .filter((line) => line.body)

  // title
  const hintTitle = oneLine(h.title).slice(0, 120)
  let title = hintTitle
  let titleLine = -1
  if (hintTitle) {
    titleLine = lines.slice(0, 3).findIndex((line) => line.norm === fold(hintTitle))
  } else if (lines.length) {
    const found = titleOfLine(lines[0])
    if (found) {
      title = found
      titleLine = 0
    }
  }
  if (!title) title = UNTITLED

  // walk the sections
  const required = new Bucket()
  const nice = new Bucket()
  const elsewhere = new Bucket()
  let kind: Kind = 'intro'
  let sawRequired = false
  let requiresHigherEducation = false
  let prose = ''
  let anyLine = ''

  lines.forEach((line, i) => {
    if (i === titleLine) return
    const heading = headingOf(line)
    let content = line.body
    if (heading) {
      if (heading.kind === 'meta') {
        requiresHigherEducation ||= requiresDegree(line.body)
        return
      }
      kind = heading.kind
      if (kind === 'required') sawRequired = true
      if (!heading.rest) return
      content = heading.rest
    }
    if (kind === 'ignored') return
    if (kind !== 'nice') requiresHigherEducation ||= requiresDegree(content)
    if (!prose && !heading && !line.bullet && (kind === 'intro' || kind === 'tasks') && content.length >= 40) prose = content
    if (!anyLine && content.length >= 20) anyLine = content

    const section = kind === 'required' ? required : elsewhere
    const units = content.length > 100 ? content.split(SENTENCE_RE) : [content]
    for (const unit of units) sortUnit(unit, kind, section, nice)
  })

  // required: explicit key skills, the title, the requirements section
  const must = new Bucket()
  const keySkills = Array.isArray(h.keySkills) ? h.keySkills : []
  must.add(
    keySkills
      .slice(0, 40)
      .map((name) => oneLine(name))
      .filter((name) => name && name.length <= 60)
      .map(toSkill),
  )
  if (title !== UNTITLED) must.add(findSkills(title))
  must.add(required.skills)
  // no requirements section (or an empty one): everything the text names is required
  const promote = !sawRequired || !must.skills.length
  if (promote) must.add(elsewhere.skills)

  const optional = new Bucket()
  optional.add(nice.skills.filter((s) => !must.has(s)))
  if (!promote) optional.add(elsewhere.skills.filter((s) => !must.has(s)))

  const requiredSkills = must.skills.slice(0, MAX_REQUIRED)
  optional.add(must.skills.slice(MAX_REQUIRED))
  const niceSkills = optional.skills.slice(0, MAX_NICE)

  // level and experience
  const normLines = lines.map((line) => line.norm)
  const levelWord = firstLevel(fold(title), TITLE_LEVEL_RES) ?? levelFromText(lines)
  let years = yearsFromHint(asText(h.experience))
  if (years === null) {
    for (const line of normLines) {
      years = yearsInLine(line)
      if (years !== null) break
    }
  }
  const minYears = years ?? (levelWord === 'Junior' ? 0 : 1)
  const level: Level = levelWord ?? (minYears === 0 ? 'Junior' : minYears >= 5 ? 'Senior' : 'Middle')

  return {
    title,
    category: inferCategory(title === UNTITLED ? '' : title, requiredSkills),
    level,
    team: oneLine(h.company).slice(0, 120) || '—',
    location: oneLine(h.location).slice(0, 120) || '—',
    format: formatOf(asText(h.schedule)) ?? formatOf(clean) ?? 'Офис',
    summary: summarize(prose || anyLine),
    requiredSkills,
    niceSkills,
    minYears,
    requiresHigherEducation,
  }
}

/* ---------- vacancyKey ---------- */

const LEVEL_WORD_RE =
  /(?<![a-zа-я0-9+#])(?:junior|jun|jr|middle|mid|senior|sr|lead|principal|intern|trainee|младш[а-я]{2,3}|старш[а-я]{2,3}|ведущ[а-я]{2,3}|стажер[а-я]{0,2}|джун|джуниор|мидл|миддл|сеньор|синьор)(?![a-zа-я0-9+#])/g

/**
 * Normalised title for grouping identical requests in the statistics:
 * «Senior 1С-разработчик (Москва)» and «1c разработчик» give the same key.
 */
export function vacancyKey(title: string): string {
  return fold(asText(title).slice(0, 300))
    .replace(/\([^()]*\)/g, ' ')
    .replace(/(?<![a-zа-я0-9])1c(?![a-zа-я0-9])/g, '1с')
    .replace(/[^a-zа-я0-9+#]+/g, ' ')
    .replace(LEVEL_WORD_RE, ' ')
    .replace(/(?<![a-zа-я0-9+#])[+#]+(?![a-zа-я0-9])/g, ' ')
    .replace(/ +/g, ' ')
    .trim()
}
