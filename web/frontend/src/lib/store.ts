/**
 * Client cache of the backend data. Pages never touch it directly; they go through `src/api`.
 * What gets loaded depends on the signed-in role: guests and candidates see the catalogue,
 * HR also applications, the talent base and screenings, the admin everything.
 */
import { useSyncExternalStore } from 'react'
import type { Application, ApplicationStatus, Check, PoolCandidate, Role, Screening, User, UserStatus, Vacancy } from '../types'
import { api, getToken, OfflineError, setToken, type Page } from './http'

export interface DbState {
  vacancies: Vacancy[]
  applications: Application[]
  users: User[]
  /** every analysis a candidate ran: source of the usage statistics */
  checks: Check[]
  /** candidates who agreed to be found by recruiters */
  pool: PoolCandidate[]
  /** HR batch comparisons */
  screenings: Screening[]
  /** signed-in account, null for a guest */
  session: User | null
  /** false until the session and the first data load have finished */
  ready: boolean
  /** set when the backend cannot be reached */
  offline: boolean
}

const EMPTY: DbState = { vacancies: [], applications: [], users: [], checks: [], pool: [], screenings: [], session: null, ready: false, offline: false }

let state: DbState = EMPTY
const listeners = new Set<() => void>()
const notify = () => listeners.forEach((l) => l())

export function getState(): DbState {
  return state
}

export function setState(update: (s: DbState) => DbState) {
  state = update(state)
  notify()
}

/* ---------- backend ↔ frontend shapes ---------- */

type ApiRow = Record<string, unknown> & { id: string; createdAt: string }

const APP_FROM_API: Record<string, ApplicationStatus> = { pending: 'new', reviewing: 'review', approved: 'invited', rejected: 'rejected' }
export const APP_TO_API: Record<ApplicationStatus, string> = { new: 'pending', review: 'reviewing', invited: 'approved', rejected: 'rejected' }

export function toVacancy(r: ApiRow): Vacancy {
  const { status, createdBy: _by, updatedAt: _u, ...rest } = r
  return { ...(rest as unknown as Vacancy), active: status === 'approved' }
}

export function toApplication(r: ApiRow): Application {
  const { status, createdAt, userId: _uid, score: _score, updatedAt: _u, ...rest } = r
  return { ...(rest as unknown as Application), status: APP_FROM_API[status as string] ?? 'new', submittedAt: createdAt }
}

export function toUser(r: ApiRow): User {
  return { ...(r as unknown as User), status: r.status as UserStatus, active: r.status === 'approved' }
}

export function toCheck(r: ApiRow): Check {
  const { createdAt, updatedAt: _u, ...rest } = r
  return { ...(rest as unknown as Check), at: createdAt, url: (r.url as string | null) ?? undefined, draft: (r.draft as Check['draft'] | null) ?? undefined }
}

export function toPool(r: ApiRow): PoolCandidate {
  const { createdAt: _c, updatedAt, ...rest } = r
  return { ...(rest as unknown as PoolCandidate), addedAt: updatedAt as string }
}

export function toScreening(r: ApiRow): Screening {
  const { createdBy: _by, updatedAt: _u, ...rest } = r
  return { ...(rest as unknown as Screening), url: (r.url as string | null) ?? undefined }
}

const list = async <T>(path: string, map: (r: ApiRow) => T): Promise<T[]> => (await api<Page<ApiRow>>('GET', path)).data.map(map)

/** Loads everything the current role may see. */
export async function loadAll(role: Role | null = state.session?.role ?? null) {
  const hr = role === 'hr' || role === 'admin'
  const admin = role === 'admin'
  try {
    const [vacancies, applications, pool, screenings, users, checks] = await Promise.all([
      // soft-deleted vacancies stay in the database for the admin's audit, not in the working lists
      list('/vacancies', (r) => r).then((rows) => rows.filter((r) => r.status !== 'deleted').map(toVacancy)),
      hr ? list('/applications', (r) => r).then((rows) => rows.filter((r) => r.status !== 'deleted').map(toApplication)) : [],
      hr ? list('/pool', toPool) : [],
      hr ? list('/screenings', toScreening) : [],
      admin ? list('/users', toUser) : [],
      admin ? list('/checks', toCheck) : [],
    ])
    setState((s) => ({
      ...s,
      vacancies,
      applications,
      pool,
      screenings,
      users,
      checks,
      offline: false,
    }))
  } catch (err) {
    if (err instanceof OfflineError) setState((s) => ({ ...s, offline: true }))
    else throw err
  }
}

/** Restores the session from the stored token, then loads the data. Runs once at startup. */
export async function bootstrap() {
  let session: User | null = null
  if (getToken()) {
    try {
      session = toUser(await api<ApiRow>('GET', '/auth/me'))
    } catch (err) {
      if (err instanceof OfflineError) {
        setState((s) => ({ ...s, offline: true, ready: true }))
        return
      }
      setToken(null) // expired, banned or deleted account: continue as a guest
    }
  }
  setState((s) => ({ ...s, session }))
  await loadAll(session?.role ?? null).catch(() => undefined)
  setState((s) => ({ ...s, ready: true }))
}

if (typeof window !== 'undefined') void bootstrap()

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function useDb<T>(select: (s: DbState) => T): T {
  return useSyncExternalStore(
    subscribe,
    () => select(state),
    () => select(state),
  )
}
