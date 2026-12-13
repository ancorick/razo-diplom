import { ArrowDown, ArrowUp, ChevronRight, Gauge, Inbox, Search, Sparkles, Trophy } from 'lucide-react'
import { useMemo } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useApplications, useVacancies } from '../api'
import { ScoreInline, STATUS_LABEL, StatusBadge } from '../components/score'
import { HrHero } from '../components/hr/HrHero'
import { Select } from '../components/Select'
import { Button, EmptyState, formatDate, Page, Panel, Pills, StatTile, type PillItem } from '../components/ui'
import { BAND_LABEL, plural } from '../lib/analyzer'
import type { ApplicationStatus, Band } from '../types'
import { t, nameOf } from '../i18n'

type Sort = 'score-desc' | 'score-asc' | 'date-desc'

export default function HrList() {
  const applications = useApplications()
  const vacancies = useVacancies()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()

  const q = params.get('q') ?? ''
  const vacancy = params.get('vacancy') ?? ''
  // unknown values from a hand-edited URL fall back to defaults
  const rawStatus = params.get('status') ?? ''
  const status: ApplicationStatus | '' = rawStatus in STATUS_LABEL ? (rawStatus as ApplicationStatus) : ''
  const rawBand = params.get('band') ?? ''
  const band: Band | '' = rawBand in BAND_LABEL ? (rawBand as Band) : ''
  const rawSort = params.get('sort') ?? ''
  const sort: Sort = rawSort === 'score-asc' || rawSort === 'date-desc' ? rawSort : 'score-desc'

  function setParam(key: string, value: string) {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    setParams(next, { replace: true })
  }

  const vacancyById = useMemo(() => new Map(vacancies.map((v) => [v.id, v])), [vacancies])

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase()
    const filtered = applications.filter(
      (a) =>
        (!vacancy || a.vacancyId === vacancy) &&
        (!status || a.status === status) &&
        (!band || a.analysis.band === band) &&
        (!needle || a.name.toLowerCase().includes(needle) || a.email.toLowerCase().includes(needle)),
    )
    return filtered.sort((a, b) => {
      if (sort === 'date-desc') return b.submittedAt.localeCompare(a.submittedAt)
      const d = a.analysis.score - b.analysis.score
      return sort === 'score-asc' ? d : -d
    })
  }, [applications, q, vacancy, status, band, sort])

  const scope = vacancy ? applications.filter((a) => a.vacancyId === vacancy) : applications
  const avg = scope.length ? Math.round(scope.reduce((s, a) => s + a.analysis.score, 0) / scope.length) : 0
  const highCount = scope.filter((a) => a.analysis.score >= 80).length
  const newCount = scope.filter((a) => a.status === 'new').length
  const hasFilters = Boolean(q || vacancy || status || band)

  const statusItems: Array<PillItem<ApplicationStatus | ''>> = [
    { value: '', label: t("Все"), count: scope.length },
    ...(Object.keys(STATUS_LABEL) as ApplicationStatus[]).map((s) => ({ value: s, label: STATUS_LABEL[s], count: scope.filter((a) => a.status === s).length })),
  ]

  const scoreSort = sort === 'score-asc' ? 'ascending' : sort === 'score-desc' ? 'descending' : 'none'

  return (
    <Page>
      <HrHero
        title={t("Отклики кандидатов")}
        lead={vacancy ? t("Вакансия «{0}»: отклики уже отсортированы по соответствию.", { 0: vacancyById.get(vacancy)?.title ?? t("удалена") }) : t("Каждый отклик приходит с оценкой и разбором. Сначала показаны самые подходящие.")}
      >
        <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatTile tone="lilac" icon={<Inbox className="size-4" />} value={scope.length} label={plural(scope.length, 'отклик', 'отклика', 'откликов')} />
          <StatTile tone="rose" icon={<Gauge className="size-4" />} value={avg} label={t("средний балл")} />
          <StatTile tone="mint" icon={<Trophy className="size-4" />} value={highCount} label={t("с высоким соответствием")} />
          <StatTile tone="lilac" icon={<Sparkles className="size-4" />} value={newCount} label={plural(newCount, 'новый', 'новых', 'новых')} />
        </dl>
      </HrHero>

      <Pills label={t("Статус отклика")} items={statusItems} value={status} onChange={(v) => setParam('status', v)} className="mb-4" />

      <Panel className="mb-4 p-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,1.4fr)_repeat(3,minmax(0,1fr))]">
          <div className="flex flex-col gap-1.5 sm:col-span-2 lg:col-span-1">
            <label htmlFor="hr-q" className="text-sm font-medium text-ink-2">
              {t("Поиск")}
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-3" aria-hidden="true" />
              <input
                id="hr-q"
                type="search"
                className="field h-11 pl-9"
                placeholder={t("Имя или email")}
                value={q}
                onChange={(e) => setParam('q', e.target.value)}
              />
            </div>
          </div>
          <Select
            id="hr-vacancy"
            label={t("Вакансия")}
            value={vacancy}
            onChange={(v) => setParam('vacancy', v)}
            options={[{ value: '', label: t("Все вакансии") }, ...vacancies.map((v) => ({ value: v.id, label: v.title }))]}
          />
          <Select<Band | ''>
            id="hr-band"
            label={t("Соответствие")}
            value={band}
            onChange={(v) => setParam('band', v)}
            options={[{ value: '', label: t("Любое") }, ...(Object.keys(BAND_LABEL) as Band[]).map((b) => ({ value: b, label: BAND_LABEL[b].replace(t(" соответствие"), '') }))]}
          />
          <Select<Sort>
            id="hr-sort"
            label={t("Сортировка")}
            value={sort}
            onChange={(v) => setParam('sort', v === 'score-desc' ? '' : v)}
            options={[
              { value: 'score-desc', label: t("Сначала подходящие") },
              { value: 'score-asc', label: t("Сначала менее подходящие") },
              { value: 'date-desc', label: t("Сначала новые") },
            ]}
          />
        </div>
      </Panel>

      <p className="sr-only" role="status" aria-live="polite">
        {t("Показано откликов:")} {rows.length}
      </p>

      <Panel className="overflow-hidden">
        {rows.length === 0 ? (
          <EmptyState
            title={applications.length ? t("Ничего не найдено") : t("Откликов пока нет")}
            text={
              applications.length
                ? t("Под выбранные фильтры не подходит ни один отклик. Измените условия или сбросьте фильтры.")
                : t("Как только кандидат отправит резюме на странице «Кандидату», отклик появится здесь вместе с оценкой.")
            }
            action={
              hasFilters ? (
                <Button variant="secondary" size="sm" onClick={() => setParams({}, { replace: true })}>
                  {t("Сбросить фильтры")}
                </Button>
              ) : undefined
            }
          />
        ) : (
          <>
            {/* Desktop table */}
            <table className="hidden w-full text-left md:table">
              <caption className="sr-only">{t("Отклики,")} {rows.length}</caption>
              <thead className="border-b border-line bg-panel/60 text-sm text-ink-2">
                <tr>
                  <th scope="col" className="px-4 py-3 font-medium">{t("Кандидат")}</th>
                  <th scope="col" className="px-4 py-3 font-medium">{t("Вакансия")}</th>
                  <th scope="col" className="px-4 py-3 font-medium" aria-sort={scoreSort}>
                    <button
                      type="button"
                      className="-mx-2 inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-medium hover:bg-primary-soft hover:text-primary-ink"
                      onClick={() => setParam('sort', sort === 'score-desc' ? 'score-asc' : '')}
                    >
                      {t("Соответствие")}
                      {sort === 'score-asc' ? <ArrowUp className="size-3.5" aria-hidden="true" /> : <ArrowDown className={`size-3.5 ${sort === 'date-desc' ? 'opacity-40' : ''}`} aria-hidden="true" />}
                    </button>
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">{t("Статус")}</th>
                  <th scope="col" className="px-4 py-3 font-medium">{t("Дата")}</th>
                  <th scope="col" className="w-10 px-2 py-3"><span className="sr-only">{t("Открыть")}</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.map((a) => {
                  const v = vacancyById.get(a.vacancyId)
                  return (
                    <tr
                      key={a.id}
                      className="group cursor-pointer transition-colors duration-150 hover:bg-canvas"
                      onClick={(e) => {
                        if ((e.target as HTMLElement).closest('a')) return
                        navigate(`/hr/${a.id}`)
                      }}
                    >
                      <td className="px-4 py-3">
                        <Link to={`/hr/${a.id}`} className="font-medium text-ink hover:text-primary hover:underline">
                          {nameOf(a.name)}
                        </Link>
                        <p className="text-sm text-ink-2">{a.email}</p>
                      </td>
                      <td className="px-4 py-3 text-ink">
                        {v?.title ?? t("Вакансия удалена")}
                        {v && <span className="block text-sm text-ink-2">{v.level}</span>}
                      </td>
                      <td className="px-4 py-3">
                        <ScoreInline score={a.analysis.score} />
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={a.status} />
                      </td>
                      <td className="tabular whitespace-nowrap px-4 py-3 text-sm text-ink-2">{formatDate(a.submittedAt, true)}</td>
                      <td className="px-2 py-3 text-ink-3 transition-transform duration-150 group-hover:translate-x-0.5">
                        <ChevronRight className="size-4" aria-hidden="true" />
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>

            {/* Mobile list */}
            <ul className="divide-y divide-line md:hidden">
              {rows.map((a) => (
                <li key={a.id}>
                  <Link to={`/hr/${a.id}`} className="flex flex-col gap-2 px-4 py-4 hover:bg-canvas">
                    <span className="flex items-start justify-between gap-3">
                      <span className="min-w-0">
                        <span className="block font-medium text-ink">{nameOf(a.name)}</span>
                        <span className="block text-sm text-ink-2">{vacancyById.get(a.vacancyId)?.title ?? t("Вакансия удалена")}</span>
                      </span>
                      <StatusBadge status={a.status} />
                    </span>
                    <span className="flex items-center justify-between gap-3">
                      <ScoreInline score={a.analysis.score} />
                      <span className="tabular whitespace-nowrap text-sm text-ink-2">{formatDate(a.submittedAt)}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </>
        )}
      </Panel>
    </Page>
  )
}
