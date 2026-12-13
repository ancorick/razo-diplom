import { Check, ChevronDown, FileUp, Languages, House, LogIn, LogOut, Monitor, Moon, RotateCcw, Settings2, Sun, UserRound, Users } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { resetDemo } from '../api'
import { logout, ROLE_LABEL, useSession } from '../lib/auth'
import { useDb } from '../lib/store'
import { installPointerFx, installReveal } from '../lib/motion'
import { setThemePref, useThemePref, type ThemePref } from '../lib/theme'
import { ConfirmHost, confirmDialog } from './ConfirmDialog'
import { LiquidBackground } from './LiquidBackground'
import { Button } from './ui'
import { LANGS, localized, setLang, t, useLang, nameOf } from '../i18n'

const NAV = localized(() => ([
  { to: '/', label: t("Главная"), short: t("Главная"), Icon: House, end: true },
  { to: '/candidate', label: t("Кандидату"), short: t("Кандидат"), Icon: FileUp, end: false },
  { to: '/hr', label: 'HR', short: 'HR', Icon: Users, end: false },
]))
const ADMIN_ITEM = localized(() => ({ to: '/admin', label: t("Админ"), short: t("Админ"), Icon: Settings2, end: false }))

export function Logo() {
  return (
    <Link to="/" className="group inline-flex items-center gap-2.5 rounded-full py-1 pr-1" aria-label={t("CV Match — на главную")}>
      <span className="flex size-9 shrink-0 items-center justify-center rounded-[12px] bg-cta shadow-float" aria-hidden="true">
        <svg viewBox="0 0 24 24" className="size-5">
          <path d="M6 3h7l5 5v13H6z" className="fill-on-primary" />
          <path d="M9 14.5l2.2 2.2 4-4.4" fill="none" className="stroke-primary" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
      <span className="whitespace-nowrap text-[1.0625rem] font-semibold tracking-[-0.02em] text-ink">CV Match</span>
    </Link>
  )
}

const THEMES: Array<{ value: ThemePref; label: string; Icon: typeof Sun }> = localized(() => ([
  { value: 'light', label: t("Светлая тема"), Icon: Sun },
  { value: 'dark', label: t("Тёмная тема"), Icon: Moon },
  { value: 'system', label: t("Как в системе"), Icon: Monitor },
]))

function ThemeSwitch() {
  const pref = useThemePref()
  return (
    <div className="flex rounded-full bg-panel p-1" role="group" aria-label={t("Тема оформления")}>
      {THEMES.map(({ value, label, Icon }) => (
        <button
          key={value}
          type="button"
          title={label}
          aria-pressed={pref === value}
          onClick={() => setThemePref(value)}
          className={`flex size-9 items-center justify-center rounded-full transition-colors duration-150 ${
            pref === value ? 'bg-primary text-on-primary' : 'text-ink-2 hover:bg-primary-soft hover:text-primary-ink'
          }`}
        >
          <Icon className="size-4" aria-hidden="true" />
          <span className="sr-only">{label}</span>
        </button>
      ))}
    </div>
  )
}

function LangSwitch() {
  const lang = useLang()
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const current = LANGS.find((l) => l.value === lang) ?? LANGS[0]

  useEffect(() => {
    if (!open) return
    const onPointer = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      setOpen(false)
      root.current?.querySelector<HTMLButtonElement>('button')?.focus()
    }
    document.addEventListener('pointerdown', onPointer)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onPointer)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div ref={root} className="relative">
      <button
        type="button"
        aria-haspopup="true"
        aria-expanded={open}
        aria-label={`${t("Язык интерфейса")}: ${current.label}`}
        onClick={() => setOpen((v) => !v)}
        className={`flex h-10 items-center gap-1.5 rounded-full px-3 text-sm font-medium transition-colors duration-150 ${
          open ? 'bg-primary text-on-primary' : 'bg-panel text-ink-2 hover:bg-primary-soft hover:text-primary-ink'
        }`}
      >
        <Languages className="size-4" aria-hidden="true" />
        <span>{current.short}</span>
        <ChevronDown className={`size-3.5 transition-transform duration-150 ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>
      {open && (
        <ul className="absolute left-1/2 top-[calc(100%+0.5rem)] z-50 min-w-44 -translate-x-1/2 rounded-[20px] border border-line bg-surface p-1.5 shadow-float">
          {LANGS.map((l) => (
            <li key={l.value}>
              <button
                type="button"
                lang={l.value}
                aria-current={l.value === lang ? 'true' : undefined}
                onClick={() => {
                  setLang(l.value)
                  setOpen(false)
                }}
                className={`flex w-full items-center gap-3 rounded-full px-3 py-2 text-left text-sm font-medium transition-colors duration-150 ${
                  l.value === lang ? 'bg-primary-soft text-primary-ink' : 'text-ink hover:bg-panel'
                }`}
              >
                <span className="w-6 text-xs text-ink-2">{l.short}</span>
                <span className="flex-1">{l.label}</span>
                {l.value === lang && <Check className="size-4" aria-hidden="true" />}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export function Layout() {
  const lang = useLang()
  const { pathname } = useLocation()
  const mainRef = useRef<HTMLElement>(null)
  const lastPath = useRef(pathname)
  const [resetDone, setResetDone] = useState(false)
  const user = useSession()
  const offline = useDb((s) => s.offline)
  const navigate = useNavigate()
  // the admin section is reachable by /admin only; it shows up in the menu for the admin account
  // candidates have no business in the HR section, so it is hidden from their menu
  const nav = user?.role === 'admin' ? [...NAV, ADMIN_ITEM] : user?.role === 'candidate' ? NAV.filter((i) => i.to !== '/hr') : NAV
  const loginTo = pathname === '/login' ? '/login' : `/login?next=${encodeURIComponent(pathname)}`

  function onLogout() {
    // leave a protected page first, otherwise its guard would redirect to /login
    navigate('/', { flushSync: true })
    logout()
  }

  // Move focus to the page on route change so screen readers announce it.
  useEffect(() => {
    if (lastPath.current === pathname) return
    lastPath.current = pathname
    window.scrollTo({ top: 0 })
    mainRef.current?.focus({ preventScroll: true })
  }, [pathname])

  useEffect(() => installPointerFx(), [])
  useEffect(() => (mainRef.current ? installReveal(mainRef.current) : undefined), [])

  async function onReset() {
    const ok = await confirmDialog({
      title: t("Сбросить демо-данные?"),
      text: t("Все данные в базе будут удалены: отклики, подборы, база кандидатов, новые пользователи и изменения вакансий. Демо-данные вернутся к исходным."),
      confirmLabel: t("Сбросить"),
      danger: true,
    })
    if (!ok) return
    try {
      await resetDemo()
    } catch (err) {
      window.alert(err instanceof Error ? err.message : t("Не удалось сбросить данные"))
      return
    }
    setResetDone(true)
    window.setTimeout(() => setResetDone(false), 4000)
  }

  return (
    <div className="relative isolate flex min-h-dvh flex-col">
      <LiquidBackground />
      <a
        href="#main"
        className="sr-only z-50 rounded-full bg-primary px-4 py-2 text-on-primary focus:not-sr-only focus:fixed focus:left-4 focus:top-3"
      >
        {t("Перейти к содержимому")}
      </a>

      <header className="z-40 px-3 pt-3 sm:sticky sm:top-0 sm:px-6">
        <div className="glass mx-auto flex max-w-7xl items-center justify-between gap-4 rounded-full py-2 pl-4 pr-2">
          <Logo />
          <nav aria-label={t("Разделы")} className="hidden sm:block">
            <ul className="flex gap-1">
              {nav.map((item) => (
                <li key={item.to}>
                  <NavLink
                    to={item.to}
                    end={item.end}
                    className={({ isActive }) =>
                      `flex h-10 items-center justify-center rounded-full px-4 text-[0.9375rem] font-medium transition-colors duration-150 ${
                        isActive ? 'bg-surface text-ink shadow-card' : 'text-ink-2 hover:bg-primary-soft hover:text-primary-ink'
                      }`
                    }
                  >
                    {item.label}
                  </NavLink>
                </li>
              ))}
            </ul>
          </nav>
          <div className="flex items-center gap-3">
            <LangSwitch />
            <ThemeSwitch />
            {user ? (
              <div className="flex items-center gap-1">
                <span className="hidden max-w-48 items-center gap-2 rounded-full bg-panel py-1.5 pl-2 pr-3 text-sm text-ink lg:flex" title={user.email}>
                  <UserRound className="size-4 shrink-0 text-primary" aria-hidden="true" />
                  <span className="truncate">{nameOf(user.name)}</span>
                  <span className="shrink-0 text-xs text-ink-2">· {ROLE_LABEL[user.role]}</span>
                </span>
                <button
                  type="button"
                  onClick={onLogout}
                  title={t("Выйти")}
                  className="flex size-10 items-center justify-center rounded-full text-ink-2 transition-colors duration-150 hover:bg-primary-soft hover:text-primary-ink"
                >
                  <LogOut className="size-4" aria-hidden="true" />
                  <span className="sr-only">{t("Выйти из аккаунта")} {nameOf(user.name)}</span>
                </button>
              </div>
            ) : (
              <Link
                to={loginTo}
                className="inline-flex h-10 items-center gap-2 rounded-full bg-primary px-4 text-sm font-medium text-on-primary transition-[filter] duration-150 hover:brightness-110"
              >
                <LogIn className="size-4" aria-hidden="true" />
                <span className="hidden sm:inline">{t("Вход и регистрация")}</span>
                <span className="sm:hidden">{t("Войти")}</span>
              </Link>
            )}
          </div>
        </div>
      </header>

      {offline && (
        <div role="alert" className="mx-auto mt-3 w-[calc(100%-1.5rem)] max-w-7xl rounded-lg border border-bad/40 bg-bad-soft px-4 py-3 text-sm text-bad sm:w-[calc(100%-3rem)]">
          {t("Нет связи с сервером API — данные не загружены. Запустите бэкенд:")} <code className="font-mono">cd web/backend &amp;&amp; npm run dev</code>{t(", затем обновите страницу.")}
        </div>
      )}

      <main id="main" ref={mainRef} tabIndex={-1} className="flex-1 outline-none">
        <div key={`${pathname}:${lang}`} className="page-enter">
          <Outlet />
        </div>
      </main>

      <footer className="px-3 pb-28 sm:px-6 sm:pb-6">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 rounded-lg border border-line/70 bg-surface px-5 py-4 text-sm text-ink-2 sm:flex-row sm:items-center sm:justify-between">
          <p>{t("CV Match · дипломный проект. Кандидаты, вакансии и оценки — демонстрационные данные.")}</p>
          <div className="flex items-center gap-3">
            <span role="status" className="text-go-ink">
              {resetDone ? t("Демо-данные восстановлены") : ''}
            </span>
            {user?.role === 'admin' && (
              <Button variant="ghost" size="sm" onClick={onReset}>
                <RotateCcw className="size-4" aria-hidden="true" />
                {t("Сбросить демо-данные")}
              </Button>
            )}
          </div>
        </div>
      </footer>

      {/* phones: floating tab bar instead of the header navigation */}
      <nav aria-label={t("Разделы")} className="fixed inset-x-3 bottom-3 z-40 sm:hidden" style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}>
        <ul className="glass flex gap-1 rounded-full p-1.5">
          {nav.map(({ to, short, Icon, end }) => (
            <li key={to} className="flex-1">
              <NavLink
                to={to}
                end={end}
                className={({ isActive }) =>
                  `flex h-12 flex-col items-center justify-center gap-0.5 rounded-full text-xs font-medium transition-colors duration-150 ${
                    isActive ? 'bg-cta text-on-primary shadow-float' : 'text-ink-2'
                  }`
                }
              >
                <Icon className="size-[1.125rem]" aria-hidden="true" />
                {short}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
      <ConfirmHost />
    </div>
  )
}
