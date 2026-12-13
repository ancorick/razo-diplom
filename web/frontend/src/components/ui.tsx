import { ArrowLeft, Loader2, Sparkles } from 'lucide-react'
import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { Link, type LinkProps } from 'react-router-dom'
import { localeOf } from '../i18n'

type Variant = 'primary' | 'go' | 'secondary' | 'ghost' | 'danger' | 'dangerSolid' | 'band' | 'white'
type Size = 'md' | 'sm'

const base =
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full font-medium transition-[background-color,border-color,color,scale,box-shadow,filter] duration-(--dur-fast) ease-(--ease-standard) active:scale-(--press-scale) active:duration-(--dur-instant) disabled:cursor-not-allowed disabled:opacity-50 disabled:active:scale-100 select-none touch-manipulation'

const variants: Record<Variant, string> = {
  /** the one main action of a screen */
  go: 'bg-cta text-on-primary shadow-float hover:bg-cta-hover',
  primary: 'bg-primary text-on-primary hover:bg-primary-hover',
  secondary: 'border border-line-strong bg-surface text-ink hover:border-primary hover:bg-primary-soft hover:text-primary-ink',
  ghost: 'text-primary hover:bg-primary-soft hover:text-primary-ink',
  danger: 'border border-bad/30 bg-surface text-bad hover:bg-bad-soft',
  dangerSolid: 'bg-bad text-on-primary hover:brightness-110',
  /** secondary action placed on the indigo band */
  band: 'glass-on-band text-white hover:bg-white/25 focus-visible:outline-white',
  /** main action placed on the indigo band */
  white: 'bg-white text-[#312c85] shadow-float hover:bg-[#ebe9ff] focus-visible:outline-white',
}

const sizes: Record<Size, string> = {
  md: 'h-11 px-5 text-[0.9375rem]',
  sm: 'h-9 px-3.5 text-sm',
}

export function buttonClass(variant: Variant = 'primary', size: Size = 'md', extra = '') {
  return `${base} ${variants[variant]} ${sizes[size]} ${extra}`
}

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant
  size?: Size
  loading?: boolean
  children: ReactNode
}

export function Button({ variant = 'primary', size = 'md', loading, className = '', children, disabled, ...rest }: ButtonProps) {
  return (
    <button
      type="button"
      className={buttonClass(variant, size, className)}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      {loading && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
      {children}
    </button>
  )
}

export function ButtonLink({
  variant = 'primary',
  size = 'md',
  className = '',
  ...rest
}: LinkProps & { variant?: Variant; size?: Size }) {
  return <Link className={buttonClass(variant, size, className)} {...rest} />
}

/** White card: the basic container of every screen. */
export function Panel({
  className = '',
  children,
  as: As = 'section',
  reveal = As !== 'li',
  ...rest
}: {
  className?: string
  children: ReactNode
  as?: 'section' | 'div' | 'aside' | 'article' | 'li'
  /** fade in on first view; off for list rows */
  reveal?: boolean
  id?: string
  'aria-labelledby'?: string
  'aria-label'?: string
  'data-fx'?: string
}) {
  return (
    <As data-fx="spot" className={`panel relative rounded-lg border border-line/70 bg-surface focus-within:z-20 ${reveal ? 'reveal' : ''} ${className}`} {...rest}>
      {children}
    </As>
  )
}

export type Tone = 'neutral' | 'go' | 'bad' | 'warn' | 'primary'

const CHIP_TONES: Record<Tone, string> = {
  neutral: 'bg-panel text-ink-2',
  go: 'bg-go-soft text-go-ink',
  bad: 'bg-bad-soft text-bad-ink',
  warn: 'bg-warn-soft text-warn-ink',
  primary: 'bg-primary-soft text-primary-ink',
}

const DOT_TONES: Record<Tone, string> = {
  neutral: 'bg-ink-3',
  go: 'bg-go',
  bad: 'bg-bad',
  warn: 'bg-warn',
  primary: 'bg-primary',
}

/** Pill label. `dot` turns it into a status pill. */
export function Chip({ tone = 'neutral', children, icon, dot }: { tone?: Tone; children: ReactNode; icon?: ReactNode; dot?: boolean }) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-sm font-medium ${CHIP_TONES[tone]}`}>
      {dot && <span className={`size-1.5 shrink-0 rounded-full ${DOT_TONES[tone]}`} aria-hidden="true" />}
      {icon}
      {children}
    </span>
  )
}

export interface PillItem<T extends string> {
  value: T
  label: string
  count?: number
}

/**
 * Pill filters («Все (6) / Frontend (3)»). Buttons with aria-pressed, so they
 * work as a filter group; `onBand` switches to the white-on-indigo look.
 */
export function Pills<T extends string>({
  items,
  value,
  onChange,
  label,
  onBand = false,
  className = '',
}: {
  items: Array<PillItem<T>>
  value: T
  onChange: (value: T) => void
  label: string
  onBand?: boolean
  className?: string
}) {
  return (
    <div className={`flex flex-wrap gap-2 ${className}`} role="group" aria-label={label}>
      {items.map((item) => {
        const active = item.value === value
        const look = onBand
          ? active
            ? 'bg-white text-[#1a1840] shadow-float focus-visible:outline-white'
            : 'glass-on-band text-white hover:bg-white/25 focus-visible:outline-white'
          : active
            ? 'border border-primary bg-primary text-on-primary'
            : 'border border-line-strong bg-surface text-ink-2 hover:border-primary hover:text-primary-ink'
        return (
          <button
            key={item.value}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(item.value)}
            className={`inline-flex h-10 items-center gap-1.5 rounded-full px-4 text-sm font-medium transition-colors duration-150 ${look}`}
          >
            {item.label}
            {item.count !== undefined && <span className="tabular opacity-80">({item.count})</span>}
          </button>
        )
      })}
    </div>
  )
}

/**
 * The indigo band that opens every page: title and lead in white, optional
 * actions on the right and a row of stat cards or filters underneath.
 */
export function PageHero({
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
    <div className="band relative mb-6 overflow-hidden rounded-xl px-5 py-6 shadow-lift sm:px-8 sm:py-8">
      {back && (
        <Link
          to={back.to}
          className="mb-4 inline-flex items-center gap-1.5 rounded-full text-sm font-medium text-white hover:underline focus-visible:outline-white"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          {back.label}
        </Link>
      )}
      <div className="flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
        <div className="min-w-0 max-w-2xl">
          <h1 className="text-[1.75rem] font-semibold leading-tight tracking-[-0.02em] sm:text-[2rem]">{title}</h1>
          {lead && <p className="mt-2 text-white/90">{lead}</p>}
        </div>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </div>
      {children && <div className="mt-6">{children}</div>}
    </div>
  )
}

type TileTone = 'lilac' | 'rose' | 'mint'
const TILE: Record<TileTone, string> = { lilac: 'tile-lilac', rose: 'tile-rose', mint: 'tile-mint' }

/** White stat card that sits on the band. */
export function StatTile({ icon, value, label, tone = 'lilac' }: { icon: ReactNode; value: ReactNode; label: string; tone?: TileTone }) {
  return (
    <div data-fx="tilt spot" className="fx-card flex min-w-0 flex-col gap-3 rounded-lg bg-surface p-4 text-ink shadow-card">
      <span className={`flex size-9 items-center justify-center rounded-full text-ink ${TILE[tone]}`} aria-hidden="true">
        {icon}
      </span>
      <div>
        <p className="tabular text-2xl font-semibold leading-none tracking-[-0.02em]">{value}</p>
        <p className="mt-1.5 text-sm text-ink-2">{label}</p>
      </div>
    </div>
  )
}

/** Pastel metric tile used inside white cards. */
export function MetricTile({ icon, value, label, tone = 'lilac' }: { icon: ReactNode; value: ReactNode; label: string; tone?: TileTone }) {
  return (
    <div data-fx="spot" className={`fx-card flex min-w-0 flex-col gap-2 rounded-md p-3.5 ${TILE[tone]}`}>
      <span className="text-ink-2" aria-hidden="true">
        {icon}
      </span>
      <p className="tabular text-xl font-semibold leading-none text-ink">{value}</p>
      <p className="text-sm text-ink-2">{label}</p>
    </div>
  )
}

/** Gradient disc with a spark: marks everything the analysis suggests. */
export function SparkDisc({ className = '' }: { className?: string }) {
  return (
    <span className={`flex size-11 shrink-0 items-center justify-center rounded-full bg-cta text-on-primary shadow-float ${className}`} aria-hidden="true">
      <Sparkles className="size-5" />
    </span>
  )
}

/** Sand-coloured advice card. */
export function AiNote({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-start gap-3.5 rounded-lg bg-sand p-4">
      <SparkDisc />
      <div className="min-w-0 flex-1 basis-48">
        <p className="font-semibold text-ink">{title}</p>
        <div className="mt-0.5 text-sm text-ink-2">{children}</div>
      </div>
      {action && <div className="shrink-0 self-center">{action}</div>}
    </div>
  )
}

export function EmptyState({ title, text, action }: { title: string; text: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-2 px-6 py-10">
      <p className="text-lg font-semibold text-ink">{title}</p>
      <p className="max-w-prose text-ink-2">{text}</p>
      {action && <div className="mt-2">{action}</div>}
    </div>
  )
}

/** Page container shared by every route. */
export function Page({ children, narrow = false }: { children: ReactNode; narrow?: boolean }) {
  return <div className={`mx-auto px-4 py-5 sm:px-6 sm:py-8 ${narrow ? 'max-w-5xl' : 'max-w-7xl'}`}>{children}</div>
}

export function formatDate(iso: string, withTime = false) {
  const d = new Date(iso)
  return d.toLocaleString(localeOf(), {
    day: 'numeric',
    month: 'short',
    ...(withTime ? { hour: '2-digit', minute: '2-digit' } : {}),
  })
}
