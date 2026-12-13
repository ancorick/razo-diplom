import { describe, expect, it } from 'vitest'
import { SAMPLE_RESUME } from '../data/seed'
import { DEMO_VACANCIES } from '../data/vacancies'
import type { Check } from '../types'
import { analyzeResume, WEIGHTS_NO_LETTER } from './analyzer'
import { usageStats } from './stats'

const NOW = new Date('2026-12-13T12:00:00')
const [first, second] = DEMO_VACANCIES

function check(partial: Partial<Check>): Check {
  return {
    id: Math.random().toString(36).slice(2),
    at: NOW.toISOString(),
    source: 'catalog',
    vacancyId: first.id,
    title: first.title,
    category: first.category,
    score: 50,
    submitted: false,
    demo: false,
    ...partial,
  }
}

describe('usageStats', () => {
  it('is empty and safe without checks', () => {
    const s = usageStats([], DEMO_VACANCIES, NOW)
    expect(s.total).toBe(0)
    expect(s.conversion).toBe(0)
    expect(s.outsideShare).toBe(0)
    expect(s.popular).toEqual([])
    expect(s.outside).toEqual([])
    expect(s.perDay).toHaveLength(14)
  })

  it('ranks catalogue vacancies by number of checks', () => {
    const checks = [
      check({ vacancyId: second.id, title: second.title, score: 80, submitted: true }),
      check({ vacancyId: second.id, title: second.title, score: 60 }),
      check({ score: 40 }),
    ]
    const s = usageStats(checks, DEMO_VACANCIES, NOW)
    expect(s.popular.map((p) => p.vacancyId)).toEqual([second.id, first.id])
    expect(s.popular[0]).toMatchObject({ checks: 2, submitted: 1, avgScore: 70 })
    expect(s.conversion).toBe(33)
  })

  it('groups outside requests by normalized title and keeps the latest draft', () => {
    const draft = { ...first, title: '1С-разработчик' }
    const checks = [
      check({ source: 'url', vacancyId: null, title: '1С-разработчик', at: '2026-12-10T10:00:00Z' }),
      check({ source: 'text', vacancyId: null, title: '1с-Разработчик ', at: '2026-12-12T10:00:00Z', draft }),
      check({ source: 'url', vacancyId: null, title: 'Rust-разработчик' }),
    ]
    const s = usageStats(checks, DEMO_VACANCIES, NOW)
    expect(s.outside).toHaveLength(2)
    expect(s.outside[0]).toMatchObject({ checks: 2, lastAt: '2026-12-12T10:00:00Z' })
    expect(s.outside[0].draft?.title).toBe('1С-разработчик')
    expect(s.outside[0].sources.sort()).toEqual(['text', 'url'])
    expect(s.bySource).toEqual({ catalog: 0, url: 2, text: 1 })
    expect(s.outsideShare).toBe(100)
  })

  it('counts checks per day and for the last week', () => {
    const checks = [check({}), check({ at: new Date(NOW.getTime() - 3 * 864e5).toISOString() }), check({ at: '2026-11-01T10:00:00Z' })]
    const s = usageStats(checks, DEMO_VACANCIES, NOW)
    expect(s.lastWeek).toBe(2)
    expect(s.perDay.at(-1)?.count).toBe(1)
    expect(s.perDay.reduce((n, d) => n + d.count, 0)).toBe(2)
  })
})

describe('analysis without a cover letter (HR screening)', () => {
  it('drops the letter criterion and redistributes its weight', () => {
    const a = analyzeResume(first, SAMPLE_RESUME, '', NOW, { letter: false })
    expect(a.criteria.some((c) => c.key === 'letter')).toBe(false)
    expect(a.criteria.reduce((n, c) => n + c.weight, 0)).toBe(100)
    expect(Object.values(WEIGHTS_NO_LETTER as Record<string, number>).reduce((n, w) => n + w, 0)).toBe(100)
    expect(a.risks.join(' ')).not.toMatch(/сопроводительн/i)
    expect(a.recommendations.some((r) => /письм/i.test(r.title))).toBe(false)
  })
})
