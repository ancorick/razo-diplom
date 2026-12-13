export type Level = 'Junior' | 'Middle' | 'Senior'

export interface Skill {
  /** Display name, e.g. "TypeScript" */
  name: string
  /** Lower-case spellings searched in the text, the name itself included */
  aliases: string[]
}

/** Professional direction: groups the catalogue and the usage statistics. */
export const CATEGORIES = [
  'Frontend',
  'Backend',
  'Mobile',
  'Data и ML',
  'QA',
  'DevOps',
  'Дизайн',
  'Аналитика',
  'Менеджмент',
  'Другое',
] as const
export type Category = (typeof CATEGORIES)[number]

export interface Vacancy {
  id: string
  title: string
  category: Category
  level: Level
  team: string
  location: string
  format: 'Офис' | 'Гибрид' | 'Удалённо'
  summary: string
  requiredSkills: Skill[]
  niceSkills: Skill[]
  minYears: number
  requiresHigherEducation: boolean
  active: boolean
  createdAt: string
}

export type CriterionKey = 'required' | 'nice' | 'experience' | 'education' | 'structure' | 'letter'

export interface Criterion {
  key: CriterionKey
  label: string
  /** Share of the final score, sums to 100 across criteria */
  weight: number
  /** 0–100 */
  score: number
  detail: string
}

export type Band = 'high' | 'good' | 'partial' | 'low'

export type RecommendationPriority = 'high' | 'medium' | 'low'

export interface Recommendation {
  id: string
  priority: RecommendationPriority
  title: string
  text: string
  /** Rough upper bound of points the fix could add */
  gain: number
  target: 'resume' | 'letter'
}

export interface Analysis {
  score: number
  band: Band
  criteria: Criterion[]
  matchedRequired: string[]
  missingRequired: string[]
  matchedNice: string[]
  missingNice: string[]
  yearsDetected: number | null
  recommendations: Recommendation[]
  strengths: string[]
  risks: string[]
  analyzedAt: string
}

export type ApplicationStatus = 'new' | 'review' | 'invited' | 'rejected'

export interface Application {
  id: string
  vacancyId: string
  name: string
  email: string
  resumeFileName: string | null
  resumeText: string
  coverLetter: string
  analysis: Analysis
  status: ApplicationStatus
  submittedAt: string
  notes: string
  /** true for generated demo records */
  demo: boolean
}

export type Role = 'candidate' | 'hr' | 'admin'

/** Moderation state of an account (backend `users.status`). */
export type UserStatus = 'pending' | 'approved' | 'banned' | 'deleted'

export interface User {
  id: string
  name: string
  email: string
  role: Role
  status: UserStatus
  createdAt: string
  /** status === 'approved' */
  active: boolean
}

/* ---------- vacancies from outside the catalogue ---------- */

/** Where the vacancy of a check or a screening came from. */
export type VacancySource = 'catalog' | 'url' | 'text'

/** Everything a vacancy needs except what the catalogue assigns. */
export type VacancyDraft = Omit<Vacancy, 'id' | 'active' | 'createdAt'>

/** Raw vacancy as returned by `GET /api/vacancy?url=…` (see server/jobFetch.ts). */
export interface FetchedVacancy {
  url: string
  /** Host without www, e.g. "hh.ru" */
  site: string
  title: string
  company: string
  location: string
  /** Plain-text description, no HTML */
  text: string
  /** Skills the source lists explicitly (hh.ru key skills, JobPosting.skills); may be empty */
  keySkills: string[]
  /** Free-text experience requirement as the source words it, or '' */
  experience: string
  /** Free-text schedule / work format as the source words it, or '' */
  schedule: string
}

/** One analysis run by a candidate: the raw material of the usage statistics. */
export interface Check {
  id: string
  at: string
  source: VacancySource
  /** Catalogue vacancy id, null for url / text checks */
  vacancyId: string | null
  title: string
  category: Category
  score: number
  submitted: boolean
  url?: string
  /** Parsed requirements of a non-catalogue vacancy, so the admin can add it */
  draft?: VacancyDraft
  demo: boolean
}

/** A candidate who agreed to be found by recruiters. */
export interface PoolCandidate {
  id: string
  name: string
  email: string
  resumeFileName: string | null
  resumeText: string
  addedAt: string
  /** Vacancy of the latest check, for context in the list */
  lastTitle: string
  lastScore: number
  demo: boolean
}

export interface ScreeningResult {
  id: string
  name: string
  email: string | null
  fileName: string
  resumeText: string
  analysis: Analysis
}

/** HR batch comparison of several resumes against one vacancy. */
export interface Screening {
  id: string
  createdAt: string
  source: VacancySource
  url?: string
  vacancy: Vacancy
  results: ScreeningResult[]
}
