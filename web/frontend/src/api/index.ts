/**
 * Data access layer: writes go to the backend (web/backend), reads come from the client cache in
 * lib/store which is filled from the backend. The resume analysis itself runs in the browser.
 *
 * Reading hooks (`useVacancies`, `useApplications`, ...) are reactive; writes
 * are async functions so callers already handle latency and errors.
 */
import { analyzeResume as runAnalysis, extractEmail, guessName } from '../lib/analyzer'
import { parseVacancy, type VacancyHints } from '../lib/parseVacancy'
import { api } from '../lib/http'
import { APP_TO_API, getState, loadAll, setState, toApplication, toCheck, toPool, toScreening, toUser, toVacancy as vacancyFromApi, useDb } from '../lib/store'
import type {
  Analysis,
  Application,
  ApplicationStatus,
  FetchedVacancy,
  PoolCandidate,
  Screening,
  ScreeningResult,
  UserStatus,
  Vacancy,
  VacancyDraft,
  VacancySource,
} from '../types'
import { t, tr } from '../i18n'

type Row = Parameters<typeof vacancyFromApi>[0]

function uid(prefix: string) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`
}

/** Keeps stored records reasonably small. */
const MAX_STORED_RESUME_CHARS = 20_000
export const MAX_SCREENING_FILES = 20
export const POOL_MATCH_MIN_SCORE = 60

/* ---------- reads ---------- */

export const useVacancies = () => useDb((s) => s.vacancies)
export const useApplications = () => useDb((s) => s.applications)
export const useUsers = () => useDb((s) => s.users)
export const useChecks = () => useDb((s) => s.checks)
export const usePool = () => useDb((s) => s.pool)
export const useScreenings = () => useDb((s) => s.screenings)
export const useApplication = (id: string | undefined) =>
  useDb((s) => s.applications.find((a) => a.id === id))
export const useScreening = (id: string | undefined) =>
  useDb((s) => s.screenings.find((x) => x.id === id))

export function getVacancy(id: string): Vacancy | undefined {
  return getState().vacancies.find((v) => v.id === id)
}

/* ---------- vacancies from outside the catalogue ---------- */

/** Where the vacancy being analysed came from; stored with every check. */
export interface VacancyOrigin {
  source: VacancySource
  url?: string
}

/** A vacancy that lives only inside one check or screening, never in the catalogue. */
export function vacancyFromDraft(draft: VacancyDraft): Vacancy {
  return { ...draft, id: uid('x'), active: true, createdAt: new Date().toISOString() }
}

export function draftOf(vacancy: Vacancy): VacancyDraft {
  const { id: _id, active: _active, createdAt: _createdAt, ...draft } = vacancy
  return draft
}

const noRequirements = () =>
  t("В описании не нашлось навыков, по которым можно сравнить резюме. Добавьте требования вручную или вставьте более полный текст вакансии.")

function toVacancy(text: string, hints?: VacancyHints): Vacancy {
  const draft = parseVacancy(text, hints)
  if (draft.requiredSkills.length === 0) throw new Error(noRequirements())
  return vacancyFromDraft(draft)
}

/** Builds a vacancy from pasted text. */
export async function vacancyFromText(text: string): Promise<Vacancy> {
  if (text.trim().length < 80) throw new Error(t("Слишком короткое описание. Вставьте текст вакансии целиком: задачи и требования."))
  return toVacancy(text)
}

/**
 * Downloads a vacancy page through the app server (a browser cannot read
 * other sites directly) and parses its requirements.
 */
export async function vacancyFromUrl(rawUrl: string): Promise<{ vacancy: Vacancy; site: string; url: string }> {
  const url = rawUrl.trim()
  if (!/^https?:\/\/\S+\.\S+/i.test(url)) throw new Error(t("Укажите ссылку на вакансию, начинающуюся с http:// или https://"))

  let response: Response
  try {
    response = await fetch(`/api/vacancy?url=${encodeURIComponent(url)}`, { headers: { Accept: 'application/json' } })
  } catch {
    throw new Error(t("Нет связи с сервером приложения. Проверьте, что он запущен, или вставьте текст вакансии вручную."))
  }
  const isJson = (response.headers.get('content-type') ?? '').includes('application/json')
  if (!isJson) {
    // a static build has no server part: the request falls through to index.html
    throw new Error(t("Загрузка по ссылке работает, когда приложение запущено командой npm run dev. Сейчас вставьте текст вакансии вручную."))
  }
  const body = (await response.json()) as FetchedVacancy | { error?: string }
  if (!response.ok || 'error' in body) {
    throw new Error(('error' in body && body.error && tr(body.error)) || t("Не удалось получить вакансию по ссылке. Вставьте её текст вручную."))
  }
  const fetched = body as FetchedVacancy
  const vacancy = toVacancy(fetched.text, {
    title: fetched.title,
    company: fetched.company,
    location: fetched.location,
    keySkills: fetched.keySkills,
    experience: fetched.experience,
    schedule: fetched.schedule,
  })
  return { vacancy, site: fetched.site, url: fetched.url }
}

/* ---------- candidate ---------- */

export interface AnalysisRun {
  analysis: Analysis
  /** id of the stored check, to mark it as submitted later */
  checkId: string
}

/** Analyses the resume against any vacancy and records the check for the statistics. */
export async function analyzeResume(vacancy: Vacancy, origin: VacancyOrigin, resumeText: string, coverLetter: string): Promise<AnalysisRun> {
  if (resumeText.trim().length < 30) throw new Error(t("В резюме слишком мало текста для анализа"))
  if (origin.source === 'catalog' && !getVacancy(vacancy.id)) throw new Error(t("Вакансия не найдена или закрыта"))
  const analysis = runAnalysis(vacancy, resumeText, coverLetter)
  let checkId = ''
  try {
    const row = await api<Row>('POST', '/checks', {
      source: origin.source,
      vacancyId: origin.source === 'catalog' ? Number(vacancy.id) : null,
      title: vacancy.title,
      category: vacancy.category,
      score: analysis.score,
      url: origin.url ?? null,
      draft: origin.source === 'catalog' ? null : draftOf(vacancy),
    })
    checkId = row.id
    const check = toCheck(row)
    setState((s) => (s.session?.role === 'admin' ? { ...s, checks: [check, ...s.checks] } : s))
  } catch {
    // statistics are best-effort: an unreachable server must not block the analysis itself
  }
  return { analysis, checkId }
}

export interface VacancySuggestion {
  vacancy: Vacancy
  score: number
}

/** Other open catalogue vacancies this resume fits, best first. */
export function suggestVacancies(resumeText: string, coverLetter: string, excludeId: string | null, limit = 3): VacancySuggestion[] {
  return getState()
    .vacancies.filter((v) => v.active && v.id !== excludeId)
    .map((vacancy) => ({ vacancy, score: runAnalysis(vacancy, resumeText, coverLetter).score }))
    .filter((s) => s.score >= 40)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
}

interface PoolEntry {
  name: string
  email: string
  resumeFileName: string | null
  resumeText: string
  lastTitle: string
  lastScore: number
}

/** HR lists see the change at once; candidates cannot read the base anyway. */
function putPool(candidate: PoolCandidate) {
  setState((s) =>
    s.session?.role === 'hr' || s.session?.role === 'admin'
      ? { ...s, pool: [candidate, ...s.pool.filter((p) => p.email.toLowerCase() !== candidate.email.toLowerCase())] }
      : s,
  )
}

export interface SubmitPayload {
  vacancyId: string
  name: string
  email: string
  resumeFileName: string | null
  resumeText: string
  coverLetter: string
  analysis: Analysis
  checkId?: string
  /** the candidate agreed to be found by recruiters for other vacancies */
  joinPool: boolean
}

export async function submitApplication(payload: SubmitPayload): Promise<Application> {
  const vacancy = getVacancy(payload.vacancyId)
  if (!vacancy) throw new Error(t("Вакансия не найдена или закрыта"))
  const row = await api<Row>('POST', '/applications', {
    vacancyId: Number(payload.vacancyId),
    name: payload.name.trim(),
    email: payload.email.trim(),
    resumeFileName: payload.resumeFileName,
    resumeText: payload.resumeText.slice(0, MAX_STORED_RESUME_CHARS),
    coverLetter: payload.coverLetter,
    analysis: payload.analysis,
    checkId: payload.checkId || undefined,
    joinPool: payload.joinPool,
  })
  const app = toApplication(row)
  setState((s) => ({
    ...s,
    applications: s.session?.role === 'hr' || s.session?.role === 'admin' ? [app, ...s.applications] : s.applications,
    checks: s.checks.map((c) => (c.id === payload.checkId ? { ...c, submitted: true } : c)),
  }))
  if (payload.joinPool && (getState().session?.role === 'hr' || getState().session?.role === 'admin')) await loadAll()
  return app
}

/** Adds the candidate to the talent base without applying to a catalogue vacancy. */
export async function joinPool(entry: PoolEntry): Promise<void> {
  const row = await api<Row>('POST', '/pool', {
    ...entry,
    name: entry.name.trim(),
    email: entry.email.trim(),
    resumeText: entry.resumeText.slice(0, MAX_STORED_RESUME_CHARS),
  })
  putPool(toPool(row))
}

/* ---------- HR ---------- */

export async function updateApplication(id: string, patch: Partial<Pick<Application, 'status' | 'notes'>>) {
  let row: Row | undefined
  if (patch.status) row = await api<Row>('PATCH', `/applications/${id}/status`, { status: APP_TO_API[patch.status] })
  if (patch.notes !== undefined) row = await api<Row>('PATCH', `/applications/${id}`, { notes: patch.notes })
  if (!row) return
  const app = toApplication(row)
  setState((s) => ({ ...s, applications: s.applications.map((a) => (a.id === id ? app : a)) }))
}

export const setStatus = (id: string, status: ApplicationStatus) => updateApplication(id, { status })

export interface ScreeningInput {
  fileName: string
  text: string
}

/** Compares several resumes against one vacancy and stores the ranking. */
export async function createScreening(vacancy: Vacancy, origin: VacancyOrigin, resumes: ScreeningInput[]): Promise<Screening> {
  if (resumes.length === 0) throw new Error(t("Добавьте хотя бы одно резюме"))
  if (resumes.length > MAX_SCREENING_FILES) throw new Error(t("За один подбор можно сравнить до {0} резюме", { 0: MAX_SCREENING_FILES }))
  const now = new Date()
  const results: ScreeningResult[] = resumes
    .map((r) => ({
      id: uid('r'),
      name: guessName(r.text) ?? r.fileName.replace(/\.[^.]+$/, ''),
      email: extractEmail(r.text),
      fileName: r.fileName,
      resumeText: r.text.slice(0, MAX_STORED_RESUME_CHARS),
      analysis: runAnalysis(vacancy, r.text, '', now, { letter: false }),
    }))
    .sort((a, b) => b.analysis.score - a.analysis.score)
  const row = await api<Row>('POST', '/screenings', { source: origin.source, url: origin.url ?? null, vacancy, results })
  const screening = toScreening(row)
  setState((s) => ({ ...s, screenings: [screening, ...s.screenings] }))
  return screening
}

export async function deleteScreening(id: string) {
  await api('DELETE', `/screenings/${id}`)
  setState((s) => ({ ...s, screenings: s.screenings.filter((x) => x.id !== id) }))
}

export interface PoolMatch {
  candidate: PoolCandidate
  analysis: Analysis
}

/** People from the talent base who fit the vacancy, best first. Resumes only, no letter. */
export function matchPool(vacancy: Vacancy, pool: PoolCandidate[], excludeEmails: string[] = [], minScore = POOL_MATCH_MIN_SCORE): PoolMatch[] {
  const skip = new Set(excludeEmails.map((e) => e.toLowerCase()))
  return pool
    .filter((p) => !skip.has(p.email.toLowerCase()))
    .map((candidate) => ({ candidate, analysis: runAnalysis(vacancy, candidate.resumeText, '', new Date(), { letter: false }) }))
    .filter((m) => m.analysis.score >= minScore)
    .sort((a, b) => b.analysis.score - a.analysis.score)
}

export async function removeFromPool(id: string) {
  await api('DELETE', `/pool/${id}`)
  setState((s) => ({ ...s, pool: s.pool.filter((p) => p.id !== id) }))
}

/* ---------- admin ---------- */

export async function saveVacancy(vacancy: VacancyDraft & { id?: string; active: boolean }): Promise<Vacancy> {
  const { id, active, ...draft } = vacancy
  const body = { ...draft, status: active ? 'approved' : 'archived' }
  const existing = id ? getVacancy(id) : undefined
  const saved = vacancyFromApi(existing ? await api<Row>('PUT', `/vacancies/${existing.id}`, body) : await api<Row>('POST', '/vacancies', body))
  setState((s) => ({
    ...s,
    vacancies: existing ? s.vacancies.map((v) => (v.id === saved.id ? saved : v)) : [saved, ...s.vacancies],
  }))
  return saved
}

/** Soft delete: the vacancy gets status "deleted" and leaves the catalogue; the admin still sees it via the API. */
export async function deleteVacancy(id: string) {
  await api('DELETE', `/vacancies/${id}`)
  setState((s) => ({
    ...s,
    vacancies: s.vacancies.filter((v) => v.id !== id),
    applications: s.applications.filter((a) => a.vacancyId !== id),
  }))
}

export async function setUserStatus(id: string, status: UserStatus) {
  const user = status === 'deleted' ? toUser(await api<Row>('DELETE', `/users/${id}`)) : toUser(await api<Row>('PATCH', `/users/${id}/status`, { status }))
  setState((s) => ({ ...s, users: s.users.map((u) => (u.id === id ? user : u)) }))
}

export const setUserActive = (id: string, active: boolean) => setUserStatus(id, active ? 'approved' : 'banned')

/** Admin: wipe the database and load the demo dataset again. */
export async function resetDemo() {
  await api('POST', '/admin/reset')
  await loadAll()
}
