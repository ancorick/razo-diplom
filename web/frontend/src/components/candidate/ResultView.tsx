import { ArrowLeft, BriefcaseBusiness, FileText, ListChecks, Mail, Sparkles } from 'lucide-react'
import { useEffect, useRef, type ReactNode } from 'react'
import { CriteriaList, ScoreInline, ScoreScale, SkillGroups } from '../score'
import { AiNote, Button, Chip, MetricTile, Panel, SparkDisc, type Tone } from '../ui'
import { plural, yearsGenitive } from '../../lib/analyzer'
import type { VacancySuggestion } from '../../api'
import type { Analysis, Recommendation, Vacancy } from '../../types'
import { t, localized, tr } from '../../i18n'

const PRIORITY: Record<Recommendation['priority'], { label: string; tone: Tone }> = localized(() => ({
  high: { label: t("Важно"), tone: 'bad' },
  medium: { label: t("Желательно"), tone: 'warn' },
  low: { label: t("По возможности"), tone: 'neutral' },
}))

function Recommendations({ items }: { items: Recommendation[] }) {
  if (!items.length) {
    return (
      <p className="rounded-md bg-go-soft px-4 py-3 text-go-ink">
        {t("Резюме и письмо полностью закрывают требования вакансии. Можно отправлять.")}
      </p>
    )
  }
  return (
    <ol className="stagger flex flex-col divide-y divide-line">
      {items.map((r) => (
        <li key={r.id} className="flex gap-3 py-4 first:pt-0 last:pb-0">
          <span className="tile-lilac mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full text-ink" aria-hidden="true">
            {r.target === 'letter' ? <Mail className="size-4" /> : <FileText className="size-4" />}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <Chip tone={PRIORITY[r.priority].tone} dot>
                {PRIORITY[r.priority].label}
              </Chip>
              <span className="text-sm text-ink-2">{r.target === 'letter' ? t("Письмо") : t("Резюме")}</span>
              {r.gain > 0 && <span className="tabular ml-auto text-sm font-semibold text-go-ink">{t("до +")}{r.gain}</span>}
            </div>
            <p className="mt-1.5 font-medium text-ink [overflow-wrap:anywhere]">{tr(r.title)}</p>
            <p className="mt-1 text-sm text-ink-2">{tr(r.text)}</p>
          </div>
        </li>
      ))}
    </ol>
  )
}

interface Props {
  analysis: Analysis
  vacancy: Vacancy
  onEdit: () => void
  /** other catalogue vacancies this resume fits */
  suggestions: VacancySuggestion[]
  onPickSuggestion: (vacancy: Vacancy) => void
  children: ReactNode
}

export function ResultView({ analysis, vacancy, onEdit, suggestions, onPickSuggestion, children }: Props) {
  const headingRef = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    headingRef.current?.focus()
  }, [])

  const requiredTotal = analysis.matchedRequired.length + analysis.missingRequired.length
  const top = analysis.recommendations[0]
  const better = suggestions.filter((s) => s.score > analysis.score)

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 ref={headingRef} tabIndex={-1} className="text-xl font-semibold text-ink outline-none">
          {t("Результат анализа")}
        </h2>
        <Button variant="secondary" size="sm" onClick={onEdit}>
          <ArrowLeft className="size-4" aria-hidden="true" />
          {t("Изменить резюме и письмо")}
        </Button>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <div className="flex flex-col gap-6">
          <Panel className="rise-in flex flex-col gap-5 p-5 sm:p-6" aria-labelledby="score-title">
            <h3 id="score-title" className="sr-only">
              {t("Оценка соответствия")}
            </h3>
            <ScoreScale score={analysis.score} caption={t("для вакансии «{0}»", { 0: vacancy.title })} />
            <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-3">
              <MetricTile
                tone="lilac"
                icon={<ListChecks className="size-5" />}
                value={t("{0} из {1}", { 0: analysis.matchedRequired.length, 1: requiredTotal })}
                label={t("ключевых навыков")}
              />
              <MetricTile
                tone="rose"
                icon={<BriefcaseBusiness className="size-5" />}
                value={analysis.yearsDetected === null ? '—' : yearsGenitive(analysis.yearsDetected)}
                label={analysis.yearsDetected === null ? t("стаж не определён") : t("опыта найдено")}
              />
              <MetricTile
                tone="mint"
                icon={<Sparkles className="size-5" />}
                value={analysis.recommendations.length}
                label={plural(analysis.recommendations.length, 'совет', 'совета', 'советов')}
              />
            </div>
            {top && (
              <AiNote title={tr(top.title)}>
                {top.gain > 0 ? t("Самая полезная правка: до +{0} к оценке.", { 0: top.gain }) : t("Самая полезная правка из списка советов.")}
              </AiNote>
            )}
          </Panel>
          <Panel className="p-5 sm:p-6" aria-labelledby="criteria-title">
            <h3 id="criteria-title" className="mb-4 text-base font-semibold text-ink">
              {t("Разбор по критериям")}
            </h3>
            <CriteriaList criteria={analysis.criteria} />
          </Panel>
        </div>

        <div className="flex flex-col gap-6">
          <Panel className="p-5 sm:p-6" aria-labelledby="recs-title">
            <div className="mb-4 flex items-baseline justify-between gap-3">
              <h3 id="recs-title" className="text-base font-semibold text-ink">
                {t("Что исправить перед отправкой")}
              </h3>
              <span className="tabular text-sm text-ink-2">{analysis.recommendations.length} {plural(analysis.recommendations.length, 'совет', 'совета', 'советов')}</span>
            </div>
            <Recommendations items={analysis.recommendations} />
          </Panel>
          <Panel className="p-5 sm:p-6" aria-labelledby="skills-title">
            <h3 id="skills-title" className="mb-4 text-base font-semibold text-ink">
              {t("Навыки из требований")}
            </h3>
            <SkillGroups analysis={analysis} />
          </Panel>

          {suggestions.length > 0 && (
            <Panel className="p-5 sm:p-6" aria-labelledby="alt-title">
              <div className="flex items-start gap-3.5">
                <SparkDisc />
                <div className="min-w-0">
                  <h3 id="alt-title" className="text-base font-semibold text-ink">
                    {better.length ? t("Эти вакансии подходят вам больше") : t("Вам также подходят")}
                  </h3>
                  <p className="mt-0.5 text-sm text-ink-2">{t("То же резюме, сравнённое с другими вакансиями каталога.")}</p>
                </div>
              </div>
              <ul className="stagger mt-4 flex flex-col divide-y divide-line">
                {suggestions.map(({ vacancy: v, score }) => (
                  <li key={v.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3 first:pt-0 last:pb-0">
                    <div className="min-w-0 flex-1 basis-40">
                      <p className="font-medium text-ink">{tr(v.title)}</p>
                      <p className="text-sm text-ink-2">
                        {v.level} · {tr(v.location)}, {tr(v.format).toLowerCase()}
                      </p>
                    </div>
                    <ScoreInline score={score} />
                    <Button variant="secondary" size="sm" onClick={() => onPickSuggestion(v)} aria-label={t("Проверить резюме для вакансии {0}", { 0: v.title })}>
                      {t("Проверить")}
                    </Button>
                  </li>
                ))}
              </ul>
            </Panel>
          )}
          {children}
        </div>
      </div>
    </div>
  )
}
