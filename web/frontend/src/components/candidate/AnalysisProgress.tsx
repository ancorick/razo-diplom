import { Check, Loader2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Button, Panel } from '../ui'
import { t, localized } from '../../i18n'

const STAGES = localized(() => ([
  t("Читаем текст резюме"),
  t("Находим навыки, опыт и образование"),
  t("Сравниваем с требованиями вакансии"),
  t("Оцениваем сопроводительное письмо"),
  t("Формируем рекомендации"),
]))

const STEP_MS = 520

export function AnalysisProgress({ vacancyTitle, onDone, onCancel }: { vacancyTitle: string; onDone: () => void; onCancel: () => void }) {
  const [current, setCurrent] = useState(0)
  const doneRef = useRef(onDone)
  doneRef.current = onDone
  const headingRef = useRef<HTMLHeadingElement>(null)

  useEffect(() => {
    headingRef.current?.focus()
  }, [])

  useEffect(() => {
    if (current >= STAGES.length) {
      const id = window.setTimeout(() => doneRef.current(), 250)
      return () => window.clearTimeout(id)
    }
    const id = window.setTimeout(() => setCurrent((c) => c + 1), STEP_MS)
    return () => window.clearTimeout(id)
  }, [current])

  const pct = Math.round((Math.min(current, STAGES.length) / STAGES.length) * 100)

  return (
    <Panel className="mx-auto max-w-xl p-6 sm:p-8">
      <h2 ref={headingRef} tabIndex={-1} className="text-xl font-semibold text-ink outline-none">
        {t("Анализируем резюме")}
      </h2>
      <p className="mt-1 text-ink-2">{t("Вакансия «")}{vacancyTitle}»</p>

      <div
        className="mt-6 h-2.5 overflow-hidden rounded-full bg-panel"
        role="progressbar"
        aria-label={t("Ход анализа")}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
      >
        <div className="h-full origin-left rounded-full bg-cta transition-transform duration-500 ease-[var(--ease-out-expo)]" style={{ transform: `scaleX(${pct / 100})` }} />
      </div>

      <ol className="mt-6 flex flex-col gap-3">
        {STAGES.map((s, i) => {
          const state = i < current ? 'done' : i === current ? 'active' : 'wait'
          return (
            <li key={s} className={`flex items-center gap-3 ${state === 'wait' ? 'text-ink-3' : 'text-ink'}`}>
              <span
                className={`flex size-6 shrink-0 items-center justify-center rounded-full transition-colors duration-200 ${
                  state === 'done' ? 'bg-go text-on-go' : state === 'active' ? 'bg-primary-soft text-primary' : 'border border-line-strong'
                }`}
              >
                {state === 'done' && <Check className="size-3.5" strokeWidth={3} aria-hidden="true" />}
                {state === 'active' && <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />}
              </span>
              <span className={state === 'active' ? 'font-medium' : ''}>{s}</span>
              <span className="sr-only">{state === 'done' ? t("— готово") : state === 'active' ? t("— выполняется") : ''}</span>
            </li>
          )
        })}
      </ol>

      <p className="sr-only" aria-live="polite">
        {current < STAGES.length ? STAGES[current] : t("Анализ завершён")}
      </p>

      <Button variant="ghost" size="sm" className="mt-6 -ml-3" onClick={onCancel}>
        {t("Отменить")}
      </Button>
    </Panel>
  )
}
