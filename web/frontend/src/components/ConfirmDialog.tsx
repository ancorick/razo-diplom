import { useEffect, useId, useRef, useState } from 'react'
import { Button } from './ui'
import { t } from '../i18n'

export interface ConfirmOptions {
  title: string
  text?: string
  confirmLabel: string
  /** destructive actions get the red button and focus starts on «Отмена» */
  danger?: boolean
}

let openDialog: ((options: ConfirmOptions) => Promise<boolean>) | null = null

/** Asks for confirmation in the app's own dialog; resolves to the answer. */
export function confirmDialog(options: ConfirmOptions): Promise<boolean> {
  if (openDialog) return openDialog(options)
  return Promise.resolve(window.confirm(options.text ? `${options.title}\n\n${options.text}` : options.title))
}

/**
 * The one dialog of the app, mounted by the layout. A native <dialog>: focus is
 * trapped and restored by the browser, Esc and a click on the backdrop cancel.
 */
export function ConfirmHost() {
  const ref = useRef<HTMLDialogElement>(null)
  const resolver = useRef<((value: boolean) => void) | null>(null)
  const [options, setOptions] = useState<ConfirmOptions | null>(null)
  const id = useId()

  useEffect(() => {
    openDialog = (next) =>
      new Promise<boolean>((resolve) => {
        resolver.current?.(false)
        resolver.current = resolve
        setOptions(next)
      })
    return () => {
      openDialog = null
    }
  }, [])

  // open once the new content is rendered
  useEffect(() => {
    if (options && !ref.current?.open) ref.current?.showModal()
  }, [options])

  function settle(value: boolean) {
    resolver.current?.(value)
    resolver.current = null
    ref.current?.close()
  }

  return (
    <dialog
      ref={ref}
      className="confirm-dialog"
      aria-labelledby={`${id}-t`}
      aria-describedby={options?.text ? `${id}-d` : undefined}
      onClose={() => {
        resolver.current?.(false)
        resolver.current = null
      }}
      onClick={(e) => {
        if (e.target === ref.current) settle(false)
      }}
    >
      {options && (
        <div className="p-6">
          <h2 id={`${id}-t`} className="text-lg font-semibold text-ink">
            {options.title}
          </h2>
          {options.text && (
            <p id={`${id}-d`} className="mt-2 text-ink-2">
              {options.text}
            </p>
          )}
          <div className="mt-6 flex flex-wrap-reverse justify-end gap-2">
            <Button variant="secondary" onClick={() => settle(false)} autoFocus={options.danger}>
              {t("Отмена")}
            </Button>
            <Button variant={options.danger ? 'dangerSolid' : 'primary'} onClick={() => settle(true)} autoFocus={!options.danger}>
              {options.confirmLabel}
            </Button>
          </div>
        </div>
      )}
    </dialog>
  )
}
