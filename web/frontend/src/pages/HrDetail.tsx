import { Mail, ThumbsDown, ThumbsUp } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { updateApplication, useApplication, useVacancies } from '../api'
import { CriteriaList, HighlightedText, ScoreScale, SkillGroups, STATUS_LABEL } from '../components/score'
import { buttonClass, EmptyState, formatDate, Page, PageHero, Panel } from '../components/ui'
import { experienceRequirement, skillTermsFor } from '../lib/analyzer'
import type { ApplicationStatus } from '../types'
import { t, tr, nameOf } from '../i18n'

const STATUSES = Object.keys(STATUS_LABEL) as ApplicationStatus[]

export default function HrDetail() {
  const { id } = useParams()
  const app = useApplication(id)
  const [tab, setTab] = useState<'resume' | 'letter'>('resume')
  const [notes, setNotes] = useState(app?.notes ?? '')
  const [saved, setSaved] = useState<'idle' | 'saved' | 'error'>('idle')
  const [statusError, setStatusError] = useState('')
  const timer = useRef<number | undefined>(undefined)
  const vacancies = useVacancies()
  const vacancy = useMemo(() => vacancies.find((v) => v.id === app?.vacancyId), [vacancies, app?.vacancyId])
  const terms = useMemo(() => (vacancy ? skillTermsFor(vacancy) : []), [vacancy])

  useEffect(() => () => window.clearTimeout(timer.current), [])

  useEffect(() => {
    setNotes(app?.notes ?? '')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [app?.id])

  if (!app) {
    return (
      <Page narrow>
        <Panel>
          <EmptyState
            title={t("Отклик не найден")}
            text={t("Возможно, его удалили вместе с вакансией или демо-данные были сброшены.")}
            action={
              <Link to="/hr" className={buttonClass('secondary', 'sm')}>
                {t("К списку откликов")}
              </Link>
            }
          />
        </Panel>
      </Page>
    )
  }

  async function saveNotes() {
    if (!app || notes === app.notes) return
    window.clearTimeout(timer.current)
    try {
      await updateApplication(app.id, { notes })
      setSaved('saved')
      timer.current = window.setTimeout(() => setSaved('idle'), 2500)
    } catch {
      setSaved('error')
    }
  }

  async function changeStatus(status: ApplicationStatus) {
    if (!app) return
    setStatusError('')
    try {
      await updateApplication(app.id, { status })
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : t("Не удалось изменить статус"))
    }
  }

  const tabs = [
    { key: 'resume' as const, label: t("Резюме") },
    { key: 'letter' as const, label: t("Сопроводительное письмо") },
  ]

  return (
    <Page>
      <PageHero
        back={{ to: '/hr', label: t("Все отклики") }}
        title={nameOf(app.name)}
        lead={
          <>
            {vacancy ? `${tr(vacancy.title)} · ${vacancy.level}` : t("Вакансия удалена")} {t("· отклик")} {formatDate(app.submittedAt, true)}
            {app.demo && t(" · демо-запись")}
          </>
        }
        actions={
          <a href={`mailto:${encodeURIComponent(app.email)}`} className={buttonClass('band', 'md', 'max-w-full')}>
            <Mail className="size-4 shrink-0" aria-hidden="true" />
            <span className="truncate">{app.email}</span>
          </a>
        }
      />

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)]">
        <div className="flex flex-col gap-6">
          <Panel className="p-5 sm:p-6" aria-labelledby="st-title">
            <h2 id="st-title" className="text-base font-semibold text-ink">
              {t("Решение по кандидату")}
            </h2>
            <div className="mt-3 flex flex-wrap gap-2" role="group" aria-labelledby="st-title">
              {STATUSES.map((s) => {
                const active = app.status === s
                return (
                  <button
                    key={s}
                    type="button"
                    aria-pressed={active}
                    onClick={() => void changeStatus(s)}
                    className={`inline-flex h-10 items-center gap-1.5 rounded-full border px-4 text-sm font-medium transition-colors duration-150 ${
                      active
                        ? s === 'invited'
                          ? 'border-go bg-go text-on-go'
                          : s === 'rejected'
                            ? 'border-ink-2 bg-ink-2 text-surface'
                            : 'border-primary bg-primary text-on-primary'
                        : 'border-line-strong bg-surface text-ink hover:border-primary hover:bg-primary-soft'
                    }`}
                  >
                    {s === 'invited' && <ThumbsUp className="size-4" aria-hidden="true" />}
                    {s === 'rejected' && <ThumbsDown className="size-4" aria-hidden="true" />}
                    {STATUS_LABEL[s]}
                  </button>
                )
              })}
            </div>
            {statusError && (
              <p role="alert" className="mt-3 text-sm font-medium text-bad">
                {statusError}
              </p>
            )}
          </Panel>

          <Panel className="p-5 sm:p-6" aria-labelledby="sc-title">
            <h2 id="sc-title" className="sr-only">
              {t("Оценка ИИ")}
            </h2>
            <ScoreScale score={app.analysis.score} caption={vacancy ? `${experienceRequirement(vacancy.minYears)}, ${tr(vacancy.format).toLowerCase()}` : undefined} />
            <div className="mt-6 grid gap-5 border-t border-line pt-5 sm:grid-cols-2">
              <div>
                <h3 className="text-sm font-semibold text-go-ink">{t("Сильные стороны")}</h3>
                <ul className="mt-2 flex flex-col gap-1.5 text-sm text-ink">
                  {app.analysis.strengths.length ? (
                    app.analysis.strengths.map((s) => (
                      <li key={s} className="flex gap-2">
                        <span className="mt-2 size-1.5 shrink-0 rounded-full bg-go" aria-hidden="true" />
                        {tr(s)}
                      </li>
                    ))
                  ) : (
                    <li className="text-ink-2">{t("Не выявлены")}</li>
                  )}
                </ul>
              </div>
              <div>
                <h3 className="text-sm font-semibold text-bad-ink">{t("Риски")}</h3>
                <ul className="mt-2 flex flex-col gap-1.5 text-sm text-ink">
                  {app.analysis.risks.length ? (
                    app.analysis.risks.map((s) => (
                      <li key={s} className="flex gap-2 [overflow-wrap:anywhere]">
                        <span className="mt-2 size-1.5 shrink-0 rounded-full bg-bad" aria-hidden="true" />
                        {tr(s)}
                      </li>
                    ))
                  ) : (
                    <li className="text-ink-2">{t("Не выявлены")}</li>
                  )}
                </ul>
              </div>
            </div>
          </Panel>

          <Panel className="p-5 sm:p-6" aria-labelledby="cr-title">
            <h2 id="cr-title" className="mb-4 text-base font-semibold text-ink">
              {t("Разбор по критериям")}
            </h2>
            <CriteriaList criteria={app.analysis.criteria} />
          </Panel>

          <Panel className="p-5 sm:p-6" aria-labelledby="sk-title">
            <h2 id="sk-title" className="mb-4 text-base font-semibold text-ink">
              {t("Навыки из требований")}
            </h2>
            <SkillGroups analysis={app.analysis} headingLevel={3} />
          </Panel>
        </div>

        <div className="flex flex-col gap-6 lg:sticky lg:top-24">
          <Panel>
            <div className="flex flex-wrap gap-2 border-b border-line p-3" role="tablist" aria-label={t("Документы кандидата")}>
              {tabs.map((t) => (
                <button
                  key={t.key}
                  id={`tab-${t.key}`}
                  type="button"
                  role="tab"
                  aria-selected={tab === t.key}
                  aria-controls={`panel-${t.key}`}
                  tabIndex={tab === t.key ? 0 : -1}
                  onClick={() => setTab(t.key)}
                  onKeyDown={(e) => {
                    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
                      const next = t.key === 'resume' ? 'letter' : 'resume'
                      setTab(next)
                      document.getElementById(`tab-${next}`)?.focus()
                    }
                  }}
                  className={`inline-flex h-10 items-center rounded-full px-4 text-sm font-medium transition-colors duration-150 ${
                    tab === t.key ? 'bg-primary text-on-primary' : 'text-ink-2 hover:bg-primary-soft hover:text-primary-ink'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <div id={`panel-${tab}`} role="tabpanel" aria-labelledby={`tab-${tab}`} tabIndex={0} className="max-h-[32rem] overflow-y-auto p-5 sm:p-6">
              {tab === 'resume' ? (
                <>
                  {app.resumeFileName && <p className="mb-3 text-sm text-ink-2">{t("Файл:")} {app.resumeFileName}</p>}
                  <HighlightedText text={app.resumeText} terms={terms} />
                </>
              ) : app.coverLetter.trim() ? (
                <HighlightedText text={app.coverLetter} terms={terms} />
              ) : (
                <p className="text-ink-2">{t("Кандидат не добавил сопроводительное письмо.")}</p>
              )}
            </div>
            <p className="border-t border-line px-5 py-2.5 text-xs text-ink-2 sm:px-6">
              <mark className="hl-match">{t("Выделены")}</mark> {t("навыки из требований вакансии")}
            </p>
          </Panel>

          <Panel className="p-5 sm:p-6">
            <label htmlFor="notes" className="text-base font-semibold text-ink">
              {t("Заметки рекрутера")}
            </label>
            <textarea
              id="notes"
              className="field mt-3 min-h-28"
              placeholder={t("Например: назначить техническое интервью")}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              onBlur={() => void saveNotes()}
            />
            <p className={`mt-1.5 text-sm ${saved === 'error' ? 'font-medium text-bad' : 'text-ink-2'}`} role="status">
              {saved === 'saved'
                ? t("Заметка сохранена")
                : saved === 'error'
                  ? t("Не удалось сохранить заметку: хранилище браузера недоступно")
                  : t("Сохраняется автоматически, когда вы покидаете поле")}
            </p>
          </Panel>
        </div>
      </div>
    </Page>
  )
}
