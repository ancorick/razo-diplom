import { Check, Minus, X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { aliasRegExp, BAND_LABEL, bandOf } from '../lib/analyzer'
import type { Analysis, ApplicationStatus, Band, Criterion } from '../types'
import { Chip } from './ui'
import { t, localized, tr } from '../i18n'

export const BAND_STYLE: Record<Band, { text: string; fill: string; soft: string; wash: string }> = {
  high: { text: 'text-go-ink', fill: 'bg-go', soft: 'bg-go-soft', wash: 'bg-go/25' },
  good: { text: 'text-primary-ink', fill: 'bg-primary', soft: 'bg-primary-soft', wash: 'bg-primary/25' },
  partial: { text: 'text-warn-ink', fill: 'bg-warn', soft: 'bg-warn-soft', wash: 'bg-warn/30' },
  low: { text: 'text-bad-ink', fill: 'bg-bad', soft: 'bg-bad-soft', wash: 'bg-bad/25' },
}

const ZONES: Array<{ band: Band; from: number; to: number; short: string }> = localized(() => ([
  { band: 'low', from: 0, to: 40, short: t("Низкое") },
  { band: 'partial', from: 40, to: 60, short: t("Частичное") },
  { band: 'good', from: 60, to: 80, short: t("Хорошее") },
  { band: 'high', from: 80, to: 100, short: t("Высокое") },
]))

function prefersReducedMotion() {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/** Counts up to `value` once; renders the final value immediately under reduced motion. */
export function useCountUp(value: number, duration = 900) {
  const [shown, setShown] = useState(() => (prefersReducedMotion() ? value : 0))
  useEffect(() => {
    if (prefersReducedMotion()) {
      setShown(value)
      return
    }
    let raf = 0
    const start = performance.now()
    const tick = (t: number) => {
      const p = Math.min(1, (t - start) / duration)
      const eased = 1 - Math.pow(2, -10 * p)
      setShown(Math.round(value * (p === 1 ? 1 : eased)))
      if (p < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [value, duration])
  return shown
}

/**
 * The signature element: the score on a 0–100 ruler with the four bands
 * marked, so the number always reads against its thresholds.
 */
export function ScoreScale({ score, caption }: { score: number; caption?: string }) {
  const band = bandOf(score)
  const shown = useCountUp(score)
  const [placed, setPlaced] = useState(prefersReducedMotion())
  useEffect(() => {
    const id = requestAnimationFrame(() => setPlaced(true))
    return () => cancelAnimationFrame(id)
  }, [])

  return (
    <figure className="flex flex-col gap-5" aria-label={t("Оценка соответствия {0} из 100, {1}", { 0: score, 1: BAND_LABEL[band].toLowerCase() })}>
      <div className="flex min-w-0 flex-wrap items-end gap-x-4 gap-y-2">
        <p className="flex items-baseline gap-1 leading-none" aria-hidden="true">
          <span className="tabular text-5xl font-bold tracking-[-0.04em] text-ink sm:text-[4.25rem]">{shown}</span>
          <span className="tabular text-xl font-medium text-ink-3">/100</span>
        </p>
        <div className="min-w-0 pb-2">
          <p aria-hidden="true" className={`text-base font-semibold ${BAND_STYLE[band].text}`}>{BAND_LABEL[band]}</p>
          {caption && <p className="text-sm text-ink-2">{caption}</p>}
        </div>
      </div>

      {/* outer clip keeps the translated marker layer from widening the page */}
      <div aria-hidden="true" className="-mx-2 overflow-x-clip px-2">
        <div className="relative pt-3">
          <div className="flex h-3 gap-1 overflow-hidden rounded-full">
            {ZONES.map((z) => (
              <div
                key={z.band}
                className={`${z.band === band ? BAND_STYLE[z.band].fill : BAND_STYLE[z.band].soft} transition-colors duration-500`}
                style={{ width: `${z.to - z.from}%` }}
              />
            ))}
          </div>
          {/* marker: full-width layer translated by score%, needle at its left edge */}
          <div
            className="pointer-events-none absolute inset-x-0 top-0 h-full transition-transform duration-[900ms] ease-[var(--ease-out-expo)]"
            style={{ transform: `translateX(${placed ? score : 0}%)` }}
          >
            <div className="absolute top-0 -ml-[7px] h-0 w-0 border-x-[7px] border-t-[9px] border-x-transparent border-t-ink" />
          </div>
        </div>
        {/* threshold ticks sit exactly under the zone borders */}
        <div className="relative mt-1.5 h-4 text-xs text-ink-2">
          {[0, 40, 60, 80, 100].map((t) => (
            <span
              key={t}
              className={`tabular absolute top-0 ${t === 0 ? '' : t === 100 ? '-translate-x-full' : '-translate-x-1/2'}`}
              style={{ left: `${t}%` }}
            >
              {t}
            </span>
          ))}
        </div>
      </div>
    </figure>
  )
}

/** Compact score for tables and lists. */
export function ScoreInline({ score }: { score: number }) {
  const band = bandOf(score)
  return (
    <div className="flex min-w-[9.5rem] items-center gap-3">
      <span className="tabular w-8 text-right text-lg font-semibold text-ink">{score}</span>
      <div className="flex flex-1 flex-col gap-1">
        <div className="relative h-2.5 w-full rounded-full bg-panel" aria-hidden="true">
          <div className={`h-full rounded-full ${BAND_STYLE[band].wash}`} style={{ width: `${Math.max(score, 6)}%` }} />
          {/* dots at the same 40 / 60 / 80 thresholds as the full ruler */}
          {[40, 60, 80].map((t) => (
            <span key={t} className="absolute top-1/2 size-1 -translate-x-1/2 -translate-y-1/2 rounded-full bg-ink-3/60" style={{ left: `${t}%` }} />
          ))}
          {/* the score itself: a solid dot at the end of the wash */}
          <span
            className={`absolute top-1/2 size-2.5 -translate-y-1/2 rounded-full ${BAND_STYLE[band].fill}`}
            style={{ left: `calc(${Math.max(score, 6)}% - 0.625rem)` }}
          />
        </div>
        <span className={`text-xs font-medium ${BAND_STYLE[band].text}`}>{BAND_LABEL[band].replace(t(" соответствие"), '')}</span>
      </div>
    </div>
  )
}

export function CriteriaList({ criteria }: { criteria: Criterion[] }) {
  return (
    <ul className="flex flex-col divide-y divide-line">
      {criteria.map((c, i) => {
        const band = bandOf(c.score)
        const points = Math.round((c.weight * c.score) / 100)
        return (
          <li key={c.key} className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1.5 py-3 first:pt-0 last:pb-0">
            <div className="flex flex-wrap items-baseline gap-x-2">
              <span className="font-medium text-ink">{tr(c.label)}</span>
              <span className="text-xs text-ink-2">{t("вес")} {c.weight}%</span>
            </div>
            <span className="tabular text-right text-sm text-ink-2">
              <span className="font-semibold text-ink">{points}</span> {t("из")} {c.weight}
            </span>
            <div className="col-span-2 h-2 overflow-hidden rounded-full bg-panel" aria-hidden="true">
              <div
                className={`rise-bar h-full origin-left rounded-full ${BAND_STYLE[band].fill}`}
                style={{ width: `${c.score}%`, animationDelay: `${120 + i * 50}ms` }}
              />
            </div>
            <p className="col-span-2 text-sm text-ink-2">{tr(c.detail)}</p>
          </li>
        )
      })}
    </ul>
  )
}

export function SkillGroups({ analysis, headingLevel = 4 }: { analysis: Analysis; headingLevel?: 3 | 4 }) {
  const H = headingLevel === 3 ? 'h3' : 'h4'
  const groups = [
    { title: t("Найдены в резюме"), items: [...analysis.matchedRequired, ...analysis.matchedNice], tone: 'go' as const, icon: <Check className="size-3.5" aria-hidden="true" /> },
    { title: t("Обязательные, не найдены"), items: analysis.missingRequired, tone: 'bad' as const, icon: <X className="size-3.5" aria-hidden="true" /> },
    { title: t("Желательные, не найдены"), items: analysis.missingNice, tone: 'neutral' as const, icon: <Minus className="size-3.5" aria-hidden="true" /> },
  ].filter((g) => g.items.length)

  return (
    <div className="flex flex-col gap-4">
      {groups.map((g) => (
        <div key={g.title}>
          <H className="mb-2 text-sm font-medium text-ink-2">
            {g.title} <span className="tabular">· {g.items.length}</span>
          </H>
          <ul className="flex flex-wrap gap-1.5">
            {g.items.map((s) => (
              <li key={s}>
                <Chip tone={g.tone} icon={g.icon}>
                  {tr(s)}
                </Chip>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  )
}

export const STATUS_LABEL: Record<ApplicationStatus, string> = localized(() => ({
  new: t("Новый"),
  review: t("На рассмотрении"),
  invited: t("Приглашён"),
  rejected: t("Отказ"),
}))

export function StatusBadge({ status }: { status: ApplicationStatus }) {
  const tones: Record<ApplicationStatus, string> = {
    new: 'bg-primary-soft text-primary-ink',
    review: 'bg-warn-soft text-warn-ink',
    invited: 'bg-go-soft text-go-ink',
    rejected: 'bg-panel text-ink-2',
  }
  const dots: Record<ApplicationStatus, string> = {
    new: 'bg-primary',
    review: 'bg-warn',
    invited: 'bg-go',
    rejected: 'bg-ink-3',
  }
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-sm font-medium ${tones[status]}`}>
      <span className={`size-1.5 rounded-full ${dots[status]}`} aria-hidden="true" />
      {STATUS_LABEL[status]}
    </span>
  )
}

/** Renders text with every vacancy skill term marked. */
export function HighlightedText({ text, terms }: { text: string; terms: string[] }) {
  const parts = useMemo(() => {
    const sorted = Array.from(new Set(terms)).sort((a, b) => b.length - a.length)
    if (!sorted.length || !text) return [text]
    const source = sorted.map((t) => aliasRegExp(t).source).join('|')
    const re = new RegExp(source, 'gi')
    const out: Array<string | { m: string }> = []
    let last = 0
    for (const m of text.replace(/ё/g, 'е').replace(/Ё/g, 'Е').matchAll(re)) {
      const idx = m.index ?? 0
      if (idx > last) out.push(text.slice(last, idx))
      out.push({ m: text.slice(idx, idx + m[0].length) })
      last = idx + m[0].length
    }
    if (last < text.length) out.push(text.slice(last))
    return out
  }, [text, terms])

  return (
    <div className="whitespace-pre-wrap break-words text-[0.9375rem] leading-relaxed text-ink">
      {parts.map((p, i) =>
        typeof p === 'string' ? (
          p
        ) : (
          <mark key={i} className="hl-match">
            {p.m}
          </mark>
        ),
      )}
    </div>
  )
}
