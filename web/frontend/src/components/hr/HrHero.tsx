import type { ReactNode } from 'react'
import { NavLink } from 'react-router-dom'
import { PageHero } from '../ui'
import { t, localized } from '../../i18n'

const SECTIONS = localized(() => ([
  { to: '/hr', label: t("Отклики"), end: true },
  { to: '/hr/screening', label: t("Подбор по вакансии"), end: false },
  { to: '/hr/pool', label: t("База кандидатов"), end: false },
]))

/** Band of every HR page: title, the three HR sections as pills, then stat tiles. */
export function HrHero({
  title,
  lead,
  actions,
  back,
  children,
}: {
  title: string
  lead?: ReactNode
  actions?: ReactNode
  back?: { to: string; label: string }
  children?: ReactNode
}) {
  return (
    <PageHero title={title} lead={lead} actions={actions} back={back}>
      <nav aria-label={t("Разделы для HR")}>
        <ul className="flex flex-wrap gap-2">
          {SECTIONS.map((s) => (
            <li key={s.to}>
              <NavLink
                to={s.to}
                end={s.end}
                className={({ isActive }) =>
                  `inline-flex h-10 items-center rounded-full px-4 text-sm font-medium transition-colors duration-150 focus-visible:outline-white ${
                    isActive ? 'bg-white text-[#1a1840] shadow-float' : 'glass-on-band text-white hover:bg-white/25'
                  }`
                }
              >
                {s.label}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
      {children && <div className="mt-5">{children}</div>}
    </PageHero>
  )
}
