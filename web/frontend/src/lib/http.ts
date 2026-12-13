/** Client for the CV Match backend (web/backend). */
import { t, tr } from '../i18n'

export const API_URL: string = (import.meta.env.VITE_API_URL as string | undefined) ?? '/backend/api'

const TOKEN_KEY = 'cvmatch:token'

export function getToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY)
  } catch {
    return null
  }
}

export function setToken(token: string | null) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token)
    else localStorage.removeItem(TOKEN_KEY)
  } catch {
    /* private mode: the session lasts until the tab closes */
  }
}

export class ApiError extends Error {
  readonly status: number
  readonly details?: Record<string, string>
  constructor(status: number, message: string, details?: Record<string, string>) {
    super(message)
    this.status = status
    this.details = details
  }
}

/** Server unreachable (not started, wrong URL, CORS). */
export class OfflineError extends ApiError {
  constructor() {
    super(0, t("Нет связи с сервером API. Запустите бэкенд: cd web/backend && npm run dev"))
  }
}

export async function api<T>(method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE', path: string, body?: unknown): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' }
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  const token = getToken()
  if (token) headers.Authorization = `Bearer ${token}`

  let response: Response
  try {
    response = await fetch(`${API_URL}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) })
  } catch {
    throw new OfflineError()
  }
  if (response.status === 204) return undefined as T
  const data = (await response.json().catch(() => null)) as { error?: string; details?: Record<string, string> } | null
  if (!response.ok) {
    const fields = data?.details ? `: ${Object.entries(data.details).map(([k, v]) => `${k} — ${v}`).join('; ')}` : ''
    throw new ApiError(response.status, `${data?.error ? tr(data.error) : t("Ошибка сервера ({0})", { 0: response.status })}${fields}`, data?.details)
  }
  return data as T
}

export interface Page<T> {
  data: T[]
  total: number
}
