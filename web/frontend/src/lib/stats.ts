/**
 * Usage statistics for the admin panel, computed from the list of checks.
 * Pure functions: the backend will later return the same shapes.
 */
import type { Check, Vacancy, VacancyDraft, VacancySource } from '../types'
import { vacancyKey } from './parseVacancy'

const DAY = 24 * 60 * 60 * 1000

export interface PopularVacancy {
  vacancyId: string
  title: string
  checks: number
  submitted: number
  avgScore: number
}

export interface OutsideRequest {
  key: string
  title: string
  checks: number
  lastAt: string
  avgScore: number
  /** the most recent parsed requirements, ready to become a catalogue vacancy */
  draft: VacancyDraft | null
  sources: VacancySource[]
}

export interface DayCount {
  /** ISO date, local midnight */
  date: string
  count: number
}

export interface UsageStats {
  total: number
  lastWeek: number
  /** share of checks that ended with a submitted application, 0–100 */
  conversion: number
  outsideShare: number
  bySource: Record<VacancySource, number>
  popular: PopularVacancy[]
  outside: OutsideRequest[]
  perDay: DayCount[]
}

const avg = (values: number[]) => (values.length ? Math.round(values.reduce((s, v) => s + v, 0) / values.length) : 0)

export function usageStats(checks: Check[], vacancies: Vacancy[], now = new Date(), days = 14): UsageStats {
  const bySource: Record<VacancySource, number> = { catalog: 0, url: 0, text: 0 }
  const catalog = new Map<string, Check[]>()
  const outside = new Map<string, Check[]>()

  for (const c of checks) {
    bySource[c.source] += 1
    if (c.vacancyId) {
      catalog.set(c.vacancyId, [...(catalog.get(c.vacancyId) ?? []), c])
    } else {
      const key = vacancyKey(c.title)
      outside.set(key, [...(outside.get(key) ?? []), c])
    }
  }

  const popular: PopularVacancy[] = [...catalog.entries()]
    .map(([vacancyId, list]) => ({
      vacancyId,
      // a deleted vacancy keeps the title it had when it was checked
      title: vacancies.find((v) => v.id === vacancyId)?.title ?? list[0].title,
      checks: list.length,
      submitted: list.filter((c) => c.submitted).length,
      avgScore: avg(list.map((c) => c.score)),
    }))
    .sort((a, b) => b.checks - a.checks || a.title.localeCompare(b.title, 'ru'))

  const outsideList: OutsideRequest[] = [...outside.entries()]
    .map(([key, list]) => {
      const sorted = [...list].sort((a, b) => b.at.localeCompare(a.at))
      return {
        key,
        title: sorted[0].title,
        checks: list.length,
        lastAt: sorted[0].at,
        avgScore: avg(list.map((c) => c.score)),
        draft: sorted.find((c) => c.draft)?.draft ?? null,
        sources: Array.from(new Set(list.map((c) => c.source))),
      }
    })
    .sort((a, b) => b.checks - a.checks || b.lastAt.localeCompare(a.lastAt))

  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
  const perDay: DayCount[] = Array.from({ length: days }, (_, i) => {
    const start = today - (days - 1 - i) * DAY
    return {
      date: new Date(start).toISOString(),
      count: checks.filter((c) => {
        const t = new Date(c.at).getTime()
        return t >= start && t < start + DAY
      }).length,
    }
  })

  const total = checks.length
  const outsideCount = bySource.url + bySource.text
  return {
    total,
    lastWeek: checks.filter((c) => now.getTime() - new Date(c.at).getTime() < 7 * DAY).length,
    conversion: total ? Math.round((checks.filter((c) => c.submitted).length / total) * 100) : 0,
    outsideShare: total ? Math.round((outsideCount / total) * 100) : 0,
    bySource,
    popular,
    outside: outsideList,
    perDay,
  }
}
