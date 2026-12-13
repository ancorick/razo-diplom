import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { saveVacancy } from '../../api'
import { inferCategory, toSkill } from '../../lib/skills'
import { CATEGORIES, type Category, type Level, type Vacancy, type VacancyDraft } from '../../types'
import { Select } from '../Select'
import { Button, Panel } from '../ui'
import { t, tr } from '../../i18n'

const LEVELS: Level[] = ['Junior', 'Middle', 'Senior']
const FORMATS: Vacancy['format'][] = ['Офис', 'Гибрид', 'Удалённо']

const toList = (skills: Vacancy['requiredSkills']) => skills.map((s) => s.name).join(', ')
const fromList = (value: string) =>
  value
    .split(/[,;\n]/)
    .map((s) => s.trim())
    .filter(Boolean)
    .map((name) => toSkill(name))

interface Props {
  initial?: Vacancy
  /** requirements of a requested outside vacancy, used to prefill a new one */
  draft?: VacancyDraft
  onDone: (saved?: Vacancy) => void
}

export function VacancyForm({ initial: existing, draft, onDone }: Props) {
  const id = useId()
  // `existing` is being edited; a draft only prefills the fields of a new vacancy
  const initial: (VacancyDraft & { id?: string; active?: boolean }) | undefined = existing ?? draft
  const [category, setCategory] = useState<Category>(initial?.category ?? 'Другое')
  const [categoryTouched, setCategoryTouched] = useState(Boolean(initial))
  const [title, setTitle] = useState(initial?.title ?? '')
  const [level, setLevel] = useState<Level>(initial?.level ?? 'Middle')
  const [team, setTeam] = useState(initial?.team ?? '')
  const [location, setLocation] = useState(initial?.location ?? 'Yerevan')
  const [format, setFormat] = useState<Vacancy['format']>(initial?.format ?? 'Гибрид')
  const [summary, setSummary] = useState(initial?.summary ?? '')
  const [required, setRequired] = useState(initial ? toList(initial.requiredSkills) : '')
  const [nice, setNice] = useState(initial ? toList(initial.niceSkills) : '')
  const [minYears, setMinYears] = useState(String(initial?.minYears ?? 1))
  const [higher, setHigher] = useState(initial?.requiresHigherEducation ?? false)
  const [active, setActive] = useState(initial?.active ?? true)
  const [errors, setErrors] = useState<{ title?: string; required?: string; minYears?: string }>({})
  const [busy, setBusy] = useState(false)
  const [saveError, setSaveError] = useState('')
  const titleRef = useRef<HTMLInputElement>(null)
  const requiredRef = useRef<HTMLTextAreaElement>(null)
  const yearsRef = useRef<HTMLInputElement>(null)
  const headingRef = useRef<HTMLHeadingElement>(null)

  // the form opens inline: move focus to its heading so keyboard and screen-reader users land in it
  useEffect(() => {
    headingRef.current?.focus()
  }, [])

  async function submit(e: FormEvent) {
    e.preventDefault()
    const next: typeof errors = {}
    if (title.trim().length < 3) next.title = t("Укажите название вакансии")
    if (fromList(required).length < 2) next.required = t("Перечислите хотя бы два обязательных навыка через запятую")
    const years = Number(minYears)
    if (minYears.trim() === '' || !Number.isInteger(years) || years < 0 || years > 20) next.minYears = t("Целое число от 0 до 20")
    setErrors(next)
    if (next.title) return titleRef.current?.focus()
    if (next.required) return requiredRef.current?.focus()
    if (next.minYears) return yearsRef.current?.focus()

    setBusy(true)
    // Keep existing aliases for unchanged skills so matching quality is not lost on edit.
    const keepAliases = (list: Vacancy['requiredSkills'], old: Vacancy['requiredSkills'] = []) =>
      list.map((s) => old.find((o) => o.name.toLowerCase() === s.name.toLowerCase()) ?? s)
    setSaveError('')
    let saved: Vacancy
    try {
      saved = await saveVacancy({
      id: existing?.id,
      title: title.trim(),
      category: categoryTouched ? category : inferCategory(title, fromList(required)),
      level,
      team: team.trim() || '—',
      location: location.trim() || '—',
      format,
      summary: summary.trim(),
      requiredSkills: keepAliases(fromList(required), initial?.requiredSkills),
      niceSkills: keepAliases(fromList(nice), initial?.niceSkills),
      minYears: years,
      requiresHigherEducation: higher,
      active,
      })
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : t("Не удалось сохранить вакансию"))
      setBusy(false)
      return
    }
    setBusy(false)
    onDone(saved)
  }

  const err = (key: keyof typeof errors) =>
    errors[key] ? (
      <p id={`${id}-${key}-e`} className="mt-1.5 text-sm font-medium text-bad">
        {errors[key]}
      </p>
    ) : null
  const describe = (key: keyof typeof errors, help?: string) =>
    [errors[key] ? `${id}-${key}-e` : '', help ?? ''].filter(Boolean).join(' ') || undefined

  return (
    <Panel className="rise-in p-5 sm:p-6" aria-labelledby={`${id}-t`}>
      <h2 ref={headingRef} tabIndex={-1} id={`${id}-t`} className="text-lg font-semibold text-ink">
        {existing ? t("Редактирование: {0}", { 0: existing.title }) : draft ? t("Новая вакансия по запросу: {0}", { 0: draft.title }) : t("Новая вакансия")}
      </h2>
      <p className="mt-1 text-sm text-ink-2">
        <span className="text-bad" aria-hidden="true">*</span> {t("— обязательные поля")}
      </p>
      <form noValidate onSubmit={submit} className="mt-4 grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label htmlFor={`${id}-title`} className="mb-1.5 block text-sm font-medium text-ink">
            {t("Название")} <span className="text-bad" aria-hidden="true">*</span>
          </label>
          <input ref={titleRef} id={`${id}-title`} className="field" required aria-required="true" value={title} onChange={(e) => setTitle(e.target.value)} aria-invalid={errors.title ? true : undefined} aria-describedby={describe('title')} />
          {err('title')}
        </div>
        <div className="sm:col-span-2">
          <Select<Category | ''>
            id={`${id}-cat`}
            label={t("Направление")}
            value={categoryTouched ? category : ''}
            onChange={(v) => {
              setCategoryTouched(v !== '')
              if (v) setCategory(v)
            }}
            describedBy={`${id}-cat-h`}
            labelClassName="text-sm font-medium text-ink"
            options={[...(existing ? [] : [{ value: '' as const, label: t("Определить по названию и навыкам") }]), ...CATEGORIES.map((c) => ({ value: c, label: tr(c) }))]}
          />
          <p id={`${id}-cat-h`} className="mt-1.5 text-sm text-ink-2">{t("По направлению вакансия попадает в фильтр каталога.")}</p>
        </div>
        <Select<Level> id={`${id}-level`} label={t("Уровень")} labelClassName="text-sm font-medium text-ink" value={level} onChange={setLevel} options={LEVELS.map((l) => ({ value: l, label: l }))} />
        <Select<Vacancy['format']> id={`${id}-format`} label={t("Формат работы")} labelClassName="text-sm font-medium text-ink" value={format} onChange={setFormat} options={FORMATS.map((f) => ({ value: f, label: f }))} />
        <div>
          <label htmlFor={`${id}-team`} className="mb-1.5 block text-sm font-medium text-ink">{t("Команда")}</label>
          <input id={`${id}-team`} className="field" value={team} onChange={(e) => setTeam(e.target.value)} />
        </div>
        <div>
          <label htmlFor={`${id}-loc`} className="mb-1.5 block text-sm font-medium text-ink">{t("Город")}</label>
          <input id={`${id}-loc`} className="field" autoComplete="address-level2" value={location} onChange={(e) => setLocation(e.target.value)} />
        </div>
        <div className="sm:col-span-2">
          <label htmlFor={`${id}-sum`} className="mb-1.5 block text-sm font-medium text-ink">{t("Описание")}</label>
          <textarea id={`${id}-sum`} className="field min-h-20" value={summary} onChange={(e) => setSummary(e.target.value)} />
        </div>
        <div className="sm:col-span-2">
          <label htmlFor={`${id}-req`} className="mb-1.5 block text-sm font-medium text-ink">
            {t("Обязательные навыки")} <span className="text-bad" aria-hidden="true">*</span>
          </label>
          <textarea ref={requiredRef} id={`${id}-req`} className="field min-h-20" required aria-required="true" value={required} onChange={(e) => setRequired(e.target.value)} aria-invalid={errors.required ? true : undefined} aria-describedby={describe('required', `${id}-req-h`)} />
          <p id={`${id}-req-h`} className="mt-1.5 text-sm text-ink-2">{t("Через запятую. Именно эти слова ищутся в резюме — 40% оценки.")}</p>
          {err('required')}
        </div>
        <div className="sm:col-span-2">
          <label htmlFor={`${id}-nice`} className="mb-1.5 block text-sm font-medium text-ink">{t("Желательные навыки")}</label>
          <textarea id={`${id}-nice`} className="field min-h-16" value={nice} onChange={(e) => setNice(e.target.value)} aria-describedby={`${id}-nice-h`} />
          <p id={`${id}-nice-h`} className="mt-1.5 text-sm text-ink-2">{t("Через запятую — 15% оценки.")}</p>
        </div>
        <div>
          <label htmlFor={`${id}-years`} className="mb-1.5 block text-sm font-medium text-ink">{t("Минимальный опыт, лет")}</label>
          <input ref={yearsRef} id={`${id}-years`} type="number" inputMode="numeric" min={0} max={20} className="field tabular" value={minYears} onChange={(e) => setMinYears(e.target.value)} aria-invalid={errors.minYears ? true : undefined} aria-describedby={describe('minYears')} />
          {err('minYears')}
        </div>
        <fieldset className="flex flex-col justify-end gap-2.5">
          <legend className="sr-only">{t("Дополнительно")}</legend>
          <label className="flex cursor-pointer items-center gap-2.5 text-ink">
            <input type="checkbox" className="size-4 accent-primary" checked={higher} onChange={(e) => setHigher(e.target.checked)} />
            {t("Требуется высшее образование")}
          </label>
          <label className="flex cursor-pointer items-center gap-2.5 text-ink">
            <input type="checkbox" className="size-4 accent-primary" checked={active} onChange={(e) => setActive(e.target.checked)} />
            {t("Вакансия открыта для откликов")}
          </label>
        </fieldset>
        {saveError && (
          <p role="alert" className="text-sm font-medium text-bad sm:col-span-2">
            {saveError}
          </p>
        )}
        <div className="flex flex-wrap gap-3 pt-2 sm:col-span-2">
          <Button type="submit" variant="go" loading={busy}>
            {existing ? t("Сохранить изменения") : t("Создать вакансию")}
          </Button>
          <Button variant="secondary" onClick={() => onDone()}>
            {t("Отмена")}
          </Button>
        </div>
      </form>
    </Panel>
  )
}
