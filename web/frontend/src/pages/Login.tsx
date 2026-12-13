import { useId, useState, type FormEvent } from 'react'
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { Select } from '../components/Select'
import { Button, Page, Panel } from '../components/ui'
import { landingFor, login, register, useSession } from '../lib/auth'
import { t, localized } from '../i18n'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

const REASONS: Record<string, string> = localized(() => ({
  resume: t("Чтобы загрузить резюме, войдите или создайте аккаунт кандидата."),
  hr: t("Раздел HR доступен только рекрутерам: войдите в аккаунт."),
  admin: t("Администрирование доступно только администратору."),
}))

/** Only same-site paths are allowed as a redirect target. */
function safeNext(raw: string | null): string | null {
  return raw && raw.startsWith('/') && !raw.startsWith('//') ? raw : null
}

export default function Login() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const session = useSession()
  const next = safeNext(params.get('next'))
  const reason = REASONS[params.get('reason') ?? '']
  const [tab, setTab] = useState<'login' | 'register'>(params.get('tab') === 'register' ? 'register' : 'login')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [role, setRole] = useState<'candidate' | 'hr'>(params.get('reason') === 'hr' ? 'hr' : 'candidate')
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const id = useId()

  if (session) return <Navigate to={landingFor(session.role, next)} replace />

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setNotice(null)
    if (tab === 'register' && name.trim().split(/\s+/).length < 2) return setError(t("Укажите фамилию и имя"))
    if (!EMAIL_RE.test(email.trim())) return setError(t("Проверьте почту: например, ivanov@mail.ru"))
    if (password.length < (tab === 'register' ? 6 : 1)) return setError(tab === 'register' ? t("Пароль — не короче 6 символов") : t("Введите пароль"))
    setBusy(true)
    try {
      const user = tab === 'login' ? await login(email, password) : (await register({ name, email, password, role })).user
      if (!user) {
        // recruiter accounts wait for the admin before they can sign in
        setNotice(t("Аккаунт рекрутера создан. Войти можно после того, как администратор его подтвердит."))
        setTab('login')
        setPassword('')
        setBusy(false)
        return
      }
      navigate(landingFor(user.role, next), { replace: true })
    } catch (err) {
      setError(err instanceof Error ? err.message : t("Не получилось, попробуйте ещё раз"))
      setBusy(false)
    }
  }

  const field = 'field h-11 w-full px-3.5'
  return (
    <Page narrow>
      <div className="mx-auto max-w-md">
        <Panel className="p-6 sm:p-8">
          <h1 className="text-2xl font-semibold tracking-tight text-ink">{tab === 'login' ? t("Вход в аккаунт") : t("Регистрация")}</h1>
          {reason && <p className="mt-2 text-sm text-ink-2">{reason}</p>}

          <div className="mt-5 flex rounded-full bg-panel p-1 text-sm" role="group" aria-label={t("Вход или регистрация")}>
            {(['login', 'register'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                aria-pressed={tab === mode}
                onClick={() => { setTab(mode); setError(null) }}
                className={`h-10 flex-1 rounded-full font-medium transition-colors duration-150 ${tab === mode ? 'bg-surface text-ink shadow-card' : 'text-ink-2 hover:text-ink'}`}
              >
                {mode === 'login' ? t("Вход") : t("Регистрация")}
              </button>
            ))}
          </div>

          <form onSubmit={onSubmit} noValidate className="mt-5 flex flex-col gap-4">
            {tab === 'register' && (
              <>
                <div>
                  <label htmlFor={`${id}-name`} className="mb-1.5 block text-sm font-medium text-ink">{t("Фамилия и имя")}</label>
                  <input id={`${id}-name`} className={field} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />
                </div>
                <Select
                  id={`${id}-role`}
                  label={t("Я")}
                  labelClassName="text-sm font-medium text-ink"
                  value={role}
                  onChange={setRole}
                  options={[
                    { value: 'candidate', label: t("Кандидат — ищу работу") },
                    { value: 'hr', label: t("Рекрутер (HR)") },
                  ]}
                />
              </>
            )}
            <div>
              <label htmlFor={`${id}-email`} className="mb-1.5 block text-sm font-medium text-ink">{t("Почта")}</label>
              <input id={`${id}-email`} type="email" className={field} autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            </div>
            <div>
              <label htmlFor={`${id}-pass`} className="mb-1.5 block text-sm font-medium text-ink">{t("Пароль")}</label>
              <input
                id={`${id}-pass`}
                type="password"
                className={field}
                autoComplete={tab === 'login' ? 'current-password' : 'new-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>
            {notice && <p role="status" className="rounded-md bg-go-soft px-3 py-2 text-sm font-medium text-go-ink">{notice}</p>}
            <p role="alert" className="min-h-5 text-sm font-medium text-bad">{error ?? ''}</p>
            <Button type="submit" variant="primary" loading={busy}>
              {tab === 'login' ? t("Войти") : t("Создать аккаунт")}
            </Button>
          </form>

          {tab === 'login' && (
            <p className="mt-5 text-xs text-ink-2">{t("Демо-аккаунт HR: hr.hovhannisyan@example.am · пароль hr12345")}</p>
          )}
        </Panel>
      </div>
    </Page>
  )
}
