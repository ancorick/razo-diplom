import { lazy, Suspense, useEffect, type ReactNode } from 'react'
import { createBrowserRouter, RouterProvider, useLocation, useRouteError, type RouteObject } from 'react-router-dom'
import { Layout } from './components/Layout'
import { RequireRole } from './components/RequireRole'
import { ButtonLink, EmptyState, Page, Panel } from './components/ui'
import Home from './pages/Home'
import { t, localized, useLang } from './i18n'

const Candidate = lazy(() => import('./pages/Candidate'))
const HrList = lazy(() => import('./pages/HrList'))
const HrDetail = lazy(() => import('./pages/HrDetail'))
const HrScreening = lazy(() => import('./pages/HrScreening'))
const HrScreeningResult = lazy(() => import('./pages/HrScreeningResult'))
const HrPool = lazy(() => import('./pages/HrPool'))
const Admin = lazy(() => import('./pages/Admin'))
const Login = lazy(() => import('./pages/Login'))

const TITLES: Array<[RegExp, string]> = localized(() => ([
  [/^\/candidate/, t("Проверка резюме")],
  [/^\/hr\/screening\/.+/, t("Результат подбора")],
  [/^\/hr\/screening/, t("Подбор по вакансии")],
  [/^\/hr\/pool/, t("База кандидатов")],
  [/^\/hr\/.+/, t("Отклик кандидата")],
  [/^\/hr/, t("Отклики кандидатов")],
  [/^\/admin/, t("Администрирование")],
  [/^\/login/, t("Вход и регистрация")],
]))

function PageSkeleton() {
  return (
    <Page>
      <div role="status" aria-label={t("Загрузка страницы")}>
        <div className="h-44 animate-pulse rounded-xl bg-panel" />
        <div className="mt-6 grid gap-6 lg:grid-cols-2">
          <div className="h-72 animate-pulse rounded-lg bg-panel" />
          <div className="h-72 animate-pulse rounded-lg bg-panel" />
        </div>
      </div>
    </Page>
  )
}

function DocumentTitle() {
  const { pathname } = useLocation()
  const lang = useLang()
  useEffect(() => {
    const match = TITLES.find(([re]) => re.test(pathname))
    document.title = match ? `${match[1]} — CV Match` : t("CV Match — анализ соответствия резюме вакансии")
  }, [pathname, lang])
  return null
}

function NotFound() {
  return (
    <Page narrow>
      <Panel>
        <EmptyState
          title={t("Страница не найдена")}
          text={t("Проверьте адрес или вернитесь на главную.")}
          action={<ButtonLink to="/" variant="secondary" size="sm">{t("На главную")}</ButtonLink>}
        />
      </Panel>
    </Page>
  )
}

function RouteError() {
  const error = useRouteError()
  console.error(error)
  return (
    <div className="page-bg min-h-dvh px-4 py-12 sm:px-6">
      <Panel className="mx-auto max-w-3xl">
        <EmptyState
          title={t("Что-то пошло не так")}
          text={t("Не удалось открыть страницу. Обновите её; если ошибка повторяется, сбросьте демо-данные внизу страницы.")}
          action={
            <button type="button" className="rounded-full font-medium text-primary hover:underline" onClick={() => window.location.reload()}>
              {t("Обновить страницу")}
            </button>
          }
        />
      </Panel>
    </div>
  )
}

const withSuspense = (el: ReactNode) => <Suspense fallback={<PageSkeleton />}>{el}</Suspense>

const hr = (page: ReactNode) => withSuspense(<RequireRole roles={['hr', 'admin']} reason="hr">{page}</RequireRole>)

const routes: RouteObject[] = [
  {
    element: (
      <>
        <DocumentTitle />
        <Layout />
      </>
    ),
    errorElement: <RouteError />,
    children: [
      { path: '/', element: <Home /> },
      { path: '/candidate', element: withSuspense(<Candidate />) },
      { path: '/hr', element: hr(<HrList />) },
      { path: '/hr/screening', element: hr(<HrScreening />) },
      { path: '/hr/screening/:id', element: hr(<HrScreeningResult />) },
      { path: '/hr/pool', element: hr(<HrPool />) },
      { path: '/hr/:id', element: hr(<HrDetail />) },
      { path: '/admin', element: withSuspense(<RequireRole roles={['admin']} reason="admin"><Admin /></RequireRole>) },
      { path: '/login', element: withSuspense(<Login />) },
      { path: '*', element: <NotFound /> },
    ],
  },
]

const router = createBrowserRouter(routes)

export default function App() {
  return <RouterProvider router={router} />
}
