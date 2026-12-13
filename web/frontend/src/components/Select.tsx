import { Check, ChevronDown } from 'lucide-react'
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'

export interface SelectOption<T extends string> {
  value: T
  label: string
}

interface Props<T extends string> {
  id?: string
  label: string
  /** hide the visible label (it still names the control) */
  hideLabel?: boolean
  value: T
  options: Array<SelectOption<T>>
  onChange: (value: T) => void
  describedBy?: string
  className?: string
  labelClassName?: string
}

/**
 * Select in the site's style: a field-like trigger and a frosted listbox that
 * grows out of it. Follows the WAI-ARIA "select-only combobox" pattern: focus
 * stays on the trigger, arrows move the active option, Enter / Space pick it,
 * Esc closes, typing jumps to an option by its first letters.
 */
export function Select<T extends string>({ id, label, hideLabel = false, value, options, onChange, describedBy, className = '', labelClassName = 'text-sm font-medium text-ink-2' }: Props<T>) {
  const autoId = useId()
  const baseId = id ?? autoId
  const labelId = `${baseId}-label`
  const listId = `${baseId}-list`
  const triggerRef = useRef<HTMLButtonElement>(null)
  const listRef = useRef<HTMLUListElement>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  const [up, setUp] = useState(false)
  const selectedIndex = Math.max(0, options.findIndex((o) => o.value === value))
  const [active, setActive] = useState(selectedIndex)
  const typed = useRef({ text: '', at: 0 })

  const current = options[selectedIndex]

  function show() {
    const rect = triggerRef.current?.getBoundingClientRect()
    if (rect) {
      const below = window.innerHeight - rect.bottom
      setUp(below < 300 && rect.top > below)
    }
    setActive(selectedIndex)
    setOpen(true)
  }

  function pick(index: number) {
    const option = options[index]
    if (option && option.value !== value) onChange(option.value)
    setOpen(false)
  }

  // close on a press outside
  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', onDown)
    return () => document.removeEventListener('pointerdown', onDown)
  }, [open])

  // keep the active option in view
  useEffect(() => {
    if (!open) return
    listRef.current?.querySelector<HTMLElement>(`[data-index="${active}"]`)?.scrollIntoView({ block: 'nearest' })
  }, [active, open])

  function typeahead(key: string) {
    const now = Date.now()
    typed.current = { text: now - typed.current.at > 700 ? key : typed.current.text + key, at: now }
    const needle = typed.current.text.toLowerCase()
    const start = open ? active : selectedIndex
    const order = options.map((_, i) => (start + 1 + i) % options.length)
    const hit = order.find((i) => options[i].label.toLowerCase().startsWith(needle))
    if (hit === undefined) return
    if (open) setActive(hit)
    else onChange(options[hit].value)
  }

  function onKeyDown(e: KeyboardEvent<HTMLButtonElement>) {
    const last = options.length - 1
    if (!open) {
      if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) {
        e.preventDefault()
        show()
      } else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
        typeahead(e.key)
      }
      return
    }
    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault()
        setActive((i) => Math.min(last, i + 1))
        break
      case 'ArrowUp':
        e.preventDefault()
        setActive((i) => Math.max(0, i - 1))
        break
      case 'Home':
        e.preventDefault()
        setActive(0)
        break
      case 'End':
        e.preventDefault()
        setActive(last)
        break
      case 'Enter':
      case ' ':
        e.preventDefault()
        pick(active)
        break
      case 'Escape':
        e.preventDefault()
        setOpen(false)
        break
      case 'Tab':
        setOpen(false)
        break
      default:
        if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) typeahead(e.key)
    }
  }

  return (
    <div ref={rootRef} className={`relative flex min-w-0 flex-col gap-1.5 ${className}`}>
      <span id={labelId} className={hideLabel ? 'sr-only' : labelClassName}>
        {label}
      </span>
      <button
        ref={triggerRef}
        id={baseId}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-labelledby={`${labelId} ${baseId}`}
        aria-activedescendant={open ? `${listId}-${active}` : undefined}
        aria-describedby={describedBy}
        onClick={() => (open ? setOpen(false) : show())}
        onKeyDown={onKeyDown}
        className={`field group flex h-11 cursor-pointer items-center justify-between gap-2 py-0 text-left ${open ? 'border-primary' : ''}`}
      >
        <span className="truncate">{current?.label}</span>
        <ChevronDown
          className={`size-4 shrink-0 text-ink-3 transition-transform duration-(--dur-base) ease-(--ease-emphasized) group-hover:text-primary ${open ? 'rotate-180 text-primary' : ''}`}
          aria-hidden="true"
        />
      </button>
      <ul
        ref={listRef}
        id={listId}
        role="listbox"
        aria-labelledby={labelId}
        tabIndex={-1}
        data-open={open || undefined}
        className={`select-pop absolute inset-x-0 z-50 max-h-72 min-w-full overflow-y-auto p-1.5 ${up ? 'bottom-[calc(2.75rem+0.375rem)] origin-bottom' : 'top-full mt-1.5 origin-top'}`}
      >
        {options.map((o, i) => {
          const selected = i === selectedIndex
          return (
            <li
              key={o.value || '__empty'}
              id={`${listId}-${i}`}
              data-index={i}
              role="option"
              aria-selected={selected}
              onPointerMove={() => setActive(i)}
              onPointerDown={(e) => e.preventDefault()}
              onClick={() => {
                pick(i)
                triggerRef.current?.focus()
              }}
              style={{ transitionDelay: open ? `${Math.min(i, 8) * 18}ms` : '0ms' }}
              className={`select-option flex cursor-pointer items-center justify-between gap-3 rounded-[10px] px-3 py-2.5 text-[0.9375rem] ${
                i === active ? 'bg-primary-soft text-primary-ink' : 'text-ink'
              } ${selected ? 'font-semibold' : ''}`}
            >
              <span className="min-w-0">{o.label}</span>
              {selected && <Check className="size-4 shrink-0 text-primary" aria-hidden="true" />}
            </li>
          )
        })}
      </ul>
    </div>
  )
}
