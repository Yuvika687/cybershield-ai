import { useMemo, useRef, useState } from 'react'
import { motion } from 'motion/react'
import { X } from 'lucide-react'
import type { TimelineEvent } from '@/domain/types'
import { C, MOD_COLOR } from '@/lib/theme'
import { cn, formatTime } from '@/lib/utils'
import { Tip } from '@/components/ui/controls'

const KIND_COLOR: Record<TimelineEvent['kind'], string> = {
  email: MOD_COLOR.email,
  voice: MOD_COLOR.voice,
  document: MOD_COLOR.document,
  correlation: C.xmodal,
  campaign: C.xmodal,
  risk: C.high,
  agent: C.agent,
  approval: C.critical,
  verification: C.ok,
  evidence: '#42D6A4',
}
const EVIDENCE_KINDS = new Set(['email', 'voice', 'document'])

/**
 * Synchronised campaign timeline. Time is sqrt-compressed so a 24-hour evidence
 * window and a 30-minute response sequence stay readable on one axis.
 * Drag across the track to brush a time window; the graph filters to it.
 */
export function CampaignTimeline({ items, onWindow, window: win, highlight, onPick, className }: {
  items: TimelineEvent[]
  onWindow?: (w: [number, number] | null) => void
  window?: [number, number] | null
  highlight?: string[]
  onPick?: (t: TimelineEvent) => void
  className?: string
}) {
  const trackRef = useRef<HTMLDivElement>(null)
  const [drag, setDrag] = useState<[number, number] | null>(null)
  const sorted = useMemo(() => [...items].sort((a, b) => (a.at < b.at ? -1 : 1)), [items])
  const xs = useMemo(() => {
    if (!sorted.length) return [] as number[]
    const raw: number[] = [0]
    for (let i = 1; i < sorted.length; i++) {
      const gap = Math.max(0, new Date(sorted[i].at).getTime() - new Date(sorted[i - 1].at).getTime())
      raw.push(raw[i - 1] + Math.sqrt(gap / 60_000) + 0.6)
    }
    const max = raw[raw.length - 1] || 1
    return raw.map((r) => 0.02 + (r / max) * 0.96)
  }, [sorted])

  const toFrac = (clientX: number) => {
    const r = trackRef.current!.getBoundingClientRect()
    return Math.min(1, Math.max(0, (clientX - r.left) / r.width))
  }
  const commit = (a: number, b: number) => {
    const lo = Math.min(a, b)
    const hi = Math.max(a, b)
    if (hi - lo < 0.01) return
    const inside = sorted.filter((_, i) => xs[i] >= lo && xs[i] <= hi)
    if (!inside.length) return onWindow?.(null)
    onWindow?.([new Date(inside[0].at).getTime(), new Date(inside[inside.length - 1].at).getTime()])
  }
  const winX = useMemo(() => {
    if (!win) return null
    const inIdx = sorted.map((t, i) => [new Date(t.at).getTime(), i] as const).filter(([t]) => t >= win[0] && t <= win[1])
    if (!inIdx.length) return null
    return [xs[inIdx[0][1]] - 0.008, xs[inIdx[inIdx.length - 1][1]] + 0.008] as const
  }, [win, sorted, xs])

  if (!sorted.length) return <div className={cn('grid h-full place-items-center text-[12px] text-tx-3', className)}>No timeline activity yet</div>

  const lanes = [
    { id: 'evidence', label: 'Evidence', test: (t: TimelineEvent) => EVIDENCE_KINDS.has(t.kind) },
    { id: 'intel', label: 'Correlation & risk', test: (t: TimelineEvent) => ['correlation', 'campaign', 'risk'].includes(t.kind) },
    { id: 'response', label: 'Response & custody', test: (t: TimelineEvent) => ['agent', 'approval', 'verification', 'evidence'].includes(t.kind) },
  ]
  const first = sorted[0]
  const last = sorted[sorted.length - 1]

  return (
    <div className={cn('relative select-none', className)}>
      <div className="mb-1.5 flex items-center gap-3 text-[10.5px] text-tx-3">
        <span className="font-mono">{formatTime(first.at, { date: true })}</span>
        <span className="h-px flex-1 bg-line" />
        {win && (
          <button className="inline-flex items-center gap-1 rounded bg-cyan/12 px-1.5 py-0.5 text-cyan" onClick={() => onWindow?.(null)}>
            Window {formatTime(new Date(win[0]).toISOString())}–{formatTime(new Date(win[1]).toISOString())} <X size={11} />
          </button>
        )}
        {!win && onWindow && <span>Drag to filter by time</span>}
        <span className="h-px flex-1 bg-line" />
        <span className="font-mono">{formatTime(last.at, { date: true })}</span>
      </div>
      <div className="flex gap-3">
        <div className="flex w-[118px] shrink-0 flex-col justify-around">
          {lanes.map((l) => (
            <div key={l.id} className="eyebrow h-7 truncate text-[9.5px] leading-7">
              {l.label}
            </div>
          ))}
        </div>
        <div
          ref={trackRef}
          className="relative flex-1 cursor-crosshair"
          onPointerDown={(e) => {
            if (!onWindow) return
            ;(e.target as HTMLElement).setPointerCapture?.(e.pointerId)
            const f = toFrac(e.clientX)
            setDrag([f, f])
          }}
          onPointerMove={(e) => drag && setDrag([drag[0], toFrac(e.clientX)])}
          onPointerUp={() => {
            if (drag) commit(drag[0], drag[1])
            setDrag(null)
          }}
        >
          {lanes.map((l) => (
            <div key={l.id} className="relative h-7 border-b border-dashed border-line/70 last:border-0">
              <div className="absolute inset-x-0 top-1/2 h-px bg-line/60" />
              {sorted.map((t, i) =>
                l.test(t) ? (
                  <Tip
                    key={t.id}
                    content={
                      <div>
                        <div className="font-mono text-[10px] text-tx-3">{formatTime(t.at, { date: true, seconds: true })}</div>
                        <div className="font-medium text-tx">{t.label}</div>
                        {t.detail && <div className="text-tx-3">{t.detail}</div>}
                      </div>
                    }
                  >
                    <motion.button
                      initial={{ scale: 0, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      transition={{ type: 'spring', stiffness: 400, damping: 24 }}
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={() => onPick?.(t)}
                      className={cn('absolute top-1/2 -ml-[5px] -mt-[5px] size-[10px] rounded-full ring-2 ring-surface transition-transform hover:scale-150', highlight?.some((h) => t.refIds.includes(h)) && 'scale-150')}
                      style={{ left: `${xs[i] * 100}%`, background: KIND_COLOR[t.kind], boxShadow: `0 0 10px ${KIND_COLOR[t.kind]}90` }}
                      aria-label={t.label}
                    />
                  </Tip>
                ) : null,
              )}
            </div>
          ))}
          {winX && !drag && <div className="pointer-events-none absolute inset-y-0 rounded border border-cyan/50 bg-cyan/8" style={{ left: `${winX[0] * 100}%`, width: `${(winX[1] - winX[0]) * 100}%` }} />}
          {drag && <div className="pointer-events-none absolute inset-y-0 rounded border border-cyan/60 bg-cyan/10" style={{ left: `${Math.min(...drag) * 100}%`, width: `${Math.abs(drag[1] - drag[0]) * 100}%` }} />}
        </div>
      </div>
    </div>
  )
}
