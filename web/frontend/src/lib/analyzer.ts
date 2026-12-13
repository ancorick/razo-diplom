/**
 * Client-side stand-in for the AI analysis (phase 1).
 *
 * A deterministic heuristic scorer over the real text of the resume and the
 * cover letter. Phase 2 replaces it with an LLM call behind the same
 * `analyzeResume` signature in `src/api`, so pages never change.
 */
import { localized, plural, t, yearsText } from '../i18n'
import type {
  Analysis,
  Band,
  Criterion,
  Recommendation,
  Skill,
  Vacancy,
} from '../types'

export const WEIGHTS = {
  required: 40,
  nice: 15,
  experience: 20,
  education: 10,
  structure: 5,
  letter: 10,
} as const

/**
 * Weights when there is no cover letter by design (HR batch screening, the
 * talent base): the letter's share is spread over the other criteria.
 */
export const WEIGHTS_NO_LETTER = {
  required: 45,
  nice: 15,
  experience: 22,
  education: 11,
  structure: 7,
  letter: 0,
} as const

export interface AnalyzeOptions {
  /** false = resumes only: no letter criterion, no letter advice */
  letter?: boolean
}

/** Hard cap so a pasted or extracted wall of text can never freeze the tab. */
export const MAX_TEXT_CHARS = 60_000

export function normalize(text: string): string {
  return text.toLowerCase().replace(/ё/g, 'е').replace(/\s+/g, ' ')
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/** Word-boundary aware search that also works for "c#", "node.js", "ci/cd". */
export function aliasRegExp(alias: string, flags = 'i'): RegExp {
  const term = alias.toLowerCase().replace(/ё/g, 'е')
  return new RegExp(`(?<![a-zа-я0-9])${escapeRegExp(term)}(?![a-zа-я0-9])`, flags)
}

export function hasSkill(normalizedText: string, skill: Skill): boolean {
  return skill.aliases.some((alias) => aliasRegExp(alias).test(normalizedText))
}

const MONTHS: Record<string, number> = {
  янв: 0, фев: 1, мар: 2, апр: 3, мая: 4, май: 4, июн: 5, июл: 6, авг: 7, сен: 8, окт: 9, ноя: 10, дек: 11,
  jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11,
}

const PRESENT = '(?:н\\.?\\s?в\\.?|настоящее время|по настоящее время|наст\\.? вр\\.?|сейчас|present|now|текущее время)'
// Only real month stems, so «Москва 2020 — 2022» still reads as bare years.
const MONTH_WORD = '(?:(?:янв|фев|мар|апр|ма[йя]|июн|июл|авг|сен|окт|ноя|дек|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[а-яa-z]*\\.?)'
const DATE = `(?:(\\d{1,2})[./](\\d{4})|(${MONTH_WORD})\\s(\\d{4})|(\\d{4}))`

/** Month index (year*12+month). End dates are exclusive, so a range counts its last month. */
function toMonthIndex(m: RegExpExecArray, offset: number, now: Date, isEnd: boolean): number {
  const numMonth = m[offset]
  const numYear = m[offset + 1]
  const wordMonth = m[offset + 2]
  const wordYear = m[offset + 3]
  const bareYear = m[offset + 4]
  const endShift = isEnd ? 1 : 0
  if (numYear) return Number(numYear) * 12 + Math.min(11, Math.max(0, Number(numMonth) - 1)) + endShift
  if (wordYear) return Number(wordYear) * 12 + (MONTHS[wordMonth.slice(0, 3)] ?? 0) + endShift
  if (bareYear) return Number(bareYear) * 12 + (isEnd ? 12 : 0)
  return now.getFullYear() * 12 + now.getMonth() + endShift
}

/**
 * Detects total years of experience: explicit statements ("опыт 4 года",
 * "5+ years") and the union of date ranges ("03.2020 — н.в.").
 */
export function detectYears(text: string, now = new Date()): number | null {
  // keep line breaks: study periods are recognised by their line
  const t = text.slice(0, MAX_TEXT_CHARS).toLowerCase().replace(/ё/g, 'е').replace(/[ \t\u00a0]+/g, ' ')
  let explicit: number | null = null

  // (?<![\d.,]) stops «с 2018 года опыт» from reading as «18 лет опыта»
  const explicitPatterns = [
    /опыт[а-я ]{0,30}?(?:более|от|свыше|около|больше)?\s?(?<![\d.,])(\d{1,2}(?:[.,]\d)?)\+?\s?(?:год|года|лет)(?![а-я])/g,
    /(?<![\d.,])(\d{1,2}(?:[.,]\d)?)\+?\s?(?:год|года|лет)\s(?:коммерческого\s)?опыт/g,
    /(?<![\d.,])(\d{1,2})\+?\s?years?(?:\sof)?\s(?:commercial\s)?experience/g,
  ]
  for (const re of explicitPatterns) {
    for (const m of t.matchAll(re)) {
      const v = Number(m[1].replace(',', '.'))
      if (v > 0 && v < 50) explicit = Math.max(explicit ?? 0, v)
    }
  }

  const rangeRe = new RegExp(`${DATE}\\s?(?:-|–|—|по|to)\\s?(?:${DATE}|${PRESENT})`, 'g')
  const intervals: Array<[number, number]> = []
  const nowIndex = now.getFullYear() * 12 + now.getMonth()
  for (const m of t.matchAll(rangeRe)) {
    const exec = m as unknown as RegExpExecArray
    const at = m.index ?? 0
    const lineStart = t.lastIndexOf('\n', at) + 1
    const lineEndRaw = t.indexOf('\n', at + m[0].length)
    const line = t.slice(lineStart, lineEndRaw === -1 ? undefined : lineEndRaw)
    if (includesAny(line, STUDY_WORDS)) continue
    const start = toMonthIndex(exec, 1, now, false)
    const hasEnd = exec[6] || exec[7] || exec[8] || exec[9] || exec[10]
    const end = Math.min(hasEnd ? toMonthIndex(exec, 6, now, true) : nowIndex + 1, nowIndex + 1)
    if (start / 12 < 1975 || start > nowIndex || end <= start) continue
    intervals.push([start, end])
  }

  let rangeYears: number | null = null
  if (intervals.length) {
    intervals.sort((a, b) => a[0] - b[0])
    let total = 0
    let [curStart, curEnd] = intervals[0]
    for (const [s, e] of intervals.slice(1)) {
      if (s <= curEnd) curEnd = Math.max(curEnd, e)
      else {
        total += curEnd - curStart
        ;[curStart, curEnd] = [s, e]
      }
    }
    total += curEnd - curStart
    rangeYears = Math.round((total / 12) * 10) / 10
  }

  if (explicit === null && rangeYears === null) return null
  return Math.max(explicit ?? 0, rangeYears ?? 0)
}

const STUDY_WORDS = ['университет', 'институт', 'вуз', 'академия', 'колледж', 'техникум', 'бакалавр', 'магистр', 'аспирант', 'школа', 'факультет', 'university', 'college', 'bachelor', 'master']

const HIGHER_ED = ['высшее', 'бакалавр', 'магистр', 'специалитет', 'университет', 'институт', 'вуз', 'академия', 'bachelor', 'master', 'university']
const COURSES = ['course', 'bootcamp', 'certificate', 'курсы', 'курс ', 'сертификат', 'практикум', 'stepik', 'coursera', 'udemy', 'skillbox', 'нетология', 'otus', 'школа']

function includesAny(t: string, words: string[]): boolean {
  return words.some((w) => t.includes(w))
}

// bounded + anchored at a token start: linear time even on a 60k-char token
const EMAIL_RE = /(?<![a-z0-9._%+-])[a-z0-9._%+-]{1,64}@[a-z0-9-]{1,63}(?:\.[a-z0-9-]{1,63}){0,4}\.[a-z]{2,24}/i
const PHONE_RE = /(?:\+7|8)[\s(-]*\d{3}[\s)-]*\d{3}[\s-]*\d{2}[\s-]*\d{2}|\+374[\s(-]*\d{2}[\s)-]*\d{3}[\s-]*\d{3}/
const ACHIEVEMENT_RE = /\d+\s?(?:%|процент|раз(?![а-я])|x(?![a-z])|×|тыс|млн|k(?![a-z]))|(?:увеличил|сократил|ускорил|снизил|повысил|внедрил|оптимизировал|increased|reduced|cut|improved|boosted|launched|optimi[sz]ed)/i

export function bandOf(score: number): Band {
  if (score >= 80) return 'high'
  if (score >= 60) return 'good'
  if (score >= 40) return 'partial'
  return 'low'
}

/** Band names in the interface language. */
export const BAND_LABEL: Record<Band, string> = localized(() => ({
  high: t('Высокое соответствие'),
  good: t('Хорошее соответствие'),
  partial: t('Частичное соответствие'),
  low: t('Низкое соответствие'),
}))

export function extractEmail(text: string): string | null {
  return text.match(EMAIL_RE)?.[0] ?? null
}

/** First line that looks like "Фамилия Имя [Отчество]". */
export function guessName(text: string): string | null {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).slice(0, 6)
  for (const line of lines) {
    if (/^[А-ЯЁ][а-яё]+(?:-[А-ЯЁ][а-яё]+)?(?:\s[А-ЯЁ][а-яё]+){1,2}$/.test(line)) return line
    if (/^[A-Z][a-z]+(?:-[A-Z][a-z]+)?(?:\s[A-Z][a-z]+){1,2}$/.test(line)) return line
  }
  return null
}

/* The analysis text is generated in Russian (it is stored and translated on display), so the
   analyzer keeps its own Russian plural and year forms; the interface uses the i18n versions. */
export { plural }

function pluralRu(n: number, one: string, few: string, many: string): string {
  const mod10 = n % 10
  const mod100 = n % 100
  if (mod10 === 1 && mod100 !== 11) return one
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few
  return many
}

/** Genitive form used after «около» / «от»: «около 1 года», «от 3 лет», «около 2,5 года». */
function yearsRu(years: number): string {
  const rounded = Math.round(years * 10) / 10
  const whole = Math.floor(rounded)
  if (rounded !== whole) return `${String(rounded).replace('.', ',')} года`
  return `${whole} ${whole % 10 === 1 && whole % 100 !== 11 ? 'года' : 'лет'}`
}

/** Years for the interface: "1 года" / "3 years" / "3 տարի" */
export const yearsGenitive = yearsText

/** "без опыта" / "опыт от 1 года" / "опыт от 3 лет", in the interface language */
export function experienceRequirement(minYears: number): string {
  if (minYears <= 0) return t('без опыта')
  return t('опыт от {years}', { years: yearsText(minYears) })
}

export function analyzeResume(
  vacancy: Vacancy,
  resumeText: string,
  coverLetter: string,
  now = new Date(),
  options: AnalyzeOptions = {},
): Analysis {
  const withLetter = options.letter !== false
  const W = withLetter ? WEIGHTS : WEIGHTS_NO_LETTER
  resumeText = resumeText.slice(0, MAX_TEXT_CHARS)
  coverLetter = withLetter ? coverLetter.slice(0, MAX_TEXT_CHARS) : ''
  const resume = normalize(resumeText)
  const letter = normalize(coverLetter)
  const both = `${resume} ${letter}`

  // 1. Required skills (resume and letter both count)
  const matchedRequired = vacancy.requiredSkills.filter((s) => hasSkill(both, s)).map((s) => s.name)
  const missingRequired = vacancy.requiredSkills.filter((s) => !hasSkill(both, s)).map((s) => s.name)
  const requiredScore = vacancy.requiredSkills.length
    ? Math.round((matchedRequired.length / vacancy.requiredSkills.length) * 100)
    : 100

  // 2. Nice-to-have skills
  const matchedNice = vacancy.niceSkills.filter((s) => hasSkill(both, s)).map((s) => s.name)
  const missingNice = vacancy.niceSkills.filter((s) => !hasSkill(both, s)).map((s) => s.name)
  const niceScore = vacancy.niceSkills.length
    ? Math.round((matchedNice.length / vacancy.niceSkills.length) * 100)
    : 100

  // 3. Experience
  const years = detectYears(resumeText, now)
  let experienceScore: number
  let experienceDetail: string
  if (years === null) {
    experienceScore = vacancy.minYears === 0 ? 70 : 35
    experienceDetail = 'Не удалось определить стаж: нет периодов работы с датами'
  } else if (vacancy.minYears === 0 || years >= vacancy.minYears) {
    experienceScore = 100
    experienceDetail = `Найдено около ${yearsRu(years)} опыта${vacancy.minYears ? `, требуется от ${yearsRu(vacancy.minYears)}` : ''}`
  } else {
    experienceScore = Math.max(20, Math.round((years / vacancy.minYears) * 100))
    experienceDetail = `Найдено около ${yearsRu(years)}, требуется от ${yearsRu(vacancy.minYears)}`
  }

  // 4. Education
  const higher = includesAny(resume, HIGHER_ED)
  const courses = includesAny(resume, COURSES)
  let educationScore: number
  let educationDetail: string
  if (higher) {
    educationScore = courses ? 100 : 90
    educationDetail = courses ? 'Высшее образование и дополнительные курсы' : 'Указано высшее образование'
  } else if (courses) {
    educationScore = vacancy.requiresHigherEducation ? 50 : 80
    educationDetail = 'Указаны курсы, высшее образование не найдено'
  } else {
    educationScore = vacancy.requiresHigherEducation ? 10 : 50
    educationDetail = 'Образование не указано'
  }

  // 5. Structure
  const hasEmail = EMAIL_RE.test(resumeText)
  const hasPhone = PHONE_RE.test(resumeText)
  const hasExperienceSection = /опыт|experience/.test(resume)
  const hasSkillsSection = /навыки|стек|технологии|skills/.test(resume)
  const hasAchievements = ACHIEVEMENT_RE.test(resume)
  const wordCount = resume.split(' ').filter(Boolean).length
  const goodLength = wordCount >= 120 && wordCount <= 1400
  const structureParts = [hasEmail || hasPhone, hasExperienceSection, hasSkillsSection, hasAchievements, goodLength]
  const structureScore = Math.round((structureParts.filter(Boolean).length / structureParts.length) * 100)
  const structureMissing: string[] = []
  if (!(hasEmail || hasPhone)) structureMissing.push('контакты')
  if (!hasExperienceSection) structureMissing.push('раздел «Опыт»')
  if (!hasSkillsSection) structureMissing.push('раздел «Навыки»')
  if (!hasAchievements) structureMissing.push('измеримые результаты')
  if (!goodLength) structureMissing.push(wordCount < 120 ? 'объём (слишком коротко)' : 'объём (слишком длинно)')

  // 6. Cover letter
  const letterChars = coverLetter.trim().length
  const titleWords = normalize(vacancy.title).split(' ').filter((w) => w.length > 3)
  const mentionsRole = titleWords.some((w) => letter.includes(w))
  const letterSkills = vacancy.requiredSkills.filter((s) => hasSkill(letter, s)).length
  let letterScore = 0
  if (letterChars > 0) {
    letterScore = letterChars < 200 ? 30 : letterChars < 500 ? 60 : 75
    if (mentionsRole) letterScore += 10
    if (letterSkills >= 2) letterScore += 15
    if (letterChars > 2500) letterScore -= 15
    letterScore = Math.max(0, Math.min(100, letterScore))
  }
  const letterDetail =
    letterChars === 0
      ? 'Сопроводительное письмо не добавлено'
      : `${letterChars} ${pluralRu(letterChars, 'символ', 'символа', 'символов')}${mentionsRole ? ', упомянута вакансия' : ''}${letterSkills ? `, навыков из требований: ${letterSkills}` : ''}`

  const criteria: Criterion[] = [
    {
      key: 'required',
      label: 'Ключевые навыки',
      weight: W.required,
      score: requiredScore,
      detail: `${matchedRequired.length} из ${vacancy.requiredSkills.length} обязательных навыков`,
    },
    {
      key: 'nice',
      label: 'Дополнительные навыки',
      weight: W.nice,
      score: niceScore,
      detail: `${matchedNice.length} из ${vacancy.niceSkills.length} желательных навыков`,
    },
    { key: 'experience', label: 'Опыт работы', weight: W.experience, score: experienceScore, detail: experienceDetail },
    { key: 'education', label: 'Образование', weight: W.education, score: educationScore, detail: educationDetail },
    {
      key: 'structure',
      label: 'Структура резюме',
      weight: W.structure,
      score: structureScore,
      detail: structureMissing.length ? `Не хватает: ${structureMissing.join(', ')}` : 'Все основные разделы на месте',
    },
    { key: 'letter', label: 'Сопроводительное письмо', weight: W.letter, score: letterScore, detail: letterDetail },
  ]
  if (!withLetter) criteria.pop()

  const score = Math.round(criteria.reduce((sum, c) => sum + (c.weight * c.score) / 100, 0))

  // Recommendations, most valuable first
  const recs: Recommendation[] = []
  const perRequired = vacancy.requiredSkills.length ? W.required / vacancy.requiredSkills.length : 0
  if (missingRequired.length) {
    recs.push({
      id: 'required',
      priority: 'high',
      target: 'resume',
      title: `Добавьте обязательные навыки: ${missingRequired.join(', ')}`,
      text: 'Если у вас есть такой опыт, назовите технологию прямо и опишите, где применяли: проект, задача, результат. Работодатель ищет эти слова в первую очередь.',
      gain: Math.round(perRequired * missingRequired.length),
    })
  }
  if (years === null && vacancy.minYears > 0) {
    recs.push({
      id: 'experience-dates',
      priority: 'high',
      target: 'resume',
      title: 'Укажите периоды работы с датами',
      text: 'Для каждого места работы добавьте даты в формате «03.2021 — н.в.» и должность. Без дат стаж невозможно оценить.',
      gain: Math.round(W.experience * (1 - experienceScore / 100)),
    })
  } else if (years !== null && years < vacancy.minYears) {
    recs.push({
      id: 'experience-gap',
      priority: 'medium',
      target: 'resume',
      title: 'Покажите опыт, которого может не хватать',
      text: `Требуется от ${yearsRu(vacancy.minYears)}. Добавьте стажировки, фриланс, pet-проекты и open source с датами: это тоже практический опыт.`,
      gain: Math.round(W.experience * (1 - experienceScore / 100)),
    })
  }
  if (!withLetter) {
    // resumes only: nothing to advise about a letter
  } else if (letterChars === 0) {
    recs.push({
      id: 'letter-missing',
      priority: 'high',
      target: 'letter',
      title: 'Напишите сопроводительное письмо',
      text: `3–5 предложений: почему вам интересна вакансия «${vacancy.title}», какой похожей задачей вы гордитесь и чем будете полезны команде.`,
      gain: W.letter,
    })
  } else {
    if (letterSkills < 2) {
      const toMention = vacancy.requiredSkills.slice(0, 3).map((s) => s.name).join(', ')
      recs.push({
        id: 'letter-skills',
        priority: 'medium',
        target: 'letter',
        title: 'Упомяните в письме 2–3 ключевых навыка',
        text: `Свяжите свой опыт с требованиями вакансии: например, ${toMention}. Одно предложение с конкретным примером работает лучше списка.`,
        gain: 2,
      })
    }
    if (!mentionsRole) {
      recs.push({
        id: 'letter-role',
        priority: 'low',
        target: 'letter',
        title: 'Назовите вакансию в письме',
        text: `Письмо выглядит универсальным. Упомяните «${vacancy.title}» и то, чем вас привлекла именно эта позиция.`,
        gain: 1,
      })
    }
    if (letterChars < 200) {
      recs.push({
        id: 'letter-short',
        priority: 'medium',
        target: 'letter',
        title: 'Сделайте письмо подробнее',
        text: 'Сейчас письмо слишком короткое. Оптимально 500–1500 символов: мотивация, релевантный опыт, готовность к собеседованию.',
        gain: 4,
      })
    }
  }
  if (!hasAchievements) {
    recs.push({
      id: 'achievements',
      priority: 'medium',
      target: 'resume',
      title: 'Добавьте измеримые результаты',
      text: 'Вместо «занимался оптимизацией» напишите «ускорил загрузку страницы на 40%». Цифры делают опыт проверяемым.',
      gain: 1,
    })
  }
  if (!(hasEmail || hasPhone)) {
    recs.push({
      id: 'contacts',
      priority: 'medium',
      target: 'resume',
      title: 'Добавьте контакты',
      text: 'Укажите email и телефон в начале резюме, чтобы рекрутер мог быстро связаться с вами.',
      gain: 1,
    })
  }
  if (!higher && !courses) {
    recs.push({
      id: 'education',
      priority: vacancy.requiresHigherEducation ? 'high' : 'low',
      target: 'resume',
      title: 'Укажите образование или курсы',
      text: 'Добавьте учебное заведение, специальность и год окончания, а также профильные курсы и сертификаты.',
      gain: Math.round(W.education * (1 - educationScore / 100)),
    })
  }
  if (missingNice.length) {
    recs.push({
      id: 'nice',
      priority: 'low',
      target: 'resume',
      title: `Будет плюсом: ${missingNice.join(', ')}`,
      text: 'Эти навыки не обязательны, но выделят вас среди других кандидатов. Укажите их, если есть хотя бы учебный опыт.',
      gain: Math.round((W.nice * missingNice.length) / Math.max(1, vacancy.niceSkills.length)),
    })
  }
  if (wordCount < 120) {
    recs.push({
      id: 'too-short',
      priority: 'medium',
      target: 'resume',
      title: 'Резюме слишком короткое',
      text: 'Опишите 2–3 последних места работы: задачи, стек, результаты. Оптимальный объём — одна-две страницы.',
      gain: 1,
    })
  }
  const order = { high: 0, medium: 1, low: 2 }
  recs.sort((a, b) => order[a.priority] - order[b.priority] || b.gain - a.gain)

  // Strengths and risks for HR
  const strengths: string[] = []
  const risks: string[] = []
  if (matchedRequired.length) {
    strengths.push(`Покрывает ${matchedRequired.length} из ${vacancy.requiredSkills.length} ключевых навыков`)
  }
  if (years !== null && years >= vacancy.minYears && vacancy.minYears > 0) {
    strengths.push(`Опыт около ${yearsRu(years)} при требовании от ${yearsRu(vacancy.minYears)}`)
  }
  if (matchedNice.length) strengths.push(`Дополнительно: ${matchedNice.join(', ')}`)
  if (hasAchievements) strengths.push('Есть измеримые результаты в описании опыта')
  if (letterScore >= 75) strengths.push('Подробное, адресное сопроводительное письмо')
  if (missingRequired.length) risks.push(`Не найдены навыки: ${missingRequired.join(', ')}`)
  if (years === null) risks.push('Стаж не определён: нет дат работы')
  else if (years < vacancy.minYears) risks.push(`Опыт меньше требуемого: около ${yearsRu(years)} при требовании от ${yearsRu(vacancy.minYears)}`)
  if (withLetter && letterChars === 0) risks.push('Нет сопроводительного письма')
  if (vacancy.requiresHigherEducation && !higher) risks.push('Не указано высшее образование')

  return {
    score,
    band: bandOf(score),
    criteria,
    matchedRequired,
    missingRequired,
    matchedNice,
    missingNice,
    yearsDetected: years,
    recommendations: recs,
    strengths,
    risks,
    analyzedAt: now.toISOString(),
  }
}

/** Every alias of every vacancy skill found in the text, for highlighting. */
export function skillTermsFor(vacancy: Vacancy): string[] {
  return [...vacancy.requiredSkills, ...vacancy.niceSkills].flatMap((s) => s.aliases)
}
