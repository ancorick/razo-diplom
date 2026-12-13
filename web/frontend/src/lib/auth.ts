/**
 * Accounts live in the backend (users table): passwords are hashed there, the browser keeps only
 * the signed token. Demo staff accounts are listed in web/README.md.
 */
import type { Role, User } from '../types'
import { api, setToken } from './http'
import { localized, t } from '../i18n'
import { getState, loadAll, setState, toUser, useDb } from './store'

type ApiUser = Parameters<typeof toUser>[0]

/** The signed-in user, or null. */
export function useSession(): User | null {
  return useDb((s) => s.session)
}

/** false until the stored session has been checked with the server. */
export function useSessionReady(): boolean {
  return useDb((s) => s.ready)
}

async function start(user: ApiUser, token: string): Promise<User> {
  setToken(token)
  const session = toUser(user)
  setState((s) => ({ ...s, session }))
  await loadAll(session.role)
  return session
}

export async function login(email: string, password: string): Promise<User> {
  const { user, token } = await api<{ user: ApiUser; token: string }>('POST', '/auth/login', { email: email.trim(), password })
  return start(user, token)
}

export interface RegisterResult {
  /** null when the account waits for the admin (recruiters) */
  user: User | null
  message: string | null
}

export async function register(input: { name: string; email: string; password: string; role: Extract<Role, 'candidate' | 'hr'> }): Promise<RegisterResult> {
  const res = await api<{ user: ApiUser; token: string | null; message: string | null }>('POST', '/auth/register', {
    ...input,
    name: input.name.trim(),
    email: input.email.trim(),
  })
  if (!res.token) return { user: null, message: res.message }
  return { user: await start(res.user, res.token), message: null }
}

export function logout() {
  setToken(null)
  setState((s) => ({ ...s, session: null, applications: [], users: [], checks: [], pool: [], screenings: [] }))
  void loadAll(null)
}

export const ROLE_LABEL: Record<Role, string> = localized(() => ({ candidate: t("Кандидат"), hr: 'HR', admin: t("Администратор") }))

/** Where to send someone after signing in when no ?next= was given. */
export function homeFor(role: Role): string {
  return role === 'admin' ? '/admin' : role === 'hr' ? '/hr' : '/candidate'
}

/** The ?next= target if this role may open it, otherwise the role's own section. */
export function landingFor(role: Role, next: string | null): string {
  if (!next) return homeFor(role)
  if (next.startsWith('/admin') && role !== 'admin') return homeFor(role)
  if (next.startsWith('/hr') && role === 'candidate') return homeFor(role)
  return next
}

export const currentUser = () => getState().session
