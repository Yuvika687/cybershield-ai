import { useEffect, useMemo, type ReactNode } from 'react'
import { useSearchParams } from 'react-router-dom'
import { motion } from 'motion/react'
import { CircleSlash, Info } from 'lucide-react'
import { useApp } from '@/store/app'
import type { DetectionEvent, DetectionResult, Modality } from '@/domain/types'
import { Badge, Panel, PanelHeader } from '@/components/ui/primitives'
import { OriginBadge, ProbabilityRing } from '@/components/ui/data'
import { C, MOD_COLOR, MOD_LABEL } from '@/lib/theme'
import { cn, formatDateTime, formatPct } from '@/lib/utils'

/** All events of one modality, newest first; selected via ?event= */
export function useModalityEvent(m: Modality) {
  const events = useApp((s) => s.world.events)
  const active = useApp((s) => s.activeCampaignId)
  const [params, setParams] = useSearchParams()
  const list = useMemo(() => Object.values(events).filter((e) => e.modality === m).sort((a, b) => (a.timestamp < b.timestamp ? 1 : -1)), [events, m])
  const wanted = params.get('event')
  const ev = (wanted && events[wanted]) || list.find((e) => e.campaignId === active) || list[0]
  useEffect(() => {
    if (wanted && !events[wanted] && list[0]) setParams({ event: list[0].id }, { replace: true })
  }, [wanted, events, list, setParams])
  return { list, ev: ev as DetectionEvent | undefined, select: (id: string) => setParams({ event: id }, { replace: true }) }
}

export function EventSelect({ list, value, onChange }: { list: DetectionEvent[]; value?: string; onChange: (id: string) => void }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)} className="h-9 max-w-[360px] rounded-lg border border-line bg-surface px-2.5 text-[12.5px] text-tx" aria-label="Select evidence event">
      {list.map((e) => (
        <option key={e.id} value={e.id}>
          {e.campaignId ?? '—'} · {e.title}
        </option>
      ))}
    </select>
  )
}

/** Score card that never shows a number the model did not produce. */
export function DetectionScore({ d, label, children }: { d: DetectionResult; label?: string; children?: ReactNode }) {
  const color = MOD_COLOR[d.modality]
  const scored = d.status === 'complete' && d.probability != null
  return (
    <Panel glow={scored ? color : undefined}>
      <PanelHeader eyebrow={label ?? `${MOD_LABEL[d.modality]} detector`} title={scored ? 'Manipulation probability' : d.status === 'pending' ? 'Analysis in progress' : d.status === 'failed' ? 'Analysis failed' : 'Not scored'} actions={<OriginBadge origin={d.origin} />} />
      <div className="flex items-center gap-4 p-4">
        {scored ? (
          <ProbabilityRing value={d.probability} size={92} stroke={7} color={color}>
            <span className="num font-display text-[24px] font-semibold" style={{ color }}>
              {Math.round(d.probability! * 100)}%
            </span>
          </ProbabilityRing>
        ) : (
          <div className="grid size-[92px] shrink-0 place-items-center rounded-full border-[7px] border-surface-3">
            <CircleSlash size={22} className="text-tx-3" />
          </div>
        )}
        <div className="min-w-0 flex-1 space-y-1 text-[11.5px]">
          <div className="flex justify-between gap-2">
            <span className="text-tx-3">Model</span>
            <span className="truncate font-mono text-tx-2">{d.modelId}</span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-tx-3">Version</span>
            <span className="font-mono text-tx-2">{d.modelVersion}</span>
          </div>
          {d.analysedAt && (
            <div className="flex justify-between gap-2">
              <span className="text-tx-3">Analysed</span>
              <span className="text-tx-2">{formatDateTime(d.analysedAt)}</span>
            </div>
          )}
          {scored && (
            <div className="flex justify-between gap-2">
              <span className="text-tx-3">Alone this is</span>
              <span className="text-tx-2">{d.probability! >= 0.7 ? 'high' : d.probability! >= 0.5 ? 'moderate' : 'low'} risk</span>
            </div>
          )}
          {!scored && (
            <div className="flex gap-1.5 pt-1 leading-snug text-tx-3">
              <Info size={12} className="mt-0.5 shrink-0" />
              {d.status === 'failed' ? d.indicators[0]?.value : 'No model output exists for this artefact. Nothing is inferred or imputed.'}
            </div>
          )}
        </div>
      </div>
      {children}
    </Panel>
  )
}

export function Indicators({ d }: { d: DetectionResult }) {
  const col = (s?: string) => (s === 'critical' ? C.critical : s === 'high' ? C.high : s === 'warn' ? C.warn : s === 'ok' ? C.ok : 'var(--tx-2)')
  return (
    <ul className="divide-y divide-line">
      {d.indicators.map((i) => (
        <li key={i.label} className="flex items-start justify-between gap-3 px-4 py-2 text-[12px]">
          <span className="text-tx-3">{i.label}</span>
          <span className="text-right" style={{ color: col(i.severity) }}>
            {i.value}
          </span>
        </li>
      ))}
    </ul>
  )
}

export function Attributions({ d }: { d: DetectionResult }) {
  if (!d.attributions.length) return <div className="px-4 py-4 text-[12px] text-tx-3">No feature attributions available.</div>
  const max = Math.max(...d.attributions.map((a) => Math.abs(a.value)), 0.01)
  return (
    <ul className="space-y-2 p-4">
      {d.attributions.map((a, i) => (
        <li key={a.feature} className="grid grid-cols-[minmax(0,1fr)_120px_44px] items-center gap-2 text-[11.5px]">
          <span className="truncate font-mono text-tx-2">{a.feature}</span>
          <div className="relative h-2 rounded-full bg-surface-3">
            <div className="absolute inset-y-0 left-1/2 w-px bg-line-strong" />
            <motion.div className="absolute inset-y-0 rounded-full" initial={{ width: 0 }} animate={{ width: `${(Math.abs(a.value) / max) * 50}%` }} transition={{ delay: i * 0.05 }} style={{ [a.value >= 0 ? 'left' : 'right']: '50%', background: a.value >= 0 ? C.critical : C.ok }} />
          </div>
          <span className="num text-right font-mono" style={{ color: a.value >= 0 ? C.critical : C.ok }}>
            {a.value > 0 ? '+' : ''}
            {a.value.toFixed(2)}
          </span>
        </li>
      ))}
      <li className="pt-1 text-[10.5px] text-tx-3">Red pushes toward fraud, green toward genuine.</li>
    </ul>
  )
}

export function Metric({ label, value, color, invert, hint }: { label: string; value: number | null; color: string; invert?: boolean; hint?: string }) {
  return (
    <div title={hint}>
      <div className="flex justify-between text-[11.5px]">
        <span className="text-tx-3">{label}</span>
        <span className="num font-mono text-tx-2">{value == null ? '—' : value.toFixed(2)}</span>
      </div>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-surface-3">
        {value != null && <motion.div className="h-full rounded-full" initial={{ width: 0 }} animate={{ width: `${(invert ? 1 - value : value) * 100}%` }} style={{ background: color }} />}
      </div>
    </div>
  )
}

export function DemoNotice({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <div className={cn('flex gap-2 rounded-lg border border-info/30 bg-info/[.05] px-3 py-2 text-[11.5px] leading-relaxed text-tx-2', className)}>
      <Info size={13} className="mt-0.5 shrink-0 text-info" />
      <span>{children}</span>
    </div>
  )
}

export { Badge, formatPct }
