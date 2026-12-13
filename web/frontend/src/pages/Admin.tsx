import { Activity, CalendarDays, ExternalLink, Pencil, Plus, Send, Trash2 } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { deleteVacancy, setUserStatus, useApplications, useChecks, useUsers, useVacancies } from '../api'
import { VacancyForm } from '../components/admin/VacancyForm'
import { confirmDialog } from '../components/ConfirmDialog'
import { BAND_STYLE } from '../components/score'
import { Button, Chip, EmptyState, formatDate, Page, PageHero, Panel, Pills, StatTile, type PillItem } from '../components/ui'
import { bandOf, experienceRequirement, plural } from '../lib/analyzer'
import { usageStats } from '../lib/stats'
import { CATEGORIES, type Category, type Role, type UserStatus, type Vacancy, type VacancyDraft, type VacancySource } from '../types'
import { t, localized, tr, nameOf } from '../i18n'

type Tab = 'vacancies' | 'users' | 'stats'
const TABS: Array<{ key: Tab; label: string }> = localized(() => ([
  { key: 'vacancies', label: t("Вакансии") },
  { key: 'users', label: t("Пользователи") },
  { key: 'stats', label: t("Статистика") },
]))

const ROLE_LABEL: Record<Role, string> = localized(() => ({ candidate: t("Кандидат"), hr: 'HR', admin: t("Администратор") }))

type Editing = { kind: 'new'; draft?: VacancyDraft } | { kind: 'edit'; vacancy: Vacancy } | null

function VacanciesTab({ prefill, onPrefillUsed }: { prefill: VacancyDraft | null; onPrefillUsed: () => void }) {
  const vacancies = useVacancies()
  const applications = useApplications()
  const [editing, setEditing] = useState<Editing>(prefill ? { kind: 'new', draft: prefill } : null)
  const [category, setCategory] = useState<Category | ''>('')

  // the request came from the statistics tab and is now in the form: don't reopen it on the next visit
  useEffect(() => {
    if (prefill) onPrefillUsed()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const categoryItems: Array<PillItem<Category | ''>> = [
    { value: '', label: t("Все"), count: vacancies.length },
    ...CATEGORIES.map((c) => ({ value: c, label: tr(c), count: vacancies.filter((v) => v.category === c).length })).filter((i) => i.count > 0),
  ]
  const shown = category ? vacancies.filter((v) => v.category === category) : vacancies
  const [message, setMessage] = useState('')
  // where keyboard focus goes once the form closes or a row disappears
  const focusNext = useRef<string | null>(null)

  useEffect(() => {
    if (editing !== null || !focusNext.current) return
    document.getElementById(focusNext.current)?.focus()
    focusNext.current = null
  })

  function closeForm(returnTo: string) {
    focusNext.current = returnTo
    setEditing(null)
  }

  const counts = useMemo(() => {
    const m = new Map<string, number>()
    applications.forEach((a) => m.set(a.vacancyId, (m.get(a.vacancyId) ?? 0) + 1))
    return m
  }, [applications])

  async function remove(v: Vacancy) {
    const n = counts.get(v.id) ?? 0
    const ok = await confirmDialog({
      title: t("Удалить вакансию «{0}»?", { 0: v.title }),
      text: n ? t("Вместе с ней будут удалены {0} {1}. Это действие нельзя отменить.", { 0: n, 1: plural(n, 'отклик', 'отклика', 'откликов') }) : t("Это действие нельзя отменить."),
      confirmLabel: t("Удалить"),
      danger: true,
    })
    if (!ok) return
    deleteVacancy(v.id).then(
      () => {
        focusNext.current = 'vacancy-count'
        setMessage(t("Вакансия «{0}» удалена", { 0: v.title }))
      },
      (err: unknown) => setMessage(err instanceof Error ? err.message : t("Не удалось удалить вакансию")),
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p id="vacancy-count" tabIndex={-1} className="tabular text-ink-2">
          {vacancies.length} {plural(vacancies.length, 'вакансия', 'вакансии', 'вакансий')}{t(", открыто")} {vacancies.filter((v) => v.active).length}
        </p>
        {editing === null && (
          <Button id="vacancy-new" variant="go" onClick={() => setEditing({ kind: 'new' })}>
            <Plus className="size-4" aria-hidden="true" />
            {t("Новая вакансия")}
          </Button>
        )}
      </div>
      <p role="status" className="text-sm font-medium text-ink empty:hidden">
        {message}
      </p>

      {editing !== null && (
        <VacancyForm
          key={editing.kind === 'new' ? 'new' : editing.vacancy.id}
          initial={editing.kind === 'edit' ? editing.vacancy : undefined}
          draft={editing.kind === 'new' ? editing.draft : undefined}
          onDone={(saved) => {
            closeForm(editing.kind === 'new' ? 'vacancy-new' : `vacancy-edit-${editing.vacancy.id}`)
            if (saved) setMessage(t("Вакансия «{0}» сохранена", { 0: saved.title }))
          }}
        />
      )}

      <Pills label={t("Направление")} items={categoryItems} value={category} onChange={setCategory} />

      <Panel className="overflow-hidden">
        <ul className="divide-y divide-line">
          {shown.map((v) => (
            <li key={v.id} className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-start sm:justify-between sm:px-5">
              <div className="min-w-0">
                <p className="flex flex-wrap items-center gap-2">
                  <span className="font-medium text-ink">{tr(v.title)}</span>
                  <span className="text-ink-2">· {v.level}</span>
                  <Chip tone="primary">{tr(v.category)}</Chip>
                  {v.active ? <Chip tone="go" dot>{t("Открыта")}</Chip> : <Chip dot>{t("Закрыта")}</Chip>}
                </p>
                <p className="mt-1 text-sm text-ink-2">
                  {tr(v.team)} · {tr(v.location)}, {tr(v.format).toLowerCase()} · {experienceRequirement(v.minYears)}
                  {v.requiresHigherEducation ? t(" · высшее образование") : ''}
                </p>
                <p className="mt-2 text-sm text-ink">
                  <span className="text-ink-2">{t("Обязательно:")}</span> {v.requiredSkills.map((s) => s.name).join(', ')}
                </p>
                {v.niceSkills.length > 0 && (
                  <p className="mt-0.5 text-sm text-ink">
                    <span className="text-ink-2">{t("Желательно:")}</span> {v.niceSkills.map((s) => s.name).join(', ')}
                  </p>
                )}
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <span className="tabular mr-2 text-sm text-ink-2">{counts.get(v.id) ?? 0} {plural(counts.get(v.id) ?? 0, 'отклик', 'отклика', 'откликов')}</span>
                <Button id={`vacancy-edit-${v.id}`} variant="secondary" size="sm" onClick={() => setEditing({ kind: 'edit', vacancy: v })} aria-label={t("Изменить вакансию {0}", { 0: v.title })}>
                  <Pencil className="size-4" aria-hidden="true" />
                  <span className="hidden sm:inline">{t("Изменить")}</span>
                </Button>
                <Button variant="danger" size="sm" onClick={() => void remove(v)} aria-label={t("Удалить вакансию {0}", { 0: v.title })}>
                  <Trash2 className="size-4" aria-hidden="true" />
                </Button>
              </div>
            </li>
          ))}
        </ul>
      </Panel>
    </div>
  )
}

const USER_STATUS: Record<UserStatus, { label: string; tone: 'go' | 'warn' | 'bad' | undefined }> = localized(() => ({
  pending: { label: t("Ожидает"), tone: 'warn' },
  approved: { label: t("Активен"), tone: 'go' },
  banned: { label: t("Заблокирован"), tone: 'bad' },
  deleted: { label: t("Удалён"), tone: undefined },
}))

/** What the admin can do with an account in each state. */
const USER_ACTIONS: Record<UserStatus, Array<{ to: UserStatus; label: string }>> = localized(() => ({
  pending: [{ to: 'approved', label: t("Одобрить") }, { to: 'banned', label: t("Отклонить") }],
  approved: [{ to: 'banned', label: t("Заблокировать") }, { to: 'deleted', label: t("Удалить") }],
  banned: [{ to: 'approved', label: t("Разблокировать") }, { to: 'deleted', label: t("Удалить") }],
  deleted: [{ to: 'approved', label: t("Восстановить") }],
}))

function UsersTab() {
  const users = useUsers()
  const [status, setStatus] = useState<UserStatus | ''>('')
  const [role, setRole] = useState<Role | ''>('')
  const [busy, setBusy] = useState<string | null>(null)
  const byStatus = status ? users.filter((u) => u.status === status) : users
  const list = role ? byStatus.filter((u) => u.role === role) : byStatus

  async function change(id: string, name: string, to: UserStatus) {
    if (to === 'deleted' && !(await confirmDialog({ title: t("Удалить аккаунт «{0}»?", { 0: name }), text: t("Пользователь не сможет войти. Запись останется в базе со статусом «Удалён», её можно восстановить."), confirmLabel: t("Удалить"), danger: true }))) return
    setBusy(id)
    try {
      await setUserStatus(id, to)
    } catch (err) {
      window.alert(err instanceof Error ? err.message : t("Не удалось сохранить"))
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <Pills
        label={t("Фильтр по статусу")}
        value={status}
        onChange={setStatus}
        items={[
          { value: '', label: t("Все"), count: users.length },
          ...(Object.keys(USER_STATUS) as UserStatus[]).map((s) => ({ value: s, label: USER_STATUS[s].label, count: users.filter((u) => u.status === s).length })),
        ]}
      />
      <Pills
        label={t("Фильтр по роли")}
        value={role}
        onChange={setRole}
        items={[
          { value: '', label: t("Все роли"), count: byStatus.length },
          ...(['candidate', 'hr', 'admin'] as const).map((r) => ({ value: r, label: ROLE_LABEL[r], count: byStatus.filter((u) => u.role === r).length })),
        ]}
      />
      <Panel className="overflow-x-auto">
        <table className="w-full min-w-[44rem] text-left">
          <caption className="sr-only">{t("Пользователи системы")}</caption>
          <thead className="border-b border-line bg-panel/60 text-sm text-ink-2">
            <tr>
              <th scope="col" className="px-4 py-3 font-medium">{t("Имя")}</th>
              <th scope="col" className="px-4 py-3 font-medium">{t("Роль")}</th>
              <th scope="col" className="px-4 py-3 font-medium">{t("Зарегистрирован")}</th>
              <th scope="col" className="px-4 py-3 font-medium">{t("Статус")}</th>
              <th scope="col" className="px-4 py-3 font-medium"><span className="sr-only">{t("Действия")}</span></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {list.map((u) => (
              <tr key={u.id} className={u.status === 'deleted' ? 'opacity-60' : ''}>
                <td className="px-4 py-3">
                  <p className="font-medium text-ink">{nameOf(u.name)}</p>
                  <p className="text-sm text-ink-2">{u.email}</p>
                </td>
                <td className="px-4 py-3 text-ink">{ROLE_LABEL[u.role]}</td>
                <td className="tabular px-4 py-3 text-sm text-ink-2">{formatDate(u.createdAt)}</td>
                <td className="px-4 py-3">
                  <Chip tone={USER_STATUS[u.status].tone} dot>{USER_STATUS[u.status].label}</Chip>
                </td>
                <td className="px-4 py-3">
                  {u.role !== 'admin' && (
                    <div className="flex flex-wrap justify-end gap-1.5">
                      {USER_ACTIONS[u.status].map((a) => (
                        <Button
                          key={a.to}
                          size="sm"
                          variant={a.to === 'deleted' ? 'danger' : a.to === 'approved' ? 'secondary' : 'ghost'}
                          disabled={busy === u.id}
                          onClick={() => change(u.id, u.name, a.to)}
                        >
                          {a.label}
                          <span className="sr-only">: {nameOf(u.name)}</span>
                        </Button>
                      ))}
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {list.length === 0 && <EmptyState title={t("Нет пользователей")} text={t("С выбранными фильтрами никого не нашлось.")} />}
      </Panel>
      <p className="text-sm text-ink-2">{t("Аккаунты хранятся в PostgreSQL. Кандидаты активируются сразу, рекрутеры — после одобрения администратора.")}</p>
    </div>
  )
}

function Bar({ value, max, cls }: { value: number; max: number; cls: string }) {
  return (
    <div className="h-2 flex-1 overflow-hidden rounded-full bg-panel" aria-hidden="true">
      <div className={`rise-bar h-full origin-left rounded-full ${cls}`} style={{ width: `${max ? (value / max) * 100 : 0}%` }} />
    </div>
  )
}

const SOURCE_LABEL: Record<VacancySource, string> = localized(() => ({ catalog: t("Из каталога"), url: t("По ссылке"), text: t("По тексту") }))
const SOURCE_CLS: Record<VacancySource, string> = { catalog: 'bg-c-1', url: 'bg-c-3', text: 'bg-c-5' }
const POPULAR_ROWS = 8

function StatsTab({ onAddToCatalog }: { onAddToCatalog: (draft: VacancyDraft) => void }) {
  const vacancies = useVacancies()
  const applications = useApplications()
  const checks = useChecks()
  const usage = useMemo(() => usageStats(checks, vacancies), [checks, vacancies])
  const [allPopular, setAllPopular] = useState(false)

  const perVacancy = vacancies
    .map((v) => {
      const apps = applications.filter((a) => a.vacancyId === v.id)
      const avg = apps.length ? Math.round(apps.reduce((s, a) => s + a.analysis.score, 0) / apps.length) : 0
      return { v, count: apps.length, avg }
    })
    .filter((p) => p.count > 0)
    .sort((a, b) => b.count - a.count)
  const maxCount = Math.max(1, ...perVacancy.map((p) => p.count))

  const bins = [
    { label: '0–39', from: 0, to: 39 },
    { label: '40–59', from: 40, to: 59 },
    { label: '60–79', from: 60, to: 79 },
    { label: '80–100', from: 80, to: 100 },
  ].map((b) => ({ ...b, count: applications.filter((a) => a.analysis.score >= b.from && a.analysis.score <= b.to).length }))
  const maxBin = Math.max(1, ...bins.map((b) => b.count))

  const avgAll = applications.length ? Math.round(applications.reduce((s, a) => s + a.analysis.score, 0) / applications.length) : 0
  const invited = applications.filter((a) => a.status === 'invited').length

  const popular = allPopular ? usage.popular : usage.popular.slice(0, POPULAR_ROWS)
  const maxPopular = Math.max(1, ...usage.popular.map((p) => p.checks))
  const maxDay = Math.max(1, ...usage.perDay.map((d) => d.count))
  const sources = (Object.keys(SOURCE_LABEL) as VacancySource[]).map((key) => ({ key, count: usage.bySource[key] }))

  return (
    <div className="flex flex-col gap-6">
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile tone="lilac" icon={<Activity className="size-4" />} value={usage.total} label={plural(usage.total, 'проверка резюме', 'проверки резюме', 'проверок резюме')} />
        <StatTile tone="mint" icon={<CalendarDays className="size-4" />} value={usage.lastWeek} label={t("за последние 7 дней")} />
        <StatTile tone="rose" icon={<Send className="size-4" />} value={`${usage.conversion}%`} label={t("проверок закончились откликом")} />
        <StatTile tone="lilac" icon={<ExternalLink className="size-4" />} value={`${usage.outsideShare}%`} label={t("проверок — вакансии не из каталога")} />
      </dl>

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <Panel className="p-5 sm:p-6" aria-labelledby="st-pop">
          <h2 id="st-pop" className="text-base font-semibold text-ink">
            {t("Что проверяют чаще всего")}
          </h2>
          <p className="mt-1 text-sm text-ink-2">{t("Вакансии каталога по числу проверок резюме.")}</p>
          {usage.popular.length === 0 ? (
            <p className="mt-4 text-ink-2">{t("Проверок пока не было.")}</p>
          ) : (
            <>
              <table className="mt-4 w-full text-left text-sm">
                <caption className="sr-only">{t("Вакансии каталога: число проверок, откликов и средний балл")}</caption>
                <thead className="text-ink-2">
                  <tr>
                    <th scope="col" className="pb-2 font-medium">{t("Вакансия")}</th>
                    <th scope="col" className="pb-2 font-medium">{t("Проверок")}</th>
                    <th scope="col" className="pb-2 text-right font-medium">{t("Откликов")}</th>
                    <th scope="col" className="pb-2 pl-3 text-right font-medium">{t("Ср. балл")}</th>
                  </tr>
                </thead>
                <tbody>
                  {popular.map((p) => (
                    <tr key={p.vacancyId}>
                      <th scope="row" className="py-2 pr-3 font-normal text-ink">{tr(p.title)}</th>
                      <td className="w-[34%] py-2 pr-3">
                        <div className="flex items-center gap-2">
                          <span className="tabular w-6 text-right font-semibold text-ink">{p.checks}</span>
                          <Bar value={p.checks} max={maxPopular} cls="bg-primary" />
                        </div>
                      </td>
                      <td className="tabular py-2 text-right text-ink">{p.submitted}</td>
                      <td className={`tabular py-2 pl-3 text-right font-semibold ${BAND_STYLE[bandOf(p.avgScore)].text}`}>{p.avgScore}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {usage.popular.length > POPULAR_ROWS && (
                <Button variant="ghost" size="sm" className="mt-3" aria-expanded={allPopular} onClick={() => setAllPopular((v) => !v)}>
                  {allPopular ? t("Свернуть") : t("Показать все {0}", { 0: usage.popular.length })}
                </Button>
              )}
            </>
          )}
        </Panel>

        <div className="flex flex-col gap-6">
          <Panel className="p-5 sm:p-6" aria-labelledby="st-days">
            <h2 id="st-days" className="text-base font-semibold text-ink">
              {t("Проверки по дням")}
            </h2>
            <p className="mt-1 text-sm text-ink-2">{t("Последние")} {usage.perDay.length} {t("дней.")}</p>
            <ol className="mt-4 flex h-32 items-end gap-1" aria-label={t("Число проверок по дням")}>
              {usage.perDay.map((d, i) => (
                <li key={d.date} className="flex h-full min-w-0 flex-1 flex-col justify-end">
                  <span className="sr-only">
                    {formatDate(d.date)}: {d.count}
                  </span>
                  <span
                    aria-hidden="true"
                    title={`${formatDate(d.date)}: ${d.count}`}
                    className={`rise-bar block origin-bottom rounded-t-sm ${i === usage.perDay.length - 1 ? 'bg-primary' : 'bg-c-3'}`}
                    style={{ height: `${Math.max((d.count / maxDay) * 100, d.count ? 6 : 2)}%`, animationDelay: `${i * 25}ms` }}
                  />
                </li>
              ))}
            </ol>
            <p className="tabular mt-2 flex justify-between text-xs text-ink-2" aria-hidden="true">
              <span>{formatDate(usage.perDay[0].date)}</span>
              <span>{t("максимум за день:")} {maxDay}</span>
              <span>{t("сегодня")}</span>
            </p>
          </Panel>

          <Panel className="p-5 sm:p-6" aria-labelledby="st-src">
            <h2 id="st-src" className="text-base font-semibold text-ink">
              {t("Откуда берут вакансию")}
            </h2>
            <div className="mt-4 flex h-3 overflow-hidden rounded-full bg-panel" aria-hidden="true">
              {sources.map((s) => (
                <div key={s.key} className={SOURCE_CLS[s.key]} style={{ width: `${usage.total ? (s.count / usage.total) * 100 : 0}%` }} />
              ))}
            </div>
            <ul className="mt-3 flex flex-wrap gap-x-6 gap-y-2 text-sm">
              {sources.map((s) => (
                <li key={s.key} className="flex items-baseline gap-2">
                  <span className={`size-2.5 shrink-0 rounded-full ${SOURCE_CLS[s.key]}`} aria-hidden="true" />
                  <span className="text-ink">{SOURCE_LABEL[s.key]}</span>
                  <span className="tabular font-semibold text-ink">{s.count}</span>
                </li>
              ))}
            </ul>
          </Panel>
        </div>
      </div>

      <Panel className="overflow-hidden" aria-labelledby="st-out">
        <div className="p-5 pb-0 sm:p-6 sm:pb-0">
          <h2 id="st-out" className="text-base font-semibold text-ink">
            {t("Запросы вакансий, которых нет в каталоге")}
          </h2>
          <p className="mt-1 max-w-prose text-sm text-ink-2">
            {t("Пользователи проверяли резюме по ссылке или тексту. Если вакансию запрашивают часто, добавьте её в каталог: требования уже разобраны.")}
          </p>
        </div>
        {usage.outside.length === 0 ? (
          <EmptyState title={t("Таких запросов пока нет")} text={t("Когда кто-то проверит резюме под вакансию по ссылке или по тексту, она появится в этом списке.")} />
        ) : (
          <ul className="mt-4 divide-y divide-line border-t border-line">
            {usage.outside.map((o) => (
              <li key={o.key} className="flex flex-wrap items-center gap-x-6 gap-y-3 px-5 py-4 sm:px-6">
                <div className="min-w-0 flex-1 basis-60">
                  <p className="font-medium text-ink [overflow-wrap:anywhere]">{tr(o.title)}</p>
                  <p className="tabular text-sm text-ink-2">
                    {t("последний запрос")} {formatDate(o.lastAt)} · {o.sources.map((src) => SOURCE_LABEL[src].toLowerCase()).join(', ')} {t("· средний балл")} {o.avgScore}
                  </p>
                  {o.draft && <p className="mt-1 text-sm text-ink-2 [overflow-wrap:anywhere]">{t("Навыки:")} {o.draft.requiredSkills.map((s) => s.name).join(', ')}</p>}
                </div>
                <Chip tone="primary">
                  <span className="tabular">
                    {o.checks} {plural(o.checks, 'запрос', 'запроса', 'запросов')}
                  </span>
                </Chip>
                {o.draft && (
                  <Button variant="secondary" size="sm" onClick={() => onAddToCatalog(o.draft!)} aria-label={t("Добавить в каталог: {0}", { 0: o.title })}>
                    <Plus className="size-4" aria-hidden="true" />
                    {t("Добавить в каталог")}
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <div>
        <h2 className="px-1 text-xl font-semibold text-ink">{t("Отклики")}</h2>
        <p className="tabular mt-1 px-1 text-ink-2">
          {t("Всего:")} <span className="font-semibold text-ink">{applications.length}</span> {t("· средний балл:")} <span className="font-semibold text-ink">{avgAll}</span> {t("· приглашено:")}{' '}
          <span className="font-semibold text-ink">{invited}</span>
        </p>
      </div>
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <Panel className="p-5 sm:p-6" aria-labelledby="st-v">
          <h3 id="st-v" className="text-base font-semibold text-ink">
            {t("Отклики по вакансиям")}
          </h3>
          <table className="mt-4 w-full text-left text-sm">
            <caption className="sr-only">{t("Количество откликов и средний балл по вакансиям")}</caption>
            <thead className="text-ink-2">
              <tr>
                <th scope="col" className="pb-2 font-medium">{t("Вакансия")}</th>
                <th scope="col" className="pb-2 font-medium">{t("Откликов")}</th>
                <th scope="col" className="pb-2 text-right font-medium">{t("Ср. балл")}</th>
              </tr>
            </thead>
            <tbody>
              {perVacancy.map(({ v, count, avg }) => (
                <tr key={v.id}>
                  <th scope="row" className="py-2 pr-3 font-normal text-ink">{tr(v.title)}</th>
                  <td className="w-[45%] py-2 pr-3">
                    <div className="flex items-center gap-2">
                      <span className="tabular w-5 text-right font-semibold text-ink">{count}</span>
                      <Bar value={count} max={maxCount} cls="bg-primary" />
                    </div>
                  </td>
                  <td className={`tabular py-2 text-right font-semibold ${BAND_STYLE[bandOf(avg)].text}`}>{avg}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>

        <Panel className="p-5 sm:p-6" aria-labelledby="st-d">
          <h3 id="st-d" className="text-base font-semibold text-ink">
            {t("Распределение оценок")}
          </h3>
          <table className="mt-4 w-full text-left text-sm">
            <caption className="sr-only">{t("Количество откликов по диапазонам оценки")}</caption>
            <thead className="text-ink-2">
              <tr>
                <th scope="col" className="pb-2 font-medium">{t("Балл")}</th>
                <th scope="col" className="pb-2 font-medium">{t("Откликов")}</th>
              </tr>
            </thead>
            <tbody>
              {bins.map((b) => (
                <tr key={b.label}>
                  <th scope="row" className="tabular w-20 py-2.5 font-normal text-ink">{b.label}</th>
                  <td className="py-2.5">
                    <div className="flex items-center gap-2">
                      <span className="tabular w-5 text-right font-semibold text-ink">{b.count}</span>
                      <Bar value={b.count} max={maxBin} cls={BAND_STYLE[bandOf(b.from)].fill} />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>
      </div>
    </div>
  )
}

export default function Admin() {
  const [params, setParams] = useSearchParams()
  const tab = (TABS.find((t) => t.key === params.get('tab'))?.key ?? 'vacancies') as Tab
  const [prefill, setPrefill] = useState<VacancyDraft | null>(null)

  function select(next: Tab) {
    setParams(next === 'vacancies' ? {} : { tab: next }, { replace: true })
  }

  return (
    <Page>
      <PageHero title={t("Администрирование")} lead={t("Каталог вакансий и требования к ним, пользователи и статистика того, как системой пользуются.")}>
        <div className="flex flex-wrap gap-2" role="tablist" aria-label={t("Разделы администрирования")}>
          {TABS.map((t, i) => (
            <button
              key={t.key}
              id={`admin-tab-${t.key}`}
              type="button"
              role="tab"
              aria-selected={tab === t.key}
              aria-controls="admin-panel"
              tabIndex={tab === t.key ? 0 : -1}
              onClick={() => select(t.key)}
              onKeyDown={(e) => {
                const dir = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
                if (!dir) return
                const next = TABS[(i + dir + TABS.length) % TABS.length].key
                select(next)
                document.getElementById(`admin-tab-${next}`)?.focus()
              }}
              className={`inline-flex h-10 items-center rounded-full px-4 text-sm font-medium transition-colors duration-150 focus-visible:outline-white ${
                tab === t.key ? 'bg-white text-[#1a1840] shadow-float' : 'glass-on-band text-white hover:bg-white/25'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </PageHero>
      <div id="admin-panel" role="tabpanel" aria-labelledby={`admin-tab-${tab}`}>
        {tab === 'vacancies' && <VacanciesTab prefill={prefill} onPrefillUsed={() => setPrefill(null)} />}
        {tab === 'users' && <UsersTab />}
        {tab === 'stats' && (
          <StatsTab
            onAddToCatalog={(draft) => {
              setPrefill(draft)
              select('vacancies')
            }}
          />
        )}
      </div>
    </Page>
  )
}
