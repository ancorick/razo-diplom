import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { logout, ROLE_LABEL, useSession, useSessionReady } from '../lib/auth'
import type { Role } from '../types'
import { Button, ButtonLink, EmptyState, Page, Panel } from './ui'
import { t } from '../i18n'

/** Renders children only for signed-in users with one of the roles; otherwise sends to /login. */
export function RequireRole({ roles, reason, children }: { roles: Role[]; reason: string; children: ReactNode }) {
  const user = useSession()
  const ready = useSessionReady()
  const { pathname, search } = useLocation()
  // the stored session is still being checked with the server: do not bounce to /login yet
  if (!ready) {
    return (
      <Page>
        <div role="status" aria-label={t("Загрузка")} className="h-44 animate-pulse rounded-xl bg-panel" />
      </Page>
    )
  }
  if (!user) return <Navigate to={`/login?next=${encodeURIComponent(pathname + search)}&reason=${reason}`} replace />
  if (roles.includes(user.role)) return <>{children}</>
  return (
    <Page narrow>
      <Panel>
        <EmptyState
          title={t("Нет доступа")}
          text={t("Вы вошли как «{0}». Этот раздел доступен только для: {1}.", { 0: ROLE_LABEL[user.role], 1: roles.map((r) => ROLE_LABEL[r]).join(', ') })}
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <ButtonLink to="/" variant="secondary" size="sm">{t("На главную")}</ButtonLink>
              <Button variant="ghost" size="sm" onClick={logout}>{t("Сменить аккаунт")}</Button>
            </div>
          }
        />
      </Panel>
    </Page>
  )
}
