import { AlertCircle, FileText, FileUp, Loader2, Sparkles, Trash2 } from 'lucide-react'
import { useRef, useState, type DragEvent, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { createScreening, MAX_SCREENING_FILES, useApplications, useScreenings, useVacancies } from '../api'
import { HrHero } from '../components/hr/HrHero'
import { ScoreInline } from '../components/score'
import { Button, Chip, EmptyState, formatDate, Page, Panel } from '../components/ui'
import { VacancySource, type ChosenVacancy } from '../components/vacancy/VacancySource'
import { plural } from '../lib/analyzer'
import { ACCEPT, extractText, ExtractError, MAX_FILE_MB } from '../lib/extractText'
import type { VacancySource as SourceKind } from '../types'
import { t, localized, tr, nameOf } from '../i18n'

interface Item {
  id: string
  name: string
  status: 'reading' | 'ready' | 'error'
  text: string
  error?: string
}

const SOURCE_LABEL: Record<SourceKind, string> = localized(() => ({ catalog: t("из каталога"), url: t("по ссылке"), text: t("по тексту") }))
const DEMO_RESUMES = 5

let seq = 0
const nextId = () => `f${++seq}`

export default function HrScreening() {
  const vacancies = useVacancies().filter((v) => v.active)
  const applications = useApplications()
  const screenings = useScreenings()
  const navigate = useNavigate()
  const inputRef = useRef<HTMLInputElement>(null)
  const vacancyBlock = useRef<HTMLDivElement>(null)
  const [chosen, setChosen] = useState<ChosenVacancy | null>(null)
  const [items, setItems] = useState<Item[]>([])
  const [dragging, setDragging] = useState(false)
  const [errors, setErrors] = useState<{ vacancy?: string; files?: string; run?: string }>({})
  const [running, setRunning] = useState(false)
  const [announce, setAnnounce] = useState('')

  const ready = items.filter((i) => i.status === 'ready')
  const reading = items.some((i) => i.status === 'reading')

  function addFiles(list: FileList | null | undefined) {
    if (!list?.length) return
    const room = MAX_SCREENING_FILES - items.length
    const files = Array.from(list).slice(0, Math.max(room, 0))
    const skipped = list.length - files.length
    setErrors((e) => ({ ...e, files: skipped > 0 ? t("За один подбор можно сравнить до {0} резюме. Не добавлено файлов: {1}.", { 0: MAX_SCREENING_FILES, 1: skipped }) : undefined }))
    const fresh: Item[] = files.map((f) => ({ id: nextId(), name: f.name, status: 'reading', text: '' }))
    setItems((prev) => [...prev, ...fresh])
    setAnnounce(t("Добавлено файлов: {0}", { 0: files.length }))
    files.forEach((file, i) => {
      const id = fresh[i].id
      extractText(file).then(
        (text) => setItems((prev) => prev.map((it) => (it.id === id ? { ...it, status: 'ready', text } : it))),
        (err: unknown) =>
          setItems((prev) =>
            prev.map((it) => (it.id === id ? { ...it, status: 'error', error: err instanceof ExtractError ? err.message : t("Не удалось прочитать файл.") } : it)),
          ),
      )
    })
    if (inputRef.current) inputRef.current.value = ''
  }

  function addDemo() {
    const seen = new Set(items.map((i) => i.text))
    const demo: Item[] = []
    for (const a of applications) {
      if (demo.length >= Math.min(DEMO_RESUMES, MAX_SCREENING_FILES - items.length)) break
      if (seen.has(a.resumeText)) continue
      seen.add(a.resumeText)
      demo.push({ id: nextId(), name: a.resumeFileName ?? `${nameOf(a.name)}.txt`, status: 'ready', text: a.resumeText })
    }
    setItems((prev) => [...prev, ...demo])
    setErrors((e) => ({ ...e, files: undefined }))
    setAnnounce(t("Добавлено демо-резюме: {0}", { 0: demo.length }))
  }

  function remove(id: string) {
    setItems((prev) => prev.filter((i) => i.id !== id))
    setAnnounce(t("Файл убран из подбора"))
  }

  function onDrop(e: DragEvent) {
    e.preventDefault()
    setDragging(false)
    addFiles(e.dataTransfer.files)
  }

  async function run(e: FormEvent) {
    e.preventDefault()
    const next: typeof errors = {}
    if (!chosen) next.vacancy = t("Выберите вакансию из каталога, дайте ссылку на неё или вставьте текст")
    if (ready.length === 0) next.files = reading ? t("Дождитесь, пока файлы будут прочитаны") : t("Добавьте хотя бы одно резюме")
    setErrors(next)
    if (!chosen) {
      vacancyBlock.current?.scrollIntoView({ block: 'center' })
      vacancyBlock.current?.querySelector<HTMLElement>('[data-vacancy-radio], input, textarea')?.focus({ preventScroll: true })
      return
    }
    if (next.files) {
      inputRef.current?.focus()
      return
    }
    setRunning(true)
    try {
      const screening = await createScreening(
        chosen.vacancy,
        chosen.origin,
        ready.map((i) => ({ fileName: i.name, text: i.text })),
      )
      navigate(`/hr/screening/${screening.id}`)
    } catch (err) {
      setErrors({ run: err instanceof Error ? err.message : t("Не удалось выполнить подбор") })
      setRunning(false)
    }
  }

  return (
    <Page>
      <HrHero
        title={t("Подбор по вакансии")}
        lead={t("Дайте вакансию с любой площадки и загрузите резюме кандидатов — система сравнит их и покажет, кто подходит лучше.")}
      />

      <form noValidate onSubmit={run} className="grid items-start gap-6 lg:grid-cols-2">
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
              legend={t("Вакансия")}
              hint={t("Под эту вакансию будут оценены все загруженные резюме.")}
            />
          </div>
        </Panel>

        <div className="flex flex-col gap-6">
          <Panel className="p-5 sm:p-6">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold text-ink">{t("Резюме кандидатов")}</h2>
                <p id="files-help" className="mt-1 text-sm text-ink-2">
                  {t("PDF, DOCX или TXT до")} {MAX_FILE_MB} {t("МБ, до")} {MAX_SCREENING_FILES} {t("файлов. Файлы не покидают ваш браузер.")}
                </p>
              </div>
              <span className="tabular text-sm font-medium text-ink-2">
                {items.length} {t("из")} {MAX_SCREENING_FILES}
              </span>
            </div>

            {errors.files && (
              <p id="files-error" role="alert" className="mt-3 flex items-start gap-2 text-sm font-medium text-bad">
                <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                {errors.files}
              </p>
            )}

            <div
              onDragOver={(e) => {
                e.preventDefault()
                setDragging(true)
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={onDrop}
              className={`mt-4 flex flex-col items-center gap-3 rounded-lg border-2 border-dashed px-4 py-8 text-center transition-colors duration-150 ${
                dragging ? 'border-primary bg-primary-soft' : 'border-line-strong bg-canvas'
              }`}
            >
              <span className="tile-lilac flex size-12 items-center justify-center rounded-full text-ink" aria-hidden="true">
                <FileUp className="size-6" />
              </span>
              <p className="text-ink">{t("Перетащите файлы сюда или выберите их на компьютере")}</p>
              <div className="flex flex-wrap justify-center gap-2">
                <input
                  ref={inputRef}
                  id="screening-files"
                  type="file"
                  multiple
                  accept={ACCEPT}
                  className="peer sr-only"
                  aria-describedby={`files-help${errors.files ? ' files-error' : ''}`}
                  onChange={(e) => addFiles(e.target.files)}
                />
                <label
                  htmlFor="screening-files"
                  className="inline-flex h-11 cursor-pointer items-center justify-center gap-2 rounded-full border border-line-strong bg-surface px-5 text-[0.9375rem] font-medium text-ink transition-colors duration-150 hover:border-primary hover:bg-primary-soft hover:text-primary-ink peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-primary"
                >
                  {t("Выбрать файлы")}
                </label>
                {applications.length > 0 && items.length < MAX_SCREENING_FILES && (
                  <Button variant="ghost" onClick={addDemo}>
                    {t("Добавить")} {DEMO_RESUMES} {t("демо-резюме")}
                  </Button>
                )}
              </div>
            </div>

            <p className="sr-only" role="status" aria-live="polite">
              {announce}
            </p>

            {items.length > 0 && (
              <ul className="stagger mt-4 flex flex-col gap-2" aria-label={t("Добавленные резюме")}>
                {items.map((it) => (
                  <li key={it.id} className="flex items-center gap-3 rounded-md border border-line bg-canvas px-3 py-2.5">
                    <span className="tile-lilac flex size-9 shrink-0 items-center justify-center rounded-full text-ink" aria-hidden="true">
                      {it.status === 'reading' ? <Loader2 className="size-4 animate-spin" /> : <FileText className="size-4" />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium text-ink" title={it.name}>
                        {it.name}
                      </p>
                      <p className={`text-sm ${it.status === 'error' ? 'font-medium text-bad' : 'text-ink-2'}`}>
                        {it.status === 'reading' && t("Читаю файл…")}
                        {it.status === 'ready' && <span className="tabular">{t("Прочитано:")} {it.text.trim().split(/\s+/).length} {t("слов")}</span>}
                        {it.status === 'error' && it.error}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => remove(it.id)}
                      aria-label={t("Убрать {0}", { 0: it.name })}
                      className="flex size-10 shrink-0 items-center justify-center rounded-full text-ink-2 transition-colors duration-150 hover:bg-bad-soft hover:text-bad-ink"
                    >
                      <Trash2 className="size-4" aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          {errors.run && (
            <p role="alert" className="text-sm font-medium text-bad">
              {errors.run}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" variant="go" className="h-12 px-6 text-base" loading={running} disabled={reading}>
              {!running && <Sparkles className="size-5" aria-hidden="true" />}
              {ready.length > 1 ? t("Сравнить {0} резюме", { 0: ready.length }) : t("Сравнить резюме")}
            </Button>
            {reading && <span className="text-sm text-ink-2">{t("Файлы ещё читаются…")}</span>}
          </div>
        </div>
      </form>

      <section aria-labelledby="history" className="mt-8">
        <h2 id="history" className="px-1 text-xl font-semibold text-ink">
          {t("Прошлые подборы")}
        </h2>
        <Panel as="div" className="mt-4 overflow-hidden">
          {screenings.length === 0 ? (
            <EmptyState title={t("Подборов пока нет")} text={t("Сравните несколько резюме под одну вакансию — результат сохранится здесь, и к нему можно будет вернуться.")} />
          ) : (
            <ul className="divide-y divide-line">
              {screenings.map((s) => {
                const best = s.results[0]
                return (
                  <li key={s.id}>
                    <Link to={`/hr/screening/${s.id}`} className="flex flex-wrap items-center gap-x-6 gap-y-2 px-5 py-4 transition-colors duration-150 hover:bg-canvas">
                      <span className="min-w-0 flex-1 basis-56">
                        <span className="block font-medium text-ink [overflow-wrap:anywhere]">{tr(s.vacancy.title)}</span>
                        <span className="tabular block text-sm text-ink-2">
                          {formatDate(s.createdAt, true)} · {s.results.length} {plural(s.results.length, 'резюме', 'резюме', 'резюме')} {t("· вакансия")} {SOURCE_LABEL[s.source]}
                        </span>
                      </span>
                      {best && (
                        <span className="flex items-center gap-3">
                          <Chip tone="primary">{t("Лучший:")} {nameOf(best.name)}</Chip>
                          <ScoreInline score={best.analysis.score} />
                        </span>
                      )}
                    </Link>
                  </li>
                )
              })}
            </ul>
          )}
        </Panel>
      </section>
    </Page>
  )
}
