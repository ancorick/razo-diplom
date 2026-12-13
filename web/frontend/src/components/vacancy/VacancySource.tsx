import { Check, Link2, MapPin, Pencil, Search, X } from 'lucide-react'
import { useId, useMemo, useState } from 'react'
import { vacancyFromText, vacancyFromUrl, type VacancyOrigin } from '../../api'
import { experienceRequirement } from '../../lib/analyzer'
import { toSkill } from '../../lib/skills'
import { CATEGORIES, type Category, type Vacancy, type VacancySource as SourceKind } from '../../types'
import { Button, Chip, Pills, type PillItem } from '../ui'
import { t, localized, tr } from '../../i18n'

/** The vacancy a check or a screening runs against, with where it came from. */
export interface ChosenVacancy {
  vacancy: Vacancy
  origin: VacancyOrigin
  /** host of the page the vacancy was read from */
  site?: string
}

interface Props {
  /** open catalogue vacancies */
  vacancies: Vacancy[]
  value: ChosenVacancy | null
  onChange: (value: ChosenVacancy | null) => void
  error?: string
  legend?: string
  hint?: string
}

const MODES: Array<PillItem<SourceKind>> = localized(() => ([
  { value: 'catalog', label: t("Из каталога") },
  { value: 'url', label: t("По ссылке") },
  { value: 'text', label: t("Вставить текст") },
]))

const VISIBLE_ROWS = 6
const splitList = (value: string) =>
  value
    .split(/[,;\n]/)
    .map((s) => s.trim())
    .filter(Boolean)

/** Parsed requirements of an outside vacancy, with a way to correct them. */
function ParsedVacancy({ chosen, onChange, onReset }: { chosen: ChosenVacancy; onChange: (value: ChosenVacancy) => void; onReset: () => void }) {
  const id = useId()
  const { vacancy } = chosen
  const [editing, setEditing] = useState(false)
  const [title, setTitle] = useState(vacancy.title)
  const [required, setRequired] = useState(vacancy.requiredSkills.map((s) => s.name).join(', '))
  const [nice, setNice] = useState(vacancy.niceSkills.map((s) => s.name).join(', '))
  const [years, setYears] = useState(String(vacancy.minYears))
  const [editError, setEditError] = useState('')

  function apply() {
    const requiredSkills = splitList(required).map(toSkill)
    const minYears = Number(years)
    if (title.trim().length < 3) return setEditError(t("Укажите название вакансии"))
    if (requiredSkills.length < 1) return setEditError(t("Нужен хотя бы один обязательный навык"))
    if (!Number.isInteger(minYears) || minYears < 0 || minYears > 20) return setEditError(t("Опыт: целое число от 0 до 20"))
    const taken = new Set(requiredSkills.map((s) => s.name.toLowerCase()))
    setEditError('')
    setEditing(false)
    onChange({
      ...chosen,
      vacancy: {
        ...vacancy,
        title: title.trim(),
        requiredSkills,
        niceSkills: splitList(nice)
          .map(toSkill)
          .filter((s) => !taken.has(s.name.toLowerCase())),
        minYears,
      },
    })
  }

  return (
    <div className="mt-4 rounded-md border border-line bg-canvas p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-semibold text-ink [overflow-wrap:anywhere]">
            {tr(vacancy.title)} <span className="font-normal text-ink-2">· {vacancy.level}</span>
          </p>
          <p className="mt-0.5 text-sm text-ink-2">
            {[chosen.site, vacancy.team !== '—' ? tr(vacancy.team) : '', vacancy.location !== '—' ? tr(vacancy.location) : '', tr(vacancy.format).toLowerCase(), experienceRequirement(vacancy.minYears), vacancy.requiresHigherEducation ? t("высшее образование") : '']
              .filter(Boolean)
              .join(' · ')}
          </p>
        </div>
        <Button variant="ghost" size="sm" onClick={onReset}>
          <X className="size-4" aria-hidden="true" />
          {t("Другая вакансия")}
        </Button>
      </div>

      <p className="mt-4 text-sm font-medium text-ink-2">{t("Обязательные навыки ·")} {vacancy.requiredSkills.length}</p>
      <ul className="mt-1.5 flex flex-wrap gap-1.5">
        {vacancy.requiredSkills.map((s) => (
          <li key={s.name}>
            <Chip tone="primary">{tr(s.name)}</Chip>
          </li>
        ))}
      </ul>
      {vacancy.niceSkills.length > 0 && (
        <>
          <p className="mt-3 text-sm font-medium text-ink-2">{t("Будет плюсом ·")} {vacancy.niceSkills.length}</p>
          <ul className="mt-1.5 flex flex-wrap gap-1.5">
            {vacancy.niceSkills.map((s) => (
              <li key={s.name}>
                <Chip>{tr(s.name)}</Chip>
              </li>
            ))}
          </ul>
        </>
      )}

      {editing ? (
        <div className="mt-4 grid gap-3 border-t border-line pt-4 sm:grid-cols-[1fr_8rem]">
          <div>
            <label htmlFor={`${id}-title`} className="mb-1.5 block text-sm font-medium text-ink">{t("Название")}</label>
            <input id={`${id}-title`} className="field" value={title} onChange={(e) => setTitle(e.target.value)} />
          </div>
          <div>
            <label htmlFor={`${id}-years`} className="mb-1.5 block text-sm font-medium text-ink">{t("Опыт, лет")}</label>
            <input id={`${id}-years`} type="number" inputMode="numeric" min={0} max={20} className="field tabular" value={years} onChange={(e) => setYears(e.target.value)} />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor={`${id}-req`} className="mb-1.5 block text-sm font-medium text-ink">{t("Обязательные навыки, через запятую")}</label>
            <textarea id={`${id}-req`} className="field min-h-20" value={required} onChange={(e) => setRequired(e.target.value)} />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor={`${id}-nice`} className="mb-1.5 block text-sm font-medium text-ink">{t("Будет плюсом, через запятую")}</label>
            <textarea id={`${id}-nice`} className="field min-h-16" value={nice} onChange={(e) => setNice(e.target.value)} />
          </div>
          {editError && (
            <p role="alert" className="text-sm font-medium text-bad sm:col-span-2">
              {editError}
            </p>
          )}
          <div className="flex flex-wrap gap-2 sm:col-span-2">
            <Button size="sm" onClick={apply}>{t("Применить")}</Button>
            <Button size="sm" variant="secondary" onClick={() => setEditing(false)}>{t("Отмена")}</Button>
          </div>
        </div>
      ) : (
        <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-line pt-3">
          <p className="min-w-0 flex-1 basis-56 text-sm text-ink-2">{t("Требования определены автоматически по тексту вакансии. Проверьте их — от них зависит оценка.")}</p>
          <Button variant="secondary" size="sm" onClick={() => setEditing(true)}>
            <Pencil className="size-4" aria-hidden="true" />
            {t("Исправить требования")}
          </Button>
        </div>
      )}
    </div>
  )
}

export function VacancySource({ vacancies, value, onChange, error, legend = t("Вакансия"), hint = t("Резюме сравнивается с требованиями этой вакансии.") }: Props) {
  const id = useId()
  const [mode, setMode] = useState<SourceKind>(value?.origin.source ?? 'catalog')
  // a vacancy chosen from outside (sample, «вам также подходят») switches the mode to match it
  const [seen, setSeen] = useState(value)
  if (value !== seen) {
    setSeen(value)
    if (value && value.origin.source !== mode) setMode(value.origin.source)
  }
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState<Category | 'all'>('all')
  const [showAll, setShowAll] = useState(false)
  const [url, setUrl] = useState('')
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [loadError, setLoadError] = useState('')

  const categoryItems = useMemo(() => {
    const counts = new Map<Category, number>()
    vacancies.forEach((v) => counts.set(v.category, (counts.get(v.category) ?? 0) + 1))
    return [
      { value: 'all' as const, label: t("Все"), count: vacancies.length },
      ...CATEGORIES.filter((c) => counts.has(c)).map((c) => ({ value: c, label: tr(c), count: counts.get(c) })),
    ]
  }, [vacancies])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase().replace(/ё/g, 'е')
    return vacancies.filter((v) => {
      if (category !== 'all' && v.category !== category) return false
      if (!q) return true
      const haystack = [v.title, v.level, v.location, ...v.requiredSkills.map((s) => s.name), ...v.niceSkills.map((s) => s.name)].join(' ').toLowerCase().replace(/ё/g, 'е')
      return haystack.includes(q)
    })
  }, [vacancies, query, category])

  const selectedId = value?.origin.source === 'catalog' ? value.vacancy.id : ''
  // the chosen row never drops out of sight when the list is collapsed
  const visible = showAll ? filtered : filtered.filter((v, i) => i < VISIBLE_ROWS || v.id === selectedId)

  function switchMode(next: SourceKind) {
    if (next === mode) return
    setMode(next)
    setLoadError('')
    onChange(null)
  }

  async function load(kind: 'url' | 'text') {
    setBusy(true)
    setLoadError('')
    try {
      if (kind === 'url') {
        const result = await vacancyFromUrl(url)
        onChange({ vacancy: result.vacancy, origin: { source: 'url', url: result.url }, site: result.site })
      } else {
        onChange({ vacancy: await vacancyFromText(text), origin: { source: 'text' } })
      }
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : t("Не удалось разобрать вакансию"))
    } finally {
      setBusy(false)
    }
  }

  const parsed = value && value.origin.source !== 'catalog' && value.origin.source === mode ? value : null

  return (
    <div>
      <h2 id={`${id}-t`} className="text-lg font-semibold text-ink">
        {legend}
      </h2>
      <p className="mt-1 text-sm text-ink-2">{hint}</p>
      {error && (
        <p id={`${id}-e`} role="alert" className="mt-2 text-sm font-medium text-bad">
          {error}
        </p>
      )}
      <Pills className="mt-4" items={MODES} value={mode} onChange={switchMode} label={t("Откуда взять вакансию")} />

      {mode === 'catalog' && (
        <>
          <div className="relative mt-4">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-ink-3" aria-hidden="true" />
            <label htmlFor={`${id}-q`} className="sr-only">{t("Поиск по названию или навыку")}</label>
            <input
              id={`${id}-q`}
              type="search"
              className="field pl-10"
              placeholder={t("Название или навык: Python, C#, тестирование…")}
              value={query}
              onChange={(e) => {
                setQuery(e.target.value)
                setShowAll(false)
              }}
            />
          </div>
          <Pills
            className="mt-3"
            items={categoryItems}
            value={category}
            onChange={(c) => {
              setCategory(c)
              setShowAll(false)
            }}
            label={t("Направление")}
          />
          <p className="tabular mt-3 text-sm text-ink-2" role="status">
            {filtered.length ? t("Найдено: {0}", { 0: filtered.length }) : t("Ничего не найдено")}
          </p>
          {filtered.length === 0 ? (
            <div className="mt-2 rounded-md bg-canvas p-4 text-sm text-ink-2">
              {t("В каталоге нет такой вакансии. Проверьте резюме по ссылке на вакансию или вставьте её текст — подойдёт любая площадка.")}
              <div className="mt-3 flex flex-wrap gap-2">
                <Button size="sm" variant="secondary" onClick={() => switchMode('url')}>{t("По ссылке")}</Button>
                <Button size="sm" variant="secondary" onClick={() => switchMode('text')}>{t("Вставить текст")}</Button>
              </div>
            </div>
          ) : (
            <fieldset className="mt-2" aria-describedby={error ? `${id}-e` : undefined}>
              <legend className="sr-only">{t("Вакансии каталога")}</legend>
              <div className="stagger flex flex-col gap-2">
                {visible.map((v) => {
                  const checked = v.id === selectedId
                  const extra = v.requiredSkills.length - 4
                  return (
                    <label key={v.id} className={`vacancy-option group ${checked ? 'is-checked' : ''}`}>
                      <input
                        type="radio"
                        name={`${id}-vacancy`}
                        data-vacancy-radio
                        value={v.id}
                        checked={checked}
                        onChange={() => onChange({ vacancy: v, origin: { source: 'catalog' } })}
                        className="peer sr-only"
                      />
                      <span className="vacancy-radio" aria-hidden="true">
                        <Check className="size-3.5" strokeWidth={3} />
                      </span>
                      <span className="flex min-w-0 flex-1 flex-col gap-1.5">
                        <span className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                          <span className="font-semibold text-ink">{tr(v.title)}</span>
                          <span className="text-sm text-ink-2">{v.level}</span>
                          <span className="ml-auto rounded-full bg-panel px-2 py-0.5 text-xs font-medium text-ink-2 group-[.is-checked]:bg-surface">{tr(v.category)}</span>
                        </span>
                        <span className="flex items-center gap-1 text-sm text-ink-2">
                          <MapPin className="size-3.5 shrink-0" aria-hidden="true" />
                          {tr(v.location)}, {tr(v.format).toLowerCase()} · {experienceRequirement(v.minYears)}
                        </span>
                        <span className="flex flex-wrap gap-1">
                          {v.requiredSkills.slice(0, 4).map((s) => (
                            <span key={s.name} className="rounded-full border border-line bg-surface px-2 py-0.5 text-xs font-medium text-ink-2 transition-colors duration-(--dur-fast) group-[.is-checked]:border-primary/30 group-[.is-checked]:text-primary-ink">
                              {tr(s.name)}
                            </span>
                          ))}
                          {extra > 0 && <span className="px-1 py-0.5 text-xs font-medium text-ink-3">+{extra}</span>}
                        </span>
                      </span>
                    </label>
                  )
                })}
              </div>
              {filtered.length > visible.length && (
                <Button className="mt-3" variant="secondary" size="sm" onClick={() => setShowAll(true)}>
                  {t("Показать все")} {filtered.length}
                </Button>
              )}
            </fieldset>
          )}
        </>
      )}

      {mode === 'url' && !parsed && (
        <form
          className="mt-4"
          noValidate
          onSubmit={(e) => {
            e.preventDefault()
            e.stopPropagation()
            void load('url')
          }}
        >
          <label htmlFor={`${id}-url`} className="mb-1.5 block text-sm font-medium text-ink">{t("Ссылка на вакансию")}</label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <div className="relative flex-1">
              <Link2 className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-ink-3" aria-hidden="true" />
              <input
                id={`${id}-url`}
                type="url"
                inputMode="url"
                autoComplete="off"
                className="field pl-10"
                placeholder="https://hh.ru/vacancy/…"
                value={url}
                aria-describedby={`${id}-url-h`}
                aria-invalid={loadError ? true : undefined}
                onChange={(e) => setUrl(e.target.value)}
              />
            </div>
            <Button type="submit" loading={busy} disabled={!url.trim()}>
              {busy ? t("Читаем страницу…") : t("Получить вакансию")}
            </Button>
          </div>
          <p id={`${id}-url-h`} className="mt-1.5 text-sm text-ink-2">
            {t("hh.ru, Хабр Карьера и другие площадки. Если сайт не отдаёт вакансию, вставьте её текст.")}
          </p>
        </form>
      )}

      {mode === 'text' && !parsed && (
        <form
          className="mt-4"
          noValidate
          onSubmit={(e) => {
            e.preventDefault()
            e.stopPropagation()
            void load('text')
          }}
        >
          <label htmlFor={`${id}-text`} className="mb-1.5 block text-sm font-medium text-ink">{t("Текст вакансии")}</label>
          <textarea
            id={`${id}-text`}
            className="field min-h-44"
            placeholder={t("Скопируйте описание вакансии целиком: название, задачи, требования, условия")}
            value={text}
            maxLength={60000}
            aria-invalid={loadError ? true : undefined}
            onChange={(e) => setText(e.target.value)}
          />
          <Button type="submit" className="mt-3" loading={busy} disabled={text.trim().length < 20}>
            {t("Разобрать описание")}
          </Button>
        </form>
      )}

      {loadError && mode !== 'catalog' && !parsed && (
        <div role="alert" className="mt-3 rounded-md bg-bad-soft px-4 py-3 text-sm text-bad-ink">
          {loadError}
          {mode === 'url' && (
            <div className="mt-2">
              <Button size="sm" variant="secondary" onClick={() => switchMode('text')}>{t("Вставить текст вакансии")}</Button>
            </div>
          )}
        </div>
      )}

      {parsed && <ParsedVacancy key={parsed.vacancy.id} chosen={parsed} onChange={onChange} onReset={() => onChange(null)} />}
    </div>
  )
}
