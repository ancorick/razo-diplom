import { CalendarPlus, ChevronDown, Gauge, Mail, Search, Trash2, Users } from 'lucide-react'
import { useMemo, useState } from 'react'
import { matchPool, removeFromPool, usePool, useVacancies } from '../api'
import { confirmDialog } from '../components/ConfirmDialog'
import { HrHero } from '../components/hr/HrHero'
import { Select } from '../components/Select'
import { HighlightedText, ScoreInline } from '../components/score'
import { Button, buttonClass, ButtonLink, Chip, EmptyState, formatDate, Page, Panel, StatTile } from '../components/ui'
import { plural, skillTermsFor } from '../lib/analyzer'
import type { PoolCandidate } from '../types'
import { t, tr, nameOf } from '../i18n'

const WEEK = 7 * 24 * 60 * 60 * 1000

function PoolRow({ candidate, score, context, terms }: { candidate: PoolCandidate; score: number; context: string; terms: string[] }) {
  const [open, setOpen] = useState(false)
  const panelId = `pool-${candidate.id}`

  async function remove() {
    const ok = await confirmDialog({ title: t("Убрать {0} из базы?", { 0: candidate.name }), text: t("Рекрутеры перестанут видеть это резюме в базе кандидатов и в подборах."), confirmLabel: t("Убрать"), danger: true })
    if (!ok) return
    await removeFromPool(candidate.id)
  }

  return (
    <li>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3 px-4 py-4 sm:px-5">
        <div className="min-w-0 flex-1 basis-56">
          <h3 className="flex flex-wrap items-center gap-2 font-semibold text-ink">
            {nameOf(candidate.name)}
            {candidate.demo && <Chip>{t("демо")}</Chip>}
          </h3>
          <p className="text-sm text-ink-2 [overflow-wrap:anywhere]">{candidate.email}</p>
          <p className="mt-0.5 text-sm text-ink-2 [overflow-wrap:anywhere]">{context}</p>
        </div>
        <ScoreInline score={score} />
        <div className="flex flex-wrap items-center gap-2">
          <a href={`mailto:${encodeURIComponent(candidate.email)}`} className={buttonClass('secondary', 'sm')} aria-label={t("Написать: {0}", { 0: candidate.name })}>
            <Mail className="size-4" aria-hidden="true" />
            {t("Написать")}
          </a>
          <Button variant="ghost" size="sm" aria-expanded={open} aria-controls={panelId} onClick={() => setOpen((v) => !v)}>
            {t("Резюме")}
            <span className="sr-only">: {nameOf(candidate.name)}</span>
            <ChevronDown className={`size-4 transition-transform duration-150 ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
          </Button>
          <button
            type="button"
            onClick={() => void remove()}
            aria-label={t("Убрать из базы: {0}", { 0: candidate.name })}
            className="flex size-9 items-center justify-center rounded-full text-ink-2 transition-colors duration-150 hover:bg-bad-soft hover:text-bad-ink"
          >
            <Trash2 className="size-4" aria-hidden="true" />
          </button>
        </div>
      </div>
      {open && (
        <div id={panelId} className="px-4 pb-4 sm:px-5">
          <div tabIndex={0} role="group" aria-label={t("Текст резюме: {0}", { 0: candidate.name })} className="max-h-80 overflow-y-auto rounded-md bg-canvas p-4 text-sm">
            <HighlightedText text={candidate.resumeText} terms={terms} />
          </div>
        </div>
      )}
    </li>
  )
}

export default function HrPool() {
  const pool = usePool()
  const vacancies = useVacancies().filter((v) => v.active)
  const [q, setQ] = useState('')
  const [vacancyId, setVacancyId] = useState('')

  const vacancy = vacancies.find((v) => v.id === vacancyId)
  const terms = useMemo(() => (vacancy ? skillTermsFor(vacancy) : []), [vacancy])

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase()
    const scored = vacancy
      ? matchPool(vacancy, pool, [], 0).map((m) => ({ candidate: m.candidate, score: m.analysis.score }))
      : pool.map((candidate) => ({ candidate, score: candidate.lastScore })).sort((a, b) => b.candidate.addedAt.localeCompare(a.candidate.addedAt))
    return scored.filter(
      ({ candidate: c }) => !needle || c.name.toLowerCase().includes(needle) || c.email.toLowerCase().includes(needle) || c.resumeText.toLowerCase().includes(needle),
    )
  }, [pool, vacancy, q])

  const now = Date.now()
  const fresh = pool.filter((p) => now - new Date(p.addedAt).getTime() < WEEK).length
  const avg = pool.length ? Math.round(pool.reduce((s, p) => s + p.lastScore, 0) / pool.length) : 0

  return (
    <Page>
      <HrHero
        title={t("База кандидатов")}
        lead={t("Люди, которые проверили резюме в системе и согласились показывать его рекрутерам. Выберите вакансию — и база отсортируется по соответствию.")}
      >
        <dl className="grid grid-cols-2 gap-3 lg:grid-cols-3">
          <StatTile tone="lilac" icon={<Users className="size-4" />} value={pool.length} label={plural(pool.length, 'кандидат в базе', 'кандидата в базе', 'кандидатов в базе')} />
          <StatTile tone="mint" icon={<CalendarPlus className="size-4" />} value={fresh} label={t("добавились за неделю")} />
          <StatTile tone="rose" icon={<Gauge className="size-4" />} value={avg} label={t("средний балл последней проверки")} />
        </dl>
      </HrHero>

      <Panel className="mb-4 p-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="pool-q" className="text-sm font-medium text-ink-2">
              {t("Поиск")}
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-3" aria-hidden="true" />
              <input id="pool-q" type="search" className="field h-11 pl-9" placeholder={t("Имя, email или навык из резюме")} value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
          </div>
          <Select
            id="pool-vacancy"
            label={t("Оценить под вакансию")}
            value={vacancyId}
            onChange={setVacancyId}
            options={[{ value: '', label: t("Не выбрана — последняя проверка") }, ...vacancies.map((v) => ({ value: v.id, label: `${tr(v.title)} · ${v.level}` }))]}
          />
        </div>
      </Panel>

      <p className="sr-only" role="status" aria-live="polite">
        {t("Показано кандидатов:")} {rows.length}
      </p>

      <Panel className="overflow-hidden" aria-label={t("Кандидаты")}>
        {rows.length === 0 ? (
          <EmptyState
            title={pool.length ? t("Ничего не найдено") : t("База пока пуста")}
            text={
              pool.length
                ? t("По этому запросу в базе никого нет. Измените поиск.")
                : t("Кандидаты попадают сюда, когда проверяют резюме и соглашаются показывать его рекрутерам.")
            }
            action={
              pool.length ? (
                <Button variant="secondary" size="sm" onClick={() => setQ('')}>
                  {t("Сбросить поиск")}
                </Button>
              ) : (
                <ButtonLink to="/candidate" variant="secondary" size="sm">
                  {t("Открыть проверку резюме")}
                </ButtonLink>
              )
            }
          />
        ) : (
          <ul className="divide-y divide-line">
            {rows.map(({ candidate, score }) => (
              <PoolRow
                key={candidate.id}
                candidate={candidate}
                score={score}
                terms={terms}
                context={
                  vacancy
                    ? t("Оценка под «{0}» · в базе с {1}", { 0: vacancy.title, 1: formatDate(candidate.addedAt) })
                    : t("Последняя проверка: «{0}» · в базе с {1}", { 0: candidate.lastTitle, 1: formatDate(candidate.addedAt) })
                }
              />
            ))}
          </ul>
        )}
      </Panel>
    </Page>
  )
}
