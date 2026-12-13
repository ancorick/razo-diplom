import { ChevronDown, ExternalLink, FileText, Gauge, Mail, Trash2, Trophy, Users } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { deleteScreening, matchPool, POOL_MATCH_MIN_SCORE, usePool, useScreening } from '../api'
import { confirmDialog } from '../components/ConfirmDialog'
import { HrHero } from '../components/hr/HrHero'
import { CriteriaList, HighlightedText, ScoreInline, SkillGroups } from '../components/score'
import { AiNote, Button, buttonClass, Chip, EmptyState, formatDate, Page, Panel, StatTile } from '../components/ui'
import { BAND_LABEL, experienceRequirement, plural, skillTermsFor } from '../lib/analyzer'
import type { ScreeningResult, Vacancy } from '../types'
import { t, tr, nameOf } from '../i18n'

function hostOf(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return url
  }
}

function ResultRow({ result, rank, vacancy }: { result: ScreeningResult; rank: number; vacancy: Vacancy }) {
  const [open, setOpen] = useState(false)
  const terms = useMemo(() => skillTermsFor(vacancy), [vacancy])
  const a = result.analysis
  const required = a.matchedRequired.length + a.missingRequired.length
  const panelId = `result-${result.id}`

  return (
    <Panel as="li" className="overflow-hidden">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3 p-4 sm:p-5">
        <span
          className={`tabular flex size-10 shrink-0 items-center justify-center rounded-full text-base font-semibold ${rank === 1 ? 'bg-cta text-on-primary' : 'tile-lilac text-ink'}`}
        >
          <span className="sr-only">{t("Место")} </span>
          {rank}
        </span>
        <div className="min-w-0 flex-1 basis-52">
          <h3 className="font-semibold text-ink [overflow-wrap:anywhere]">{nameOf(result.name)}</h3>
          <p className="flex items-center gap-1.5 text-sm text-ink-2">
            <FileText className="size-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate">{result.fileName}</span>
          </p>
        </div>
        <p className="tabular text-sm text-ink-2">
          {t("навыки")} {a.matchedRequired.length}/{required}
          {a.yearsDetected !== null && t(" · опыт {0} {1}", { 0: a.yearsDetected, 1: plural(a.yearsDetected, 'год', 'года', 'лет') })}
        </p>
        <ScoreInline score={a.score} />
        <div className="flex flex-wrap items-center gap-2">
          {result.email && (
            <a href={`mailto:${encodeURIComponent(result.email)}`} className={buttonClass('secondary', 'sm')} aria-label={t("Написать: {0}", { 0: result.name })}>
              <Mail className="size-4" aria-hidden="true" />
              {t("Написать")}
            </a>
          )}
          <Button variant="ghost" size="sm" aria-expanded={open} aria-controls={panelId} onClick={() => setOpen((v) => !v)}>
            {t("Разбор")}
            <span className="sr-only">: {nameOf(result.name)}</span>
            <ChevronDown className={`size-4 transition-transform duration-150 ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
          </Button>
        </div>
      </div>
      {open && (
        <div id={panelId} className="grid gap-6 border-t border-line p-4 sm:p-5 lg:grid-cols-2">
          <div className="flex flex-col gap-6">
            <CriteriaList criteria={a.criteria} />
            <SkillGroups analysis={a} />
            {(a.strengths.length > 0 || a.risks.length > 0) && (
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <h4 className="text-sm font-semibold text-go-ink">{t("Сильные стороны")}</h4>
                  <ul className="mt-2 flex flex-col gap-1.5 text-sm text-ink">
                    {a.strengths.length ? a.strengths.map((s) => <li key={s}>{tr(s)}</li>) : <li className="text-ink-2">{t("Не выявлены")}</li>}
                  </ul>
                </div>
                <div>
                  <h4 className="text-sm font-semibold text-bad-ink">{t("Риски")}</h4>
                  <ul className="mt-2 flex flex-col gap-1.5 text-sm text-ink [overflow-wrap:anywhere]">
                    {a.risks.length ? a.risks.map((s) => <li key={s}>{tr(s)}</li>) : <li className="text-ink-2">{t("Не выявлены")}</li>}
                  </ul>
                </div>
              </div>
            )}
          </div>
          <div className="min-w-0">
            <h4 className="mb-2 text-sm font-semibold text-ink">{t("Текст резюме")}</h4>
            <div tabIndex={0} role="group" aria-label={t("Текст резюме: {0}", { 0: result.name })} className="max-h-96 overflow-y-auto rounded-md bg-canvas p-4 text-sm">
              <HighlightedText text={result.resumeText} terms={terms} />
            </div>
          </div>
        </div>
      )}
    </Panel>
  )
}

export default function HrScreeningResult() {
  const { id } = useParams()
  const screening = useScreening(id)
  const pool = usePool()
  const navigate = useNavigate()

  const fromPool = useMemo(
    () =>
      screening
        ? matchPool(
            screening.vacancy,
            pool,
            screening.results.flatMap((r) => (r.email ? [r.email] : [])),
          )
        : [],
    [screening, pool],
  )

  if (!screening) {
    return (
      <Page narrow>
        <Panel>
          <EmptyState
            title={t("Подбор не найден")}
            text={t("Возможно, его удалили или демо-данные были сброшены.")}
            action={
              <Link to="/hr/screening" className={buttonClass('secondary', 'sm')}>
                {t("К подбору по вакансии")}
              </Link>
            }
          />
        </Panel>
      </Page>
    )
  }

  const { vacancy, results } = screening
  const best = results[0]
  const fit = results.filter((r) => r.analysis.score >= 60).length
  const avg = results.length ? Math.round(results.reduce((s, r) => s + r.analysis.score, 0) / results.length) : 0
  const sourceText = screening.source === 'catalog' ? t("вакансия из каталога") : screening.source === 'url' && screening.url ? t("вакансия с {0}", { 0: hostOf(screening.url) }) : t("вакансия из текста")

  async function remove() {
    if (!screening) return
    const ok = await confirmDialog({ title: t("Удалить этот подбор?"), text: t("Загруженные резюме и их оценки будут удалены."), confirmLabel: t("Удалить"), danger: true })
    if (!ok) return
    await deleteScreening(screening.id)
    navigate('/hr/screening')
  }

  return (
    <Page>
      <HrHero
        back={{ to: '/hr/screening', label: t("Подбор по вакансии") }}
        title={vacancy.title}
        lead={
          <span className="tabular">
            {vacancy.level} · {experienceRequirement(vacancy.minYears)} · {sourceText} · {formatDate(screening.createdAt, true)}
          </span>
        }
        actions={
          <>
            {screening.url && (
              <a href={screening.url} target="_blank" rel="noopener noreferrer" className={buttonClass('band')}>
                <ExternalLink className="size-4" aria-hidden="true" />
                {t("Открыть вакансию")}
                <span className="sr-only"> {t("(в новой вкладке)")}</span>
              </a>
            )}
            <Button variant="band" onClick={() => void remove()}>
              <Trash2 className="size-4" aria-hidden="true" />
              {t("Удалить подбор")}
            </Button>
          </>
        }
      >
        <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatTile tone="lilac" icon={<FileText className="size-4" />} value={results.length} label={plural(results.length, 'резюме', 'резюме', 'резюме')} />
          <StatTile tone="mint" icon={<Trophy className="size-4" />} value={best?.analysis.score ?? '—'} label={t("лучший балл")} />
          <StatTile tone="rose" icon={<Gauge className="size-4" />} value={avg} label={t("средний балл")} />
          <StatTile tone="lilac" icon={<Users className="size-4" />} value={fit} label={t("подходят: 60 и выше")} />
        </dl>
      </HrHero>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex min-w-0 flex-col gap-6">
          {best && (
            <AiNote title={t("Лучше всего подходит {0}", { 0: best.name })}>
              <span className="tabular">{best.analysis.score} {t("из 100")}</span>, {BAND_LABEL[best.analysis.band].toLowerCase()}.
              {best.analysis.strengths[0] && ` ${tr(best.analysis.strengths[0])}.`}
              {best.analysis.missingRequired.length > 0 && t(" В резюме не найдено: {0}.", { 0: best.analysis.missingRequired.slice(0, 3).join(', ') })}
            </AiNote>
          )}

          <section aria-labelledby="ranking">
            <h2 id="ranking" className="px-1 text-xl font-semibold text-ink">
              {t("Рейтинг кандидатов")}
            </h2>
            <p className="mt-1 px-1 text-sm text-ink-2">{t("Оценка считается только по резюме: сопроводительных писем в подборе нет, их вес распределён по остальным критериям.")}</p>
            <ol className="stagger mt-4 flex flex-col gap-3">
              {results.map((r, i) => (
                <ResultRow key={r.id} result={r} rank={i + 1} vacancy={vacancy} />
              ))}
            </ol>
          </section>

          <section aria-labelledby="from-pool">
            <h2 id="from-pool" className="px-1 text-xl font-semibold text-ink">
              {t("Кандидаты из базы")}
            </h2>
            <p className="mt-1 px-1 text-sm text-ink-2">
              {t("Люди, которые раньше проверяли своё резюме в системе и согласились показывать его рекрутерам. Показаны те, у кого под эту вакансию")} {POOL_MATCH_MIN_SCORE} {t("и выше.")}
            </p>
            <Panel as="div" className="mt-4 overflow-hidden">
              {fromPool.length === 0 ? (
                <EmptyState
                  title={t("В базе пока нет подходящих кандидатов")}
                  text={pool.length ? t("Никто из базы не набирает под эту вакансию достаточный балл.") : t("База пополняется, когда кандидаты проверяют резюме и соглашаются показывать его рекрутерам.")}
                  action={
                    <Link to="/hr/pool" className={buttonClass('secondary', 'sm')}>
                      {t("Открыть базу")}
                    </Link>
                  }
                />
              ) : (
                <ul className="divide-y divide-line">
                  {fromPool.map(({ candidate, analysis }) => (
                    <li key={candidate.id} className="flex flex-wrap items-center gap-x-5 gap-y-2 px-5 py-4">
                      <div className="min-w-0 flex-1 basis-52">
                        <p className="font-medium text-ink">{nameOf(candidate.name)}</p>
                        <p className="text-sm text-ink-2 [overflow-wrap:anywhere]">
                          {t("Проверял(а) резюме для «")}{candidate.lastTitle}» · {formatDate(candidate.addedAt)}
                        </p>
                      </div>
                      <ScoreInline score={analysis.score} />
                      <a href={`mailto:${encodeURIComponent(candidate.email)}`} className={buttonClass('secondary', 'sm')} aria-label={t("Написать: {0}", { 0: candidate.name })}>
                        <Mail className="size-4" aria-hidden="true" />
                        {t("Написать")}
                      </a>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          </section>
        </div>

        <Panel as="aside" aria-labelledby="req-title" className="p-5 lg:sticky lg:top-24">
          <h2 id="req-title" className="text-base font-semibold text-ink">
            {t("Требования вакансии")}
          </h2>
          <h3 className="mt-4 text-sm font-medium text-ink-2">{t("Обязательные навыки")}</h3>
          <ul className="mt-2 flex flex-wrap gap-1.5">
            {vacancy.requiredSkills.map((s) => (
              <li key={s.name}>
                <Chip tone="primary">{tr(s.name)}</Chip>
              </li>
            ))}
          </ul>
          {vacancy.niceSkills.length > 0 && (
            <>
              <h3 className="mt-4 text-sm font-medium text-ink-2">{t("Будет плюсом")}</h3>
              <ul className="mt-2 flex flex-wrap gap-1.5">
                {vacancy.niceSkills.map((s) => (
                  <li key={s.name}>
                    <Chip>{tr(s.name)}</Chip>
                  </li>
                ))}
              </ul>
            </>
          )}
          <p className="mt-4 text-sm text-ink-2">
            {experienceRequirement(vacancy.minYears)}
            {vacancy.format && ` · ${tr(vacancy.format).toLowerCase()}`}
          </p>
        </Panel>
      </div>
    </Page>
  )
}
