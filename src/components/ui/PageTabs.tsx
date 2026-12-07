import type { ReactNode } from 'react'
import { NavLink } from 'react-router-dom'
import { motion } from 'motion/react'
import type { LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useApp } from '@/store/app'

/**
 * Page hero shared by every top-level page: a glass band with an animated
 * border beam, a faint animated grid, falling "meteor" streaks and a glowing
 * icon orb in the page's own accent colour. Ideas adapted from Magic UI
 * (Border Beam, Animated Grid Pattern) and Aceternity (Meteors, Spotlight).
 */
export function PageHero({
  icon: Icon,
  eyebrow,
  title,
  sub,
  accent = '#22d3ee',
  right,
  meta,
  children,
  className,
}: {
  icon?: LucideIcon
  eyebrow?: ReactNode
  title: ReactNode
  sub?: ReactNode
  accent?: string
  right?: ReactNode
  meta?: ReactNode
  children?: ReactNode
  className?: string
}) {
  const reduced = useApp((s) => s.settings.reducedMotion)
  return (
    <motion.section
      initial={reduced ? false : { opacity: 0, y: 14, filter: 'blur(6px)' }}
      animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
      transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
      className={cn('page-hero glass-xl spotlight relative overflow-hidden', className)}
      style={{ ['--accent' as string]: accent }}
    >
      {/* decoration */}
      <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit]">
        <div className="hero-grid absolute inset-0" />
        <div className="absolute -right-24 -top-32 h-72 w-[46%] rounded-full opacity-60 blur-3xl" style={{ background: `radial-gradient(closest-side, ${accent}55, transparent)` }} />
        <div className="absolute -bottom-40 left-[20%] h-64 w-[40%] rounded-full opacity-30 blur-3xl" style={{ background: `radial-gradient(closest-side, ${accent}40, transparent)` }} />
        {!reduced && [12, 34, 58, 76, 90].map((l, i) => <span key={l} className="meteor" style={{ left: `${l}%`, animationDelay: `${i * 1.7}s`, animationDuration: `${5 + (i % 3)}s` }} />)}
      </div>
      <div aria-hidden className="border-beam" />

      <div className="relative flex flex-wrap items-center gap-x-6 gap-y-4 px-5 py-5 sm:px-7 sm:py-6">
        {Icon && (
          <div className="icon-orb relative grid size-12 shrink-0 sm:size-14 place-items-center rounded-2xl" style={{ color: accent }}>
            <span className="icon-orb-ring" />
            <Icon size={24} strokeWidth={1.8} className="relative drop-shadow-[0_0_10px_currentColor]" />
          </div>
        )}
        <div className="min-w-0 flex-1 basis-full sm:basis-0">
          {eyebrow && (
            <div className="mb-1 flex items-center gap-2 font-mono text-[10.5px] font-semibold uppercase tracking-[.16em]" style={{ color: accent }}>
              <span className="size-1.5 rounded-full" style={{ background: accent, boxShadow: `0 0 8px ${accent}` }} />
              {eyebrow}
            </div>
          )}
          <h1 className="font-display text-[26px] font-extrabold leading-tight tracking-[-0.03em] text-tx sm:text-[30px]">{title}</h1>
          {sub && <p className="mt-1 max-w-2xl text-[13.5px] leading-relaxed text-tx-3">{sub}</p>}
          {meta && <div className="mt-2.5">{meta}</div>}
        </div>
        {right && <div className="flex max-w-full flex-wrap items-center gap-2">{right}</div>}
      </div>
      {children && <div className="relative border-t border-line px-5 py-3 sm:px-7">{children}</div>}
    </motion.section>
  )
}

/** Older call sites: same look as PageHero. */
export function SectionHeader({ icon, title, sub, right, accent, eyebrow }: { icon?: LucideIcon; title: string; sub: string; right?: ReactNode; accent?: string; eyebrow?: ReactNode }) {
  return <PageHero icon={icon} title={title} sub={sub} right={right} accent={accent} eyebrow={eyebrow} />
}

export function RouteTabs({ base, tabs, active, id }: { base: string; tabs: { k: string; label: string; icon: LucideIcon; badge?: number }[]; active: string; id: string }) {
  return (
    <div className="inline-flex max-w-full gap-1 overflow-x-auto rounded-2xl border border-line bg-white/[.03] p-1 backdrop-blur" role="tablist">
      {tabs.map((t) => (
        <NavLink key={t.k} to={`${base}/${t.k}`} role="tab" aria-selected={active === t.k} className={cn('relative inline-flex h-9 shrink-0 items-center gap-2 rounded-xl px-3.5 text-[13px] font-medium transition-colors', active === t.k ? 'text-tx' : 'text-tx-3 hover:text-tx-2')}>
          {active === t.k && <motion.span layoutId={id} className="tab-pill absolute inset-0 rounded-xl" transition={{ type: 'spring', stiffness: 460, damping: 36 }} />}
          <t.icon size={15} className={cn('relative', active === t.k && 'text-cyan')} /> <span className="relative">{t.label}</span>
          {!!t.badge && <span className="num relative grid h-4 min-w-4 place-items-center rounded-full bg-amber px-1 text-[10px] font-bold text-bg">{t.badge}</span>}
        </NavLink>
      ))}
    </div>
  )
}
