import { Check, CheckCircle2, Sparkles } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { analyzeResume, joinPool, submitApplication, suggestVacancies, useVacancies, type AnalysisRun, type VacancySuggestion } from '../api'
import { AnalysisProgress } from '../components/candidate/AnalysisProgress'
import { ResultView } from '../components/candidate/ResultView'
import { ResumeInput, type ResumeValue } from '../components/candidate/ResumeInput'
import { SubmitForm } from '../components/candidate/SubmitForm'
import { Button, ButtonLink, Page, PageHero, Panel } from '../components/ui'
import { VacancySource, type ChosenVacancy } from '../components/vacancy/VacancySource'
import { SAMPLE_LETTER, SAMPLE_RESUME } from '../data/seed'
import { useSession } from '../lib/auth'
import { BAND_LABEL, extractEmail, guessName, plural } from '../lib/analyzer'
import type { Vacancy } from '../types'
import { t, localized, tr } from '../i18n'

type Step = 'input' | 'analyzing' | 'result' | 'sent'

const STEPS: Array<{ key: Step[]; label: string }> = localized(() => ([
  { key: ['input'], label: t("Вакансия и резюме") },
  { key: ['analyzing', 'result'], label: t("Оценка и советы") },
  { key: ['sent'], label: t("Отклик") },
]))

/** Sits on the indigo band: everything here is white on indigo. */
function Stepper({ step }: { step: Step }) {
  const currentIndex = STEPS.findIndex((s) => s.key.includes(step))
  return (
    <ol className="flex items-center gap-2 text-sm" aria-label={t("Шаги")}>
      {STEPS.map((s, i) => {
        const state = i < currentIndex ? 'done' : i === currentIndex ? 'current' : 'next'
        return (
          <li key={s.label} className="flex min-w-0 flex-1 items-center gap-2" aria-current={state === 'current' ? 'step' : undefined}>
            <span
              className={`tabular flex size-8 shrink-0 items-center justify-center rounded-full text-sm font-semibold ${
                state === 'next' ? 'glass-on-band text-white' : 'bg-white text-[#312c85]'
              }`}
            >
              {state === 'done' ? <Check className="size-4" strokeWidth={3} aria-hidden="true" /> : <span aria-hidden="true">{i + 1}</span>}
            </span>
            <span className={`truncate text-white ${state === 'current' ? 'font-semibold' : 'sr-only sm:not-sr-only'}`}>
              <span className="sr-only">{t("Шаг")} {i + 1}: </span>
              {s.label}
              {state === 'done' && <span className="sr-only"> {t("— выполнен")}</span>}
            </span>
            {i < STEPS.length - 1 && <span className="h-px min-w-4 flex-1 bg-white/40" aria-hidden="true" />}
          </li>
        )
      })}
    </ol>
  )
}

type Sent = { kind: 'apply'; id: string; email: string; score: number } | { kind: 'pool'; email: string; score: number }

export default function Candidate() {
  const vacancies = useVacancies().filter((v) => v.active)
  const user = useSession()
  const navigate = useNavigate()
  // uploading a resume needs an account: send guests to sign in / sign up and back here
  const requireAuth = () => {
    if (user) return false
    navigate('/login?next=%2Fcandidate&reason=resume&tab=register')
    return true
  }
  const [step, setStep] = useState<Step>('input')
  const [chosen, setChosen] = useState<ChosenVacancy | null>(null)
  const [resume, setResume] = useState<ResumeValue>({ fileName: null, fileSize: null, text: '' })
  const [letter, setLetter] = useState('')
  const [errors, setErrors] = useState<{ vacancy?: string; resume?: string; analyze?: string }>({})
  const [run, setRun] = useState<AnalysisRun | null>(null)
  const [suggestions, setSuggestions] = useState<VacancySuggestion[]>([])
  const [sent, setSent] = useState<Sent | null>(null)
  const pending = useRef<AnalysisRun | null>(null)
  // snapshot so results stay readable even if the vacancy is closed meanwhile
  const [analyzed, setAnalyzed] = useState<ChosenVacancy | null>(null)
  const sentHeading = useRef<HTMLHeadingElement>(null)
  const vacancyBlock = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (step === 'sent') sentHeading.current?.focus()
  }, [step])

  async function analyze(target: ChosenVacancy) {
    try {
      pending.current = await analyzeResume(target.vacancy, target.origin, resume.text, letter)
      setSuggestions(suggestVacancies(resume.text, letter, target.origin.source === 'catalog' ? target.vacancy.id : null))
      setAnalyzed(target)
      setStep('analyzing')
    } catch (err) {
      setStep('input')
      setErrors({ analyze: err instanceof Error ? err.message : t("Не удалось выполнить анализ") })
    }
  }

  async function startAnalysis(e: FormEvent) {
    e.preventDefault()
    if (requireAuth()) return
    const next: typeof errors = {}
    if (!chosen) next.vacancy = t("Выберите вакансию из каталога, дайте ссылку на неё или вставьте текст")
    if (resume.text.trim().length < 30) next.resume = t("Загрузите файл резюме или вставьте его текст")
    setErrors(next)
    if (!chosen) {
      vacancyBlock.current?.scrollIntoView({ block: 'center' })
      vacancyBlock.current?.querySelector<HTMLElement>('[data-vacancy-radio], input, textarea')?.focus({ preventScroll: true })
      return
    }
    if (next.resume) {
      document.getElementById('resume-block')?.scrollIntoView({ block: 'center' })
      return
    }
    await analyze(chosen)
  }

  function pickSuggestion(vacancy: Vacancy) {
    const target: ChosenVacancy = { vacancy, origin: { source: 'catalog' } }
    setChosen(target)
    void analyze(target)
  }

  function fillSample() {
    const sample = vacancies.find((v) => v.id === 'v-frontend') ?? vacancies[0]
    setChosen(sample ? { vacancy: sample, origin: { source: 'catalog' } } : null)
    setResume({ fileName: null, fileSize: null, text: SAMPLE_RESUME })
    setLetter(SAMPLE_LETTER)
    setErrors({})
  }

  function resetAll() {
    setStep('input')
    setChosen(null)
    setResume({ fileName: null, fileSize: null, text: '' })
    setLetter('')
    setRun(null)
    setSent(null)
  }

  const fromCatalog = analyzed?.origin.source === 'catalog'

  return (
    <Page>
      <PageHero
        title={t("Проверка резюме")}
        lead={t("Выберите вакансию из каталога или с любой площадки, загрузите резюме и получите оценку соответствия с советами — до того, как отправите отклик.")}
      >
        <Stepper step={step} />
      </PageHero>

      {/* each step crossfades in */}
      <div key={step} className="page-enter">

      {step === 'input' && (
        <form noValidate onSubmit={startAnalysis} className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <Panel className="p-5 sm:p-6">
            <div ref={vacancyBlock}>
              <VacancySource
                vacancies={vacancies}
                value={chosen}
                onChange={(v) => {
                  setChosen(v)
                  setErrors((e) => ({ ...e, vacancy: undefined }))
                }}
                error={errors.vacancy}
              />
            </div>
          </Panel>

          <div className="flex flex-col gap-6">
            <Panel className="p-5 sm:p-6">
              <div id="resume-block">
                <ResumeInput value={resume} onChange={(v) => { setResume(v); setErrors((e) => ({ ...e, resume: undefined })) }} error={errors.resume} requireAuth={requireAuth} />
              </div>
            </Panel>

            <Panel className="p-5 sm:p-6">
              <label htmlFor="letter" className="text-lg font-semibold text-ink">
                {t("Сопроводительное письмо")}
              </label>
              <p id="letter-help" className="mt-1 text-sm text-ink-2">
                {t("Необязательно, но влияет на оценку. Оптимально 500–1500 символов: мотивация и релевантный опыт.")}
              </p>
              <textarea
                id="letter"
                className="field mt-4 min-h-40"
                aria-describedby="letter-help letter-count"
                placeholder={t("Здравствуйте! Меня заинтересовала вакансия…")}
                value={letter}
                onChange={(e) => setLetter(e.target.value)}
              />
              <p id="letter-count" className="tabular mt-1.5 text-sm text-ink-2">
                {letter.trim().length} {plural(letter.trim().length, 'символ', 'символа', 'символов')}
              </p>
            </Panel>

            {errors.analyze && (
              <p role="alert" className="text-sm font-medium text-bad">
                {errors.analyze}
              </p>
            )}
            <div className="flex flex-wrap items-center gap-3">
              <Button type="submit" variant="go" className="h-12 px-6 text-base">
                <Sparkles className="size-5" aria-hidden="true" />
                {t("Проверить резюме")}
              </Button>
              <Button variant="ghost" onClick={fillSample}>
                {t("Заполнить примером")}
              </Button>
            </div>
          </div>
        </form>
      )}

      {step === 'analyzing' && analyzed && (
        <AnalysisProgress
          vacancyTitle={tr(analyzed.vacancy.title)}
          onCancel={() => setStep('input')}
          onDone={() => {
            setRun(pending.current)
            setStep('result')
          }}
        />
      )}

      {step === 'result' && run && analyzed && (
        <ResultView analysis={run.analysis} vacancy={analyzed.vacancy} onEdit={() => setStep('input')} suggestions={suggestions} onPickSuggestion={pickSuggestion}>
          <SubmitForm
            key={run.checkId}
            mode={fromCatalog ? 'apply' : 'pool'}
            initial={{ name: user?.name ?? guessName(resume.text) ?? '', email: user?.email ?? extractEmail(resume.text) ?? '' }}
            lowScore={run.analysis.score < 40}
            onSubmit={async (v) => {
              if (fromCatalog) {
                const app = await submitApplication({
                  vacancyId: analyzed.vacancy.id,
                  name: v.name,
                  email: v.email,
                  resumeFileName: resume.fileName,
                  resumeText: resume.text,
                  coverLetter: letter,
                  analysis: run.analysis,
                  checkId: run.checkId,
                  joinPool: v.joinPool,
                })
                setSent({ kind: 'apply', id: app.id, email: app.email, score: app.analysis.score })
              } else {
                await joinPool({
                  name: v.name,
                  email: v.email,
                  resumeFileName: resume.fileName,
                  resumeText: resume.text,
                  lastTitle: analyzed.vacancy.title,
                  lastScore: run.analysis.score,
                })
                setSent({ kind: 'pool', email: v.email, score: run.analysis.score })
              }
              setStep('sent')
            }}
          />
        </ResultView>
      )}

      {step === 'sent' && sent && analyzed && run && (
        <Panel className="rise-in mx-auto max-w-xl p-6 sm:p-8">
          <CheckCircle2 className="size-10 text-go" aria-hidden="true" />
          <h2 ref={sentHeading} tabIndex={-1} className="mt-4 text-xl font-semibold text-ink outline-none">
            {sent.kind === 'apply' ? t("Отклик отправлен") : t("Резюме сохранено в базе кандидатов")}
          </h2>
          {sent.kind === 'apply' ? (
            <p className="mt-2 text-ink-2">
              {t("Вакансия «")}{tr(analyzed.vacancy.title)}{t("». Ваша оценка —")} <span className="tabular font-semibold text-ink">{sent.score}</span> {t("из 100,")}{' '}
              {BAND_LABEL[run.analysis.band].toLowerCase()}{t(". Рекрутер свяжется с вами по адресу")} {sent.email}.
            </p>
          ) : (
            <p className="mt-2 text-ink-2">
              {t("Рекрутеры увидят ваше резюме, когда будут искать специалистов под похожие вакансии, и напишут на")} {sent.email}{t(". Оценка для «")}{tr(analyzed.vacancy.title)}» —{' '}
              <span className="tabular font-semibold text-ink">{sent.score}</span> {t("из 100.")}
            </p>
          )}
          <div className="mt-6 flex flex-wrap gap-3">
            <ButtonLink
              to={sent.kind === 'apply' ? `/hr/${sent.id}` : '/hr/pool'}
              variant="primary"
              className="h-auto min-h-11 whitespace-normal py-2 text-center"
            >
              {sent.kind === 'apply' ? t("Посмотреть, как отклик видит HR") : t("Посмотреть базу глазами HR")}
            </ButtonLink>
            <Button variant="secondary" onClick={resetAll} className="h-auto min-h-11 whitespace-normal py-2 text-center">
              {t("Проверить другое резюме")}
            </Button>
          </div>
        </Panel>
      )}
      </div>
    </Page>
  )
}
