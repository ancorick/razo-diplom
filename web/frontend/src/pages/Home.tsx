import { ArrowRight, BriefcaseBusiness, FileSearch, Link2, ListChecks, Upload, Users, X } from 'lucide-react'
import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { HighlightedText, ScoreScale } from '../components/score'
import { AiNote, ButtonLink, Chip, MetricTile, Page, Panel } from '../components/ui'
import { buildDemoApplications } from '../data/seed'
import { DEMO_VACANCIES } from '../data/vacancies'
import { skillTermsFor, WEIGHTS } from '../lib/analyzer'
import { t, localized, tr } from '../i18n'

const STEPS = localized(() => ([
  {
    title: t("Выберите вакансию"),
    text: t("Из каталога по направлениям, по ссылке с любой площадки или вставив текст описания."),
  },
  {
    title: t("Загрузите резюме"),
    text: t("PDF, DOCX или TXT. Сопроводительное письмо — по желанию, оно тоже учитывается."),
  },
  {
    title: t("Получите оценку и советы"),
    text: t("Балл от 0 до 100 по шести критериям, найденные и недостающие навыки, список правок."),
  },
]))

const CRITERIA = localized(() => ([
  { label: t("Ключевые навыки"), weight: WEIGHTS.required, cls: 'bg-c-1' },
  { label: t("Опыт работы"), weight: WEIGHTS.experience, cls: 'bg-c-2' },
  { label: t("Доп. навыки"), weight: WEIGHTS.nice, cls: 'bg-c-3' },
  { label: t("Образование"), weight: WEIGHTS.education, cls: 'bg-c-4' },
  { label: t("Письмо"), weight: WEIGHTS.letter, cls: 'bg-c-5' },
  { label: t("Структура"), weight: WEIGHTS.structure, cls: 'bg-c-6' },
]))

const ROLES = localized(() => ([
  {
    title: t("Кандидат"),
    to: '/candidate',
    link: t("Проверить резюме"),
    points: [
      t("Проверяет резюме под любую вакансию: из каталога, по ссылке или по тексту"),
      t("Получает конкретные правки и видит, какие вакансии подходят ему больше"),
      t("Отправляет отклик или сохраняет резюме в базе кандидатов"),
    ],
  },
  {
    title: 'HR',
    to: '/hr',
    link: t("Открыть отклики"),
    points: [
      t("Все отклики в одной таблице с баллом 0–100 и разбором оценки"),
      t("Подбор: ссылка на вакансию и пачка резюме — на выходе рейтинг кандидатов"),
      t("База кандидатов подсказывает тех, кто уже проверял похожие вакансии"),
    ],
  },
  {
    title: t("Администратор"),
    to: '/admin',
    link: t("Управлять каталогом"),
    points: [
      t("Ведёт каталог вакансий и требования к ним"),
      t("Видит, какие вакансии проверяют чаще всего"),
      t("Добавляет в каталог вакансии, которые пользователи искали, но не нашли"),
    ],
  },
]))

const SOURCES = localized(() => ([
  { icon: <ListChecks className="size-5" />, title: t("Каталог"), text: t("{0} вакансий по направлениям: разработка, данные, QA, дизайн, аналитика, менеджмент.", { 0: DEMO_VACANCIES.length }) },
  { icon: <Link2 className="size-5" />, title: t("Ссылка"), text: t("Вставьте адрес вакансии с hh.ru или другой площадки — система сама получит описание и требования.") },
  { icon: <FileSearch className="size-5" />, title: t("Текст"), text: t("Если по ссылке не получилось, вставьте описание вакансии текстом: требования будут найдены в нём.") },
]))

function DemoAnalysis() {
  const demo = useMemo(() => {
    const apps = buildDemoApplications()
    const app = apps.find((a) => a.id === 'a-13') ?? apps[0]
    const vacancy = DEMO_VACANCIES.find((v) => v.id === app.vacancyId) ?? DEMO_VACANCIES[0]
    // name, title, contacts and the skills line: short enough to show whole
    const lines = app.resumeText.split('\n').filter((l) => l.trim())
    const skillsAt = lines.findIndex((l) => /^навыки/i.test(l.trim()))
    const excerpt = [...lines.slice(0, 3), ...(skillsAt > 2 ? lines.slice(skillsAt, skillsAt + 2) : [])].join('\n')
    return { app, vacancy, excerpt }
  }, [])
  const { app, vacancy, excerpt } = demo
  const a = app.analysis
  const firstRec = a.recommendations[0]
  const requiredTotal = a.matchedRequired.length + a.missingRequired.length

  return (
    <div data-fx="tilt spot" className="fx-card rounded-lg bg-surface text-ink shadow-lift">
      <div className="flex flex-wrap items-center justify-between gap-2 px-5 pt-4">
        <p className="font-semibold text-ink">
          {tr(vacancy.title)} · {vacancy.level}
        </p>
        <Chip tone="primary">{t("Пример анализа")}</Chip>
      </div>
      <div className="flex flex-col gap-4 p-5">
        <ScoreScale score={a.score} />
        <div className="grid grid-cols-3 gap-2.5">
          <MetricTile tone="lilac" icon={<ListChecks className="size-4" />} value={`${a.matchedRequired.length}/${requiredTotal}`} label={t("ключевых навыков")} />
          <MetricTile tone="rose" icon={<BriefcaseBusiness className="size-4" />} value={a.yearsDetected === null ? '—' : `${a.yearsDetected}`} label={t("лет опыта")} />
          <MetricTile tone="mint" icon={<Users className="size-4" />} value={a.recommendations.length} label={t("советов")} />
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <div className="min-w-0">
            <p className="mb-2 text-sm font-medium text-ink-2">{t("Резюме · совпадения выделены")}</p>
            <div className="text-sm">
              <HighlightedText text={excerpt} terms={skillTermsFor(vacancy)} />
            </div>
          </div>
          <div className="min-w-0">
            <p className="mb-2 text-sm font-medium text-ink-2">{t("Не хватает в резюме")}</p>
            <ul className="flex flex-wrap gap-1.5">
              {a.missingRequired.concat(a.missingNice).slice(0, 5).map((s) => (
                <li key={s}>
                  <Chip tone="bad" icon={<X className="size-3.5" aria-hidden="true" />}>
                    {tr(s)}
                  </Chip>
                </li>
              ))}
            </ul>
          </div>
        </div>
        {firstRec && (
          <AiNote title={tr(firstRec.title)}>
            {t("Совет по резюме: до")} <span className="tabular font-semibold text-ink">+{firstRec.gain}</span> {t("к оценке")}
          </AiNote>
        )}
      </div>
    </div>
  )
}

export default function Home() {
  return (
    <Page>
      <section className="band relative overflow-hidden rounded-xl shadow-lift">
        <div className="grid items-center gap-8 px-5 py-8 sm:px-10 sm:py-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:gap-12">
          <div className="rise-in">
            <h1 className="text-[1.9rem] font-semibold leading-[1.12] tracking-[-0.03em] text-balance sm:text-[2.5rem] xl:text-[2.85rem]">
              {t("Насколько резюме подходит вакансии — видно до\u00a0отправки")}
            </h1>
            <p className="mt-5 max-w-xl text-lg text-white/90">
              {t("CV Match сравнивает резюме и сопроводительное письмо с требованиями любой вакансии — из каталога или по ссылке, — ставит оценку от 0 до 100 и подсказывает, что дописать.")}
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <ButtonLink id="hero-cta" to="/candidate" variant="white" className="h-12 px-6 text-base">
                <Upload className="size-5" aria-hidden="true" />
                {t("Загрузить резюме")}
              </ButtonLink>
              <ButtonLink to="/hr" variant="band" className="h-12 px-6 text-base">
                {t("Я рекрутер")}
              </ButtonLink>
            </div>
          </div>
          <div className="rise-in [animation-delay:120ms]">
            <DemoAnalysis />
          </div>
        </div>
      </section>

      <section aria-labelledby="sources" className="mt-6">
        <Panel as="div" className="p-5 sm:p-8">
          <h2 id="sources" className="text-2xl font-semibold tracking-[-0.02em] text-ink">
            {t("Любая вакансия, а не только из списка")}
          </h2>
          <ul className="mt-6 grid gap-3 md:grid-cols-3">
            {SOURCES.map((s, i) => (
              <li key={s.title} data-fx="spot" className={`fx-card rounded-md p-5 ${['tile-lilac', 'tile-rose', 'tile-mint'][i]}`}>
                <span className="text-ink" aria-hidden="true">
                  {s.icon}
                </span>
                <h3 className="mt-3 text-lg font-semibold text-ink">{s.title}</h3>
                <p className="mt-1 text-ink-2">{s.text}</p>
              </li>
            ))}
          </ul>
        </Panel>
      </section>

      <section aria-labelledby="how" className="mt-6">
        <Panel as="div" className="p-5 sm:p-8">
          <h2 id="how" className="text-2xl font-semibold tracking-[-0.02em] text-ink">
            {t("Как это работает для кандидата")}
          </h2>
          <ol className="mt-8 grid gap-8 md:grid-cols-3 md:gap-0">
            {STEPS.map((s, i) => (
              <li key={s.title} className="relative md:pr-10">
                <div className="flex items-center gap-3">
                  <span className="tabular flex size-10 shrink-0 items-center justify-center rounded-full bg-cta font-semibold text-on-primary">
                    {i + 1}
                  </span>
                  {i < STEPS.length - 1 && <span className="hidden h-0.5 flex-1 rounded-full bg-line md:block" aria-hidden="true" />}
                </div>
                <h3 className="mt-4 text-lg font-semibold text-ink">{s.title}</h3>
                <p className="mt-1.5 max-w-xs text-ink-2">{s.text}</p>
              </li>
            ))}
          </ol>
        </Panel>
      </section>

      <section aria-labelledby="score" className="mt-6">
        <Panel as="div" className="grid gap-8 p-5 sm:p-8 lg:grid-cols-[0.8fr_1.2fr]">
          <div>
            <h2 id="score" className="text-2xl font-semibold tracking-[-0.02em] text-ink">
              {t("Из чего складывается оценка")}
            </h2>
            <p className="mt-4 max-w-md text-ink-2">
              {t("Каждый балл объясним: оценка — это сумма шести критериев с фиксированными весами. Кандидат и рекрутер видят один и тот же разбор.")}
            </p>
            <p className="mt-4 max-w-md text-sm text-ink-2">
              {t("В текущей версии анализ выполняется в браузере по ключевым словам и правилам. Подключение языковой модели — следующий этап вместе с бэкендом.")}
            </p>
          </div>
          <div className="self-center">
            <div
              className="flex h-12 overflow-hidden rounded-full"
              role="img"
              aria-label={t("Веса критериев: {0}", { 0: CRITERIA.map((c) => `${c.label.toLowerCase()} ${c.weight}%`).join(', ') })}
            >
              {CRITERIA.map((c, i) => (
                <div key={c.label} className="border-r-2 border-surface last:border-r-0" style={{ width: `${c.weight}%` }}>
                  <div className={`rise-bar h-full origin-left ${c.cls}`} style={{ animationDelay: `${i * 70}ms` }} />
                </div>
              ))}
            </div>
            <ul className="mt-5 grid gap-x-6 gap-y-3 min-[360px]:grid-cols-2 sm:grid-cols-3">
              {CRITERIA.map((c) => (
                <li key={c.label} className="flex items-baseline gap-2.5">
                  <span className={`size-2.5 shrink-0 translate-y-[-1px] rounded-full ${c.cls}`} aria-hidden="true" />
                  <span className="text-ink">{c.label}</span>
                  <span className="tabular ml-auto font-semibold text-ink sm:ml-0">{c.weight}%</span>
                </li>
              ))}
            </ul>
          </div>
        </Panel>
      </section>

      <section aria-labelledby="roles" className="mt-6">
        <h2 id="roles" className="px-1 text-2xl font-semibold tracking-[-0.02em] text-ink">
          {t("Три роли в одной системе")}
        </h2>
        <div className="mt-5 grid gap-4 md:grid-cols-3">
          {ROLES.map((r) => (
            <Panel key={r.title} as="div" className="fx-card flex flex-col p-5 sm:p-6" data-fx="spot">
              <h3 className="text-lg font-semibold text-ink">{r.title}</h3>
              <ul className="mt-3 flex flex-1 flex-col gap-2 text-ink-2">
                {r.points.map((p) => (
                  <li key={p} className="flex gap-2">
                    <span className="mt-2.5 size-1.5 shrink-0 rounded-full bg-primary" aria-hidden="true" />
                    {p}
                  </li>
                ))}
              </ul>
              <Link to={r.to} className="mt-5 inline-flex items-center gap-1.5 self-start rounded-full font-medium text-primary hover:text-primary-hover hover:underline">
                {r.link}
                <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
            </Panel>
          ))}
        </div>
      </section>
    </Page>
  )
}
