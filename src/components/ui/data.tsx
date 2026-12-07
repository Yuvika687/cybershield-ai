import { useEffect, useRef, useState, type ReactNode } from 'react'
import { animate, motion, useInView } from 'motion/react'
import { AudioLines, Check, Copy, FileText, Mail, type LucideIcon } from 'lucide-react'
import type { ActionStatus, ApprovalStatus, CampaignStatus, DataOrigin, Modality, Severity, Tier } from '@/domain/types'
import { C, MOD_COLOR, MOD_LABEL, SEVERITY_COLOR } from '@/lib/theme'
import { cn, truncHash } from '@/lib/utils'
import { Badge } from './primitives'
import { Tip } from './controls'

/* -------------------------- AnimatedNumber -------------------------- */
export function AnimatedNumber({ value, format = (v) => v.toFixed(0), duration = 0.9, className }: { value: number; format?: (v: number) => string; duration?: number; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null)
  const prev = useRef(0)
  const inView = useInView(ref, { once: true })
  useEffect(() => {
    if (!inView || !ref.current) return
    const reduce = document.documentElement.classList.contains('reduce-motion') || window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduce) {
      ref.current.textContent = format(value)
      prev.current = value
      return
    }
    const ctl = animate(prev.current, value, {
      duration,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (v) => {
        if (ref.current) ref.current.textContent = format(v)
      },
    })
    prev.current = value
    return () => ctl.stop()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, inView])
  return (
    <span ref={ref} className={cn('num', className)}>
      {format(prev.current)}
    </span>
  )
}

/* ----------------------------- Sparkline ---------------------------- */
export function Sparkline({ data, color = C.cyan, width = 96, height = 28, fill = true, className }: { data: number[]; color?: string; width?: number; height?: number; fill?: boolean; className?: string }) {
  if (data.length < 2) return <svg width={width} height={height} className={className} />
  const min = Math.min(...data)
  const max = Math.max(...data)
  const span = max - min || 1
  const pts = data.map((v, i) => [(i / (data.length - 1)) * width, height - 3 - ((v - min) / span) * (height - 6)] as const)
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join('')
  const id = `sp-${color.replace('#', '')}-${data.length}`
  const last = pts[pts.length - 1]
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} className={className} aria-hidden>
      <defs>
        <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor={color} stopOpacity=".28" />
          <stop offset="1" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      {fill && <path d={`${d}L${width},${height}L0,${height}Z`} fill={`url(#${id})`} />}
      <motion.path d={d} fill="none" stroke={color} strokeWidth={1.5} strokeLinejoin="round" strokeLinecap="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1, ease: 'easeOut' }} />
      <circle cx={last[0]} cy={last[1]} r={2.2} fill={color} />
    </svg>
  )
}

/* ----------------------------- Modality ----------------------------- */
export const MOD_ICON: Record<Modality, LucideIcon> = { email: Mail, voice: AudioLines, document: FileText }

export function ModalityIcon({ m, size = 14, className, boxed }: { m: Modality; size?: number; className?: string; boxed?: boolean }) {
  const Icon = MOD_ICON[m]
  if (!boxed) return <Icon size={size} className={className} style={{ color: MOD_COLOR[m] }} />
  return (
    <span className={cn('grid shrink-0 place-items-center rounded-lg', className)} style={{ width: size + 14, height: size + 14, background: `color-mix(in oklab, ${MOD_COLOR[m]} 14%, transparent)`, boxShadow: `inset 0 0 0 1px color-mix(in oklab, ${MOD_COLOR[m]} 30%, transparent)` }}>
      <Icon size={size} style={{ color: MOD_COLOR[m] }} />
    </span>
  )
}

export function ModalityChip({ m, missing, score }: { m: Modality; missing?: boolean; score?: number | null }) {
  const Icon = MOD_ICON[m]
  return (
    <span
      className={cn('inline-flex h-6 items-center gap-1.5 rounded-md px-2 text-[11px] font-medium', missing && 'opacity-60')}
      style={{
        color: missing ? 'var(--tx-3)' : MOD_COLOR[m],
        background: missing ? 'transparent' : `color-mix(in oklab, ${MOD_COLOR[m]} 12%, transparent)`,
        boxShadow: `inset 0 0 0 1px ${missing ? 'var(--line-strong)' : `color-mix(in oklab, ${MOD_COLOR[m]} 28%, transparent)`}`,
        borderStyle: missing ? 'dashed' : undefined,
      }}
    >
      <Icon size={12} />
      {MOD_LABEL[m]}
      {missing ? <span className="text-[10px] text-tx-3">missing</span> : score != null && <span className="num font-mono text-[10.5px] opacity-90">{Math.round(score * 100)}%</span>}
    </span>
  )
}

export function ModalityDots({ present }: { present: Modality[] }) {
  return (
    <span className="inline-flex items-center gap-1">
      {(['email', 'voice', 'document'] as Modality[]).map((m) => (
        <Tip key={m} content={`${MOD_LABEL[m]} ${present.includes(m) ? 'evidence present' : 'missing'}`}>
          <span className="size-2 rounded-full" style={{ background: present.includes(m) ? MOD_COLOR[m] : 'transparent', boxShadow: present.includes(m) ? `0 0 8px ${MOD_COLOR[m]}80` : 'inset 0 0 0 1px var(--line-strong)' }} />
        </Tip>
      ))}
    </span>
  )
}

/* ------------------------------ Status ------------------------------ */
export function OriginBadge({ origin, className }: { origin: DataOrigin; className?: string }) {
  const map: Record<DataOrigin, [string, string]> = {
    'synthetic-demo': ['Sample', C.violet],
    backend: ['Backend output', C.ok],
    'user-upload': ['Your upload', C.cyan],
  }
  return (
    <Badge color={map[origin][1]} className={className} dot>
      {map[origin][0]}
    </Badge>
  )
}

export function SeverityPill({ s, className }: { s: Severity; className?: string }) {
  return (
    <Badge color={SEVERITY_COLOR[s]} className={cn('capitalize', className)} dot>
      {s}
    </Badge>
  )
}

const CAMPAIGN_STATUS: Record<CampaignStatus, [string, string]> = {
  new: ['New', C.info],
  monitoring: ['Monitoring', C.text3],
  investigating: ['Investigating', C.cyan],
  'awaiting-approval': ['Awaiting approval', C.high],
  contained: ['Contained', C.ok],
  closed: ['Closed', C.text3],
}
export function CampaignStatusPill({ s }: { s: CampaignStatus }) {
  return (
    <Badge color={CAMPAIGN_STATUS[s][1]} dot>
      {CAMPAIGN_STATUS[s][0]}
    </Badge>
  )
}

const ACTION_STATUS: Record<ActionStatus | ApprovalStatus, [string, string]> = {
  queued: ['Queued', C.text3],
  running: ['Running', C.cyan],
  'awaiting-approval': ['Awaiting approval', C.high],
  requested: ['Requested', C.high],
  approved: ['Approved', C.info],
  executing: ['Executing', C.cyan],
  executed: ['Executed', C.teal],
  verified: ['Verified', C.ok],
  failed: ['Failed', C.critical],
  rejected: ['Rejected', C.critical],
  skipped: ['Skipped', C.text3],
  'more-evidence': ['More evidence', C.warn],
}
export function ActionStatusPill({ s }: { s: ActionStatus | ApprovalStatus }) {
  return (
    <Badge color={ACTION_STATUS[s][1]} dot>
      {ACTION_STATUS[s][0]}
    </Badge>
  )
}

export function TierBadge({ tier }: { tier: Tier }) {
  const map: Record<Tier, [string, string, string]> = {
    0: ['T0', C.ok, 'Tier 0 — read-only, runs automatically'],
    1: ['T1', C.warn, 'Tier 1 — reversible, automatic only above confidence policy'],
    2: ['T2', C.critical, 'Tier 2 — high impact, mandatory human approval'],
  }
  return (
    <Tip content={map[tier][2]}>
      <span className="inline-grid h-5 place-items-center rounded px-1.5 font-mono text-[10px] font-semibold" style={{ color: map[tier][1], background: `color-mix(in oklab, ${map[tier][1]} 14%, transparent)`, boxShadow: `inset 0 0 0 1px color-mix(in oklab, ${map[tier][1]} 35%, transparent)` }}>
        {map[tier][0]}
      </span>
    </Tip>
  )
}

/* ------------------------------- Bars ------------------------------- */
export function ScoreBar({ value, color = C.cyan, className, height = 4, marker }: { value: number | null; color?: string; className?: string; height?: number; marker?: number }) {
  return (
    <div className={cn('relative w-full overflow-hidden rounded-full bg-surface-3', className)} style={{ height }}>
      {value != null && (
        <motion.div className="h-full rounded-full" style={{ background: `linear-gradient(90deg, color-mix(in oklab, ${color} 50%, transparent), ${color})` }} initial={{ width: 0 }} animate={{ width: `${Math.max(0, Math.min(1, value)) * 100}%` }} transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }} />
      )}
      {marker != null && <div className="absolute inset-y-0 w-px bg-tx" style={{ left: `${marker * 100}%` }} />}
    </div>
  )
}

export function ProbabilityRing({ value, size = 56, color = C.cyan, stroke = 4, label, children }: { value: number | null; size?: number; color?: string; stroke?: number; label?: string; children?: ReactNode }) {
  const r = (size - stroke) / 2
  const circ = 2 * Math.PI * r
  return (
    <div className="relative grid shrink-0 place-items-center" style={{ width: size, height: size }} aria-label={label}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--surface-3)" strokeWidth={stroke} />
        {value != null && (
          <motion.circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={color}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={circ}
            initial={{ strokeDashoffset: circ }}
            animate={{ strokeDashoffset: circ * (1 - value) }}
            transition={{ duration: 1, ease: [0.22, 1, 0.36, 1] }}
            style={{ filter: `drop-shadow(0 0 4px ${color}66)` }}
          />
        )}
      </svg>
      <div className="absolute inset-0 grid place-items-center">{children ?? <span className="num font-mono text-[12px] font-semibold text-tx">{value == null ? '—' : `${Math.round(value * 100)}`}</span>}</div>
    </div>
  )
}

/* ------------------------------- Hash ------------------------------- */
export function HashText({ hash, n = 10, className, full }: { hash: string; n?: number; className?: string; full?: boolean }) {
  const [copied, setCopied] = useState(false)
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation()
        navigator.clipboard?.writeText(hash).then(() => {
          setCopied(true)
          setTimeout(() => setCopied(false), 1200)
        })
      }}
      title={`${hash} — click to copy`}
      className={cn('group inline-flex max-w-full items-center gap-1 rounded font-mono text-[11px] text-tx-2 hover:text-cyan', className)}
    >
      <span className={cn(full ? 'break-all text-left' : 'truncate')}>{full ? hash : truncHash(hash, n)}</span>
      {copied ? <Check size={11} className="shrink-0 text-ok" /> : <Copy size={11} className="shrink-0 opacity-0 transition-opacity group-hover:opacity-70" />}
    </button>
  )
}

export function LiveDot({ color = C.ok, className }: { color?: string; className?: string }) {
  return (
    <span className={cn('relative inline-flex size-2', className)}>
      <span className="absolute inset-0 animate-ping rounded-full opacity-60" style={{ background: color, animationDuration: '2s' }} />
      <span className="relative size-2 rounded-full" style={{ background: color }} />
    </span>
  )
}

export function StatTile({ label, value, sub, icon, accent = C.cyan, spark, className, onClick }: { label: string; value: ReactNode; sub?: ReactNode; icon?: ReactNode; accent?: string; spark?: number[]; className?: string; onClick?: () => void }) {
  return (
    <div onClick={onClick} className={cn('panel spotlight group relative min-w-0 overflow-hidden rounded-2xl px-4 py-3.5 transition-[transform,box-shadow] duration-300 hover:-translate-y-0.5', onClick && 'cursor-pointer', className)}>
      <div aria-hidden className="pointer-events-none absolute -right-16 -top-16 size-44 opacity-30 transition-opacity duration-500 group-hover:opacity-70" style={{ background: `radial-gradient(closest-side, color-mix(in oklab, ${accent} 55%, transparent), transparent)` }} />
      <div className="flex items-center gap-2">
        {icon && <span className="grid size-7 place-items-center rounded-lg" style={{ color: accent, background: `color-mix(in oklab, ${accent} 14%, transparent)` }}>{icon}</span>}
        <span className="eyebrow truncate">{label}</span>
      </div>
      <div className="mt-2 flex items-end justify-between gap-2">
        <div className="min-w-0">
          <div className="num font-display text-[26px] font-bold leading-none tracking-[-0.03em] text-tx">{value}</div>
          {sub && <div className="mt-1.5 truncate text-[11.5px] text-tx-3">{sub}</div>}
        </div>
        {spark && <Sparkline data={spark} color={accent} width={84} height={30} />}
      </div>
      <div className="absolute inset-x-0 bottom-0 h-px opacity-0 transition-opacity group-hover:opacity-100" style={{ background: `linear-gradient(90deg, transparent, ${accent}, transparent)` }} />
    </div>
  )
}
