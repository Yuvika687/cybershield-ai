import type { ReactNode } from 'react'
import { NavLink } from 'react-router-dom'
import { motion } from 'motion/react'
import type { LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'

/** Page title row shared by every top-level page. */
export function SectionHeader({ title, sub, right }: { icon?: LucideIcon; title: string; sub: string; right?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="font-display text-[26px] font-bold tracking-[-0.02em] text-tx">{title}</h1>
        <p className="mt-0.5 text-[13px] text-tx-3">{sub}</p>
      </div>
      {right}
    </div>
  )
}

export function RouteTabs({ base, tabs, active, id }: { base: string; tabs: { k: string; label: string; icon: LucideIcon; badge?: number }[]; active: string; id: string }) {
  return (
    <div className="inline-flex max-w-full gap-1 overflow-x-auto rounded-xl border border-line bg-surface/40 p-1" role="tablist">
      {tabs.map((t) => (
        <NavLink key={t.k} to={`${base}/${t.k}`} role="tab" aria-selected={active === t.k} className={cn('relative inline-flex h-9 shrink-0 items-center gap-2 rounded-lg px-3.5 text-[13px] font-medium', active === t.k ? 'text-tx' : 'text-tx-3 hover:text-tx-2')}>
          {active === t.k && <motion.span layoutId={id} className="absolute inset-0 rounded-lg bg-surface-3" />}
          <t.icon size={15} className={cn('relative', active === t.k && 'text-cyan')} /> <span className="relative">{t.label}</span>
          {!!t.badge && <span className="num relative grid h-4 min-w-4 place-items-center rounded-full bg-amber px-1 text-[10px] font-bold text-bg">{t.badge}</span>}
        </NavLink>
      ))}
    </div>
  )
}
