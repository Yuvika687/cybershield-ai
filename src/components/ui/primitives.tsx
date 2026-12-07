import { forwardRef, type ButtonHTMLAttributes, type HTMLAttributes, type ReactNode } from 'react'
import { motion } from 'motion/react'
import { cn } from '@/lib/utils'

/* ------------------------------ Button ------------------------------ */
type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'outline' | 'success'
type Size = 'xs' | 'sm' | 'md' | 'lg'
const VARIANT: Record<Variant, string> = {
  primary:
    'btn-shine bg-[linear-gradient(180deg,#38dcf3,#1fb8d8)] text-[#03131b] font-semibold shadow-[0_0_0_1px_rgba(34,211,238,.45),0_6px_18px_-8px_rgba(34,211,238,.5),inset_0_1px_0_rgba(255,255,255,.3)] hover:brightness-110',
  secondary: 'bg-surface-3/80 text-tx border border-line-strong hover:border-cyan/30 hover:bg-surface-3',
  outline: 'border border-line-strong text-tx-2 hover:text-tx hover:border-cyan/50 bg-transparent',
  ghost: 'text-tx-2 hover:text-tx hover:bg-surface-3/70',
  danger: 'bg-critical/12 text-critical border border-critical/35 hover:bg-critical/20',
  success: 'bg-evidence/12 text-evidence border border-evidence/35 hover:bg-evidence/20',
}
const SIZE: Record<Size, string> = {
  xs: 'h-7 px-2.5 text-[11.5px] gap-1.5 rounded-md',
  sm: 'h-8 px-3 text-[12.5px] gap-1.5 rounded-lg',
  md: 'h-9 px-3.5 text-[13px] gap-2 rounded-lg',
  lg: 'h-11 px-5 text-[14px] gap-2 rounded-xl',
}

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant
  size?: Size
  icon?: ReactNode
  iconRight?: ReactNode
}
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button({ variant = 'secondary', size = 'md', icon, iconRight, className, children, ...rest }, ref) {
  return (
    <button
      ref={ref}
      className={cn(
        'inline-flex shrink-0 select-none items-center justify-center whitespace-nowrap font-medium transition-[background,border,color,filter,transform] duration-150 active:scale-[.98] disabled:opacity-45 disabled:active:scale-100',
        VARIANT[variant],
        SIZE[size],
        className,
      )}
      {...rest}
    >
      {icon}
      {children}
      {iconRight}
    </button>
  )
})

export function IconButton({ label, className, children, active, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string; active?: boolean }) {
  return (
    <button
      aria-label={label}
      title={label}
      className={cn(
        'inline-grid size-8 shrink-0 place-items-center rounded-lg text-tx-2 transition-colors hover:bg-surface-3 hover:text-tx disabled:opacity-40',
        active && 'bg-cyan/12 text-cyan hover:bg-cyan/18 hover:text-cyan',
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  )
}

/* ------------------------------ Panel ------------------------------- */
export function Panel({ className, children, glow, ...rest }: HTMLAttributes<HTMLDivElement> & { glow?: string }) {
  return (
    <div className={cn('panel spotlight relative overflow-hidden', className)} {...rest}>
      {glow && <div aria-hidden className="pointer-events-none absolute -top-24 left-1/2 h-48 w-2/3 -translate-x-1/2 rounded-full opacity-[.10] blur-3xl" style={{ background: glow }} />}
      {children}
    </div>
  )
}

export function PanelHeader({ title, eyebrow, icon, actions, className }: { title: ReactNode; eyebrow?: ReactNode; icon?: ReactNode; actions?: ReactNode; className?: string }) {
  return (
    <div className={cn('flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-line px-4 py-3', className)}>
      {icon && <span className="grid size-7 place-items-center rounded-md bg-surface-3 text-tx-2">{icon}</span>}
      <div className="min-w-[140px] flex-1">
        {eyebrow && <div className="eyebrow mb-0.5">{eyebrow}</div>}
        <div className="truncate text-[13.5px] font-semibold tracking-[-0.005em] text-tx">{title}</div>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-1.5">{actions}</div>}
    </div>
  )
}

/* ------------------------------ Badge ------------------------------- */
export function Badge({ color, children, className, dot, solid }: { color?: string; children: ReactNode; className?: string; dot?: boolean; solid?: boolean }) {
  const c = color ?? 'var(--tx-3)'
  return (
    <span
      className={cn('inline-flex h-5 items-center gap-1.5 whitespace-nowrap rounded-full px-2 text-[10.5px] font-medium tracking-[.01em]', className)}
      style={{
        color: solid ? '#06101a' : c,
        background: solid ? c : `color-mix(in oklab, ${c} 13%, transparent)`,
        boxShadow: solid ? undefined : `inset 0 0 0 1px color-mix(in oklab, ${c} 30%, transparent)`,
      }}
    >
      {dot && <span className="size-1.5 rounded-full" style={{ background: solid ? '#06101a' : c }} />}
      {children}
    </span>
  )
}

export function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="inline-grid h-5 min-w-5 place-items-center rounded border border-line-strong bg-surface-2 px-1 font-mono text-[10px] text-tx-3">{children}</kbd>
}

/* ----------------------------- Segmented ---------------------------- */
export function Segmented<T extends string>({ value, onChange, options, size = 'sm', className, layoutId }: {
  value: T
  onChange: (v: T) => void
  options: { value: T; label: ReactNode; icon?: ReactNode; title?: string }[]
  size?: 'xs' | 'sm'
  className?: string
  layoutId?: string
}) {
  const id = layoutId ?? `seg-${options.map((o) => o.value).join('')}`
  return (
    <div role="tablist" className={cn('inline-flex items-center rounded-xl border border-line bg-white/[.03] p-0.5 backdrop-blur', className)}>
      {options.map((o) => {
        const active = o.value === value
        return (
          <button
            key={o.value}
            role="tab"
            aria-selected={active}
            title={o.title}
            onClick={() => onChange(o.value)}
            className={cn('relative inline-flex items-center gap-1.5 rounded-md font-medium transition-colors', size === 'xs' ? 'h-6 px-2 text-[11px]' : 'h-7 px-2.5 text-[12px]', active ? 'text-tx' : 'text-tx-3 hover:text-tx-2')}
          >
            {active && <motion.span layoutId={id} className="tab-pill absolute inset-0 rounded-lg" transition={{ type: 'spring', stiffness: 500, damping: 40 }} />}
            <span className="relative inline-flex items-center gap-1.5">
              {o.icon}
              {o.label}
            </span>
          </button>
        )
      })}
    </div>
  )
}

/* ------------------------------- Tabs ------------------------------- */
export function Tabs<T extends string>({ value, onChange, tabs, className }: { value: T; onChange: (v: T) => void; tabs: { value: T; label: ReactNode; count?: number }[]; className?: string }) {
  return (
    <div role="tablist" className={cn('flex items-center gap-1 border-b border-line', className)}>
      {tabs.map((t) => {
        const active = t.value === value
        return (
          <button key={t.value} role="tab" aria-selected={active} onClick={() => onChange(t.value)} className={cn('relative -mb-px inline-flex h-9 items-center gap-2 px-3 text-[12.5px] font-medium transition-colors', active ? 'text-tx' : 'text-tx-3 hover:text-tx-2')}>
            {t.label}
            {t.count != null && <span className="num rounded bg-surface-3 px-1.5 text-[10.5px] text-tx-3">{t.count}</span>}
            {active && <motion.span layoutId={`tabs-${tabs.map((x) => x.value).join('')}`} className="absolute inset-x-2 -bottom-px h-[2px] rounded-full bg-[linear-gradient(90deg,#22d3ee,#8b5cf6)] shadow-[0_0_12px_#22d3ee]" />}
          </button>
        )
      })}
    </div>
  )
}

/* ---------------------------- Empty / misc -------------------------- */
export function EmptyState({ icon, title, detail, action, className }: { icon?: ReactNode; title: string; detail?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cn('flex flex-col items-center justify-center gap-2 px-6 py-10 text-center', className)}>
      {icon && (
        <div className="relative mb-2 grid size-14 place-items-center">
          <span className="ping-soft absolute inset-0 rounded-2xl border border-cyan/25" />
          <span className="absolute inset-0 rounded-2xl bg-[radial-gradient(circle,rgba(34,211,238,.16),transparent_70%)]" />
          <div className="relative grid size-12 place-items-center rounded-2xl border border-white/10 bg-white/[.04] text-cyan shadow-[inset_0_1px_0_rgba(255,255,255,.1)]">{icon}</div>
        </div>
      )}
      <div className="text-[14px] font-semibold text-tx">{title}</div>
      {detail && <div className="max-w-sm text-[12px] leading-relaxed text-tx-3">{detail}</div>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  )
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('skeleton', className)} />
}

export function Divider({ className }: { className?: string }) {
  return <div className={cn('h-px w-full bg-line', className)} />
}

export function PageHeader({ eyebrow, title, description, actions, children }: { eyebrow?: ReactNode; title: ReactNode; description?: ReactNode; actions?: ReactNode; children?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end gap-4">
      <div className="min-w-0 flex-1">
        {eyebrow && <div className="eyebrow mb-1.5 flex items-center gap-2">{eyebrow}</div>}
        <h1 className="font-display text-[22px] font-bold leading-tight tracking-[-0.02em] text-tx">{title}</h1>
        {description && <p className="mt-1 max-w-2xl text-[13px] text-tx-3">{description}</p>}
        {children}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}

export function KeyValue({ k, v, mono, className }: { k: ReactNode; v: ReactNode; mono?: boolean; className?: string }) {
  return (
    <div className={cn('flex items-baseline justify-between gap-4 py-1.5 text-[12.5px]', className)}>
      <span className="shrink-0 text-tx-3">{k}</span>
      <span className={cn('min-w-0 truncate text-right text-tx-2', mono && 'font-mono text-[11.5px]')}>{v}</span>
    </div>
  )
}
