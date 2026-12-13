import { describe, expect, it } from 'vitest'
import { buildDemoApplications, SAMPLE_LETTER, SAMPLE_RESUME } from '../data/seed'
import { DEMO_VACANCIES } from '../data/vacancies'
import {
  analyzeResume,
  bandOf,
  detectYears,
  experienceRequirement,
  extractEmail,
  guessName,
  hasSkill,
  normalize,
  WEIGHTS,
  yearsGenitive,
} from './analyzer'

const NOW = new Date('2026-12-13T12:00:00Z')
const frontend = DEMO_VACANCIES.find((v) => v.id === 'v-frontend')!

describe('skill matching', () => {
  const ts = frontend.requiredSkills.find((s) => s.name === 'TypeScript')!
  const css = frontend.requiredSkills.find((s) => s.name === 'CSS')!

  it('matches whole words and aliases', () => {
    expect(hasSkill(normalize('Стек: React, TypeScript'), ts)).toBe(true)
    expect(hasSkill(normalize('пишу на ts каждый день'), ts)).toBe(true)
    expect(hasSkill(normalize('SCSS и БЭМ'), css)).toBe(true)
  })

  it('does not match inside other words', () => {
    expect(hasSkill(normalize('tsunami, posts'), ts)).toBe(false)
  })

  it('handles punctuation-heavy names', () => {
    const backend = DEMO_VACANCIES.find((v) => v.id === 'v-devops')!
    const cicd = backend.requiredSkills.find((s) => s.name === 'CI/CD')!
    expect(hasSkill(normalize('настраивал CI/CD в GitLab'), cicd)).toBe(true)
  })
})

describe('detectYears', () => {
  it('reads explicit statements', () => {
    expect(detectYears('Опыт работы более 4 лет в разработке', NOW)).toBe(4)
    expect(detectYears('5+ years of commercial experience', NOW)).toBe(5)
  })

  it('merges overlapping date ranges up to now', () => {
    const text = '03.2022 — н.в. Компания А\n07.2020 — 02.2022 Компания Б\n01.2021 — 06.2021 подработка'
    // 07.2020 → 12.2026 inclusive, no gaps = 78 months
    expect(detectYears(text, NOW)).toBe(6.5)
  })

  it('counts bare-year ranges as whole years', () => {
    expect(detectYears('2018 — 2020 Компания', NOW)).toBe(3)
  })

  it('does not read a calendar year as years of experience', () => {
    expect(detectYears('С 2018 года опыт в разработке интерфейсов', NOW)).toBeNull()
  })

  it('ignores study periods', () => {
    expect(detectYears('2015 — 2019 Университет ИТМО, бакалавр', NOW)).toBeNull()
  })

  it('ignores ranges whose month word is not a month', () => {
    expect(detectYears('Москва 2020 — 2022', NOW)).toBe(3)
    expect(detectYears('проект 2020 — 2022', NOW)).toBe(3)
  })

  it('returns null when nothing is found', () => {
    expect(detectYears('Люблю программировать', NOW)).toBeNull()
  })
})

describe('russian wording helpers', () => {
  it('uses genitive after «около»/«от»', () => {
    expect(yearsGenitive(1)).toBe('1 года')
    expect(yearsGenitive(3)).toBe('3 лет')
    expect(yearsGenitive(11)).toBe('11 лет')
    expect(yearsGenitive(21)).toBe('21 года')
    expect(yearsGenitive(2.5)).toBe('2,5 года')
  })

  it('formats experience requirement', () => {
    expect(experienceRequirement(0)).toBe('без опыта')
    expect(experienceRequirement(1)).toBe('опыт от 1 года')
    expect(experienceRequirement(5)).toBe('опыт от 5 лет')
  })
})

describe('contacts and name', () => {
  it('extracts email and a full name in Latin or Cyrillic letters', () => {
    expect(extractEmail(SAMPLE_RESUME)).toBe('hayk.melkonyan@example.am')
    expect(guessName(SAMPLE_RESUME)).toBe('Hayk Melkonyan')
    expect(guessName('Егоров Максим Андреевич\nFrontend Developer')).toBe('Егоров Максим Андреевич')
    expect(guessName('frontend developer\nhello')).toBeNull()
  })
})

describe('robustness', () => {
  it('handles a huge single-token input quickly', () => {
    const junk = 'a'.repeat(300_000)
    const t = performance.now()
    analyzeResume(frontend, junk, junk, NOW)
    expect(performance.now() - t).toBeLessThan(1500)
  })

  it('matches skills containing «ё»', () => {
    expect(hasSkill(normalize('Работал в CMS Ёлка три года'), { name: 'Ёлка', aliases: ['ёлка'] })).toBe(true)
  })

  it('«2 разработчика» is not a measurable achievement', () => {
    const a = analyzeResume(frontend, 'Руководил командой из 2 разработчиков. React, опыт', '', NOW)
    expect(a.recommendations.some((r) => r.id === 'achievements')).toBe(true)
  })
})

describe('analyzeResume', () => {
  it('keeps weights summing to 100', () => {
    expect(Object.values(WEIGHTS).reduce((a, b) => a + b, 0)).toBe(100)
  })

  it('scores the sample resume and explains what is missing', () => {
    const a = analyzeResume(frontend, SAMPLE_RESUME, SAMPLE_LETTER, NOW)
    expect(a.score).toBeGreaterThan(0)
    expect(a.score).toBeLessThanOrEqual(100)
    expect(a.band).toBe(bandOf(a.score))
    expect(a.missingRequired).toContain('TypeScript')
    expect(a.missingRequired).toContain('REST API')
    expect(a.matchedRequired).toEqual(expect.arrayContaining(['JavaScript', 'React', 'HTML', 'CSS', 'Git']))
    expect(a.recommendations[0].priority).toBe('high')
    expect(a.recommendations.some((r) => r.title.includes('TypeScript'))).toBe(true)
  })

  it('final score equals the weighted sum of criteria', () => {
    const a = analyzeResume(frontend, SAMPLE_RESUME, SAMPLE_LETTER, NOW)
    const sum = a.criteria.reduce((s, c) => s + (c.weight * c.score) / 100, 0)
    expect(a.score).toBe(Math.round(sum))
  })

  it('adding missing skills and a letter raises the score', () => {
    const before = analyzeResume(frontend, SAMPLE_RESUME, '', NOW)
    const improved = analyzeResume(
      frontend,
      `${SAMPLE_RESUME}\nTypeScript, REST API, Vitest. Ускорил загрузку на 30%.`,
      'Здравствуйте! Откликаюсь на вакансию Frontend-разработчика. Пишу на React и TypeScript, работал с REST API и тестами. '.repeat(4),
      NOW,
    )
    expect(improved.score).toBeGreaterThan(before.score + 15)
  })

  it('an empty letter is flagged as a high-priority fix', () => {
    const a = analyzeResume(frontend, SAMPLE_RESUME, '', NOW)
    expect(a.recommendations.find((r) => r.id === 'letter-missing')?.priority).toBe('high')
    expect(a.risks).toContain('Нет сопроводительного письма')
  })
})

describe('demo data', () => {
  it('produces a spread of scores across all bands', () => {
    const apps = buildDemoApplications(DEMO_VACANCIES, NOW)
    expect(apps.length).toBeGreaterThanOrEqual(12)
    const bands = new Set(apps.map((a) => a.analysis.band))
    expect(bands.size).toBeGreaterThanOrEqual(3)
  })
})
