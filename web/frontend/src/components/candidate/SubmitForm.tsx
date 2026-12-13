import { Send } from 'lucide-react'
import { useId, useRef, useState, type FormEvent } from 'react'
import { Button, Panel } from '../ui'
import { t } from '../../i18n'

export interface SubmitValues {
  name: string
  email: string
}

interface Props {
  initial: SubmitValues
  lowScore: boolean
  /**
   * apply — an application to a catalogue vacancy (joining the talent base is optional);
   * pool — the vacancy is from another site, so the only thing to do is join the base.
   */
  mode: 'apply' | 'pool'
  onSubmit: (v: SubmitValues & { joinPool: boolean }) => Promise<void>
}

const EMAIL_RE = /^[a-z0-9._%+-]{1,64}@[a-z0-9-]{1,63}(?:\.[a-z0-9-]{1,63})*\.[a-z]{2,24}$/i

export function SubmitForm({ initial, lowScore, mode, onSubmit }: Props) {
  const id = useId()
  const [values, setValues] = useState(initial)
  const [consent, setConsent] = useState(false)
  const [share, setShare] = useState(false)
  const [errors, setErrors] = useState<Partial<Record<'name' | 'email' | 'consent', string>>>({})
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState<string | null>(null)
  const refs = {
    name: useRef<HTMLInputElement>(null),
    email: useRef<HTMLInputElement>(null),
    consent: useRef<HTMLInputElement>(null),
  }

  function validate() {
    const next: typeof errors = {}
    if (values.name.trim().split(/\s+/).length < 2) next.name = t("Укажите фамилию и имя")
    if (!EMAIL_RE.test(values.email.trim())) next.email = t("Проверьте email: например, ivanov@mail.ru")
    if (!consent) next.consent = mode === 'apply' ? t("Нужно согласие на обработку данных, чтобы отправить отклик") : t("Нужно согласие, чтобы сохранить резюме в базе кандидатов")
    return next
  }

  async function handle(e: FormEvent) {
    e.preventDefault()
    const next = validate()
    setErrors(next)
    const firstInvalid = (['name', 'email', 'consent'] as const).find((k) => next[k])
    if (firstInvalid) {
      refs[firstInvalid].current?.focus()
      return
    }
    setBusy(true)
    setFailed(null)
    try {
      await onSubmit({ name: values.name.trim(), email: values.email.trim(), joinPool: mode === 'pool' || share })
    } catch {
      setFailed(mode === 'apply' ? t("Не удалось отправить отклик. Попробуйте ещё раз.") : t("Не удалось сохранить резюме. Попробуйте ещё раз."))
      setBusy(false)
    }
  }

  return (
    <Panel className="p-5 sm:p-6" aria-labelledby={`${id}-t`}>
      <h3 id={`${id}-t`} className="text-base font-semibold text-ink">
        {mode === 'apply' ? t("Отправить отклик") : t("Попасть в базу кандидатов")}
      </h3>
      <p className="mt-1 text-sm text-ink-2">
        {mode === 'pool'
          ? t("Эта вакансия размещена на другой площадке, откликнуться на неё здесь нельзя. Зато рекрутеры, которые ищут похожих специалистов, смогут найти ваше резюме.")
          : lowScore
            ? t("Оценка пока низкая — рекомендуем сначала внести правки. Но отправить можно и сейчас.")
            : t("Рекрутер увидит резюме, письмо и эту оценку с разбором.")}
      </p>
      <p className="mt-1 text-sm text-ink-2">
        <span className="text-bad" aria-hidden="true">*</span> {t("— обязательные поля")}
      </p>
      <form className="mt-4 flex flex-col gap-4" noValidate onSubmit={handle}>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor={`${id}-name`} className="mb-1.5 block text-sm font-medium text-ink">
              {t("Фамилия и имя")} <span className="text-bad" aria-hidden="true">*</span>
            </label>
            <input
              ref={refs.name}
              id={`${id}-name`}
              className="field"
              autoComplete="name"
              value={values.name}
              required
              aria-invalid={errors.name ? true : undefined}
              aria-describedby={errors.name ? `${id}-name-e` : undefined}
              onChange={(e) => setValues((v) => ({ ...v, name: e.target.value }))}
            />
            {errors.name && (
              <p id={`${id}-name-e`} className="mt-1.5 text-sm font-medium text-bad">
                {errors.name}
              </p>
            )}
          </div>
          <div>
            <label htmlFor={`${id}-email`} className="mb-1.5 block text-sm font-medium text-ink">
              Email <span className="text-bad" aria-hidden="true">*</span>
            </label>
            <input
              ref={refs.email}
              id={`${id}-email`}
              type="email"
              inputMode="email"
              autoComplete="email"
              className="field"
              value={values.email}
              required
              aria-invalid={errors.email ? true : undefined}
              aria-describedby={errors.email ? `${id}-email-e` : undefined}
              onChange={(e) => setValues((v) => ({ ...v, email: e.target.value }))}
            />
            {errors.email && (
              <p id={`${id}-email-e`} className="mt-1.5 text-sm font-medium text-bad">
                {errors.email}
              </p>
            )}
          </div>
        </div>
        <div>
          <label className="flex cursor-pointer items-start gap-2.5 text-sm text-ink">
            <input
              ref={refs.consent}
              type="checkbox"
              className="mt-0.5 size-4 shrink-0 accent-primary"
              checked={consent}
              aria-invalid={errors.consent ? true : undefined}
              aria-describedby={errors.consent ? `${id}-c-e` : undefined}
              onChange={(e) => setConsent(e.target.checked)}
            />
            {mode === 'apply'
              ? t("Согласен на обработку персональных данных для рассмотрения отклика")
              : t("Согласен на обработку персональных данных и показ моего резюме рекрутерам")}
          </label>
          {errors.consent && (
            <p id={`${id}-c-e`} className="mt-1.5 text-sm font-medium text-bad">
              {errors.consent}
            </p>
          )}
        </div>
        {mode === 'apply' && (
          <label className="flex cursor-pointer items-start gap-2.5 text-sm text-ink">
            <input type="checkbox" className="mt-0.5 size-4 shrink-0 accent-primary" checked={share} onChange={(e) => setShare(e.target.checked)} />
            <span>
              {t("Показывать моё резюме рекрутерам и по другим подходящим вакансиям")}
              <span className="block text-ink-2">{t("Необязательно. Резюме попадёт в общую базу кандидатов.")}</span>
            </span>
          </label>
        )}
        {failed && (
          <p role="alert" className="text-sm font-medium text-bad">
            {failed}
          </p>
        )}
        <div>
          <Button type="submit" variant="go" loading={busy}>
            {!busy && <Send className="size-4" aria-hidden="true" />}
            {busy ? (mode === 'apply' ? t("Отправляем…") : t("Сохраняем…")) : mode === 'apply' ? t("Отправить отклик") : t("Сохранить резюме в базе")}
          </Button>
        </div>
      </form>
    </Panel>
  )
}
