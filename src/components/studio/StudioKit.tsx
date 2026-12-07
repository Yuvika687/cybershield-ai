/* Shared building blocks for the three Detection Studio workspaces. */
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import { Check, ChevronDown, CircleDashed, FlaskConical, Layers, Loader2, Plus, Share2 } from 'lucide-react'
import type { DetectionEvent, DetectionResult, Entity, Modality } from '@/domain/types'
import { SPEC_REGISTRY } from '@/domain/world'
import { intakeUpload } from '@/domain/intake'
import { useCampaigns } from '@/store/selectors'
import { Dropzone } from '@/components/ui/Dropzone'
import { Button } from '@/components/ui/primitives'
import { toast } from 'sonner'
import { useApp } from '@/store/app'
import type { UploadedFile } from '@/lib/upload'
import { C, MOD_COLOR } from '@/lib/theme'
import { cn } from '@/lib/utils'

export type Phase = 'idle' | 'analysing' | 'done'
export type Source = { kind: 'sample'; event: DetectionEvent } | { kind: 'upload'; file: UploadedFile } | { kind: 'paste'; raw: string }

/* ---------------------------- sample menu ---------------------------- */
export function SampleMenu({ samples, onPick, label = 'Load sample', className }: { samples: DetectionEvent[]; onPick: (e: DetectionEvent) => void; label?: string; className?: string }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const h = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false)
    document.addEventListener('mousedown', h)
    return () => document.removeEventListener('mousedown', h)
  }, [open])
  return (
    <div ref={ref} className={cn('relative', className)}>
      <button onClick={() => setOpen(!open)} className="flex h-10 w-full items-center gap-2 rounded-xl border border-line bg-surface-2/60 px-3 text-[13px] text-tx-2 transition-colors hover:border-line-strong hover:text-tx">
        <FlaskConical size={15} className="text-violet" />
        <span className="flex-1 text-left">{label}</span>
        <ChevronDown size={14} className={cn('transition-transform', open && 'rotate-180')} />
      </button>
      <AnimatePresence>
        {open && (
          <motion.ul initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} className="glass absolute inset-x-0 top-11 z-30 max-h-[300px] overflow-y-auto bg-surface p-1">
            {samples.map((s) => (
              <li key={s.id}>
                <button
                  onClick={() => {
                    onPick(s)
                    setOpen(false)
                  }}
                  className="flex w-full flex-col items-start rounded-lg px-3 py-2 text-left hover:bg-surface-3"
                >
                  <span className="w-full truncate text-[12.5px] text-tx">{s.title}</span>
                  <span className="font-mono text-[10.5px] text-tx-3">
                    {s.campaignId} · {s.detection.probability != null ? `${Math.round(s.detection.probability * 100)}%` : 'unscored'}
                  </span>
                </button>
              </li>
            ))}
            {samples.length === 0 && <li className="px-3 py-3 text-[12px] text-tx-3">No samples available.</li>}
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  )
}

/* -------------------------- analysis runner -------------------------- */
export interface StepState {
  label: string
  status: 'pending' | 'running' | 'done' | 'skipped'
  note?: string
}
/** Runs labelled steps in order, each at least `minMs` so the progress is readable. */
export function useAnalysis() {
  const [phase, setPhase] = useState<Phase>('idle')
  const [steps, setSteps] = useState<StepState[]>([])
  const token = useRef(0)
  const run = useCallback(async (plan: { label: string; work?: () => Promise<string | void> }[], minMs = 420) => {
    const my = ++token.current
    setPhase('analysing')
    setSteps(plan.map((p) => ({ label: p.label, status: 'pending' })))
    for (let i = 0; i < plan.length; i++) {
      if (token.current !== my) return
      setSteps((s) => s.map((x, k) => (k === i ? { ...x, status: 'running' } : x)))
      const t0 = performance.now()
      let note: string | void = undefined
      try {
        note = await plan[i].work?.()
      } catch (e) {
        note = (e as Error).message
      }
      const wait = minMs - (performance.now() - t0)
      if (wait > 0) await new Promise((r) => setTimeout(r, wait))
      if (token.current !== my) return
      setSteps((s) => s.map((x, k) => (k === i ? { ...x, status: 'done', note: note ?? undefined } : x)))
    }
    if (token.current === my) setPhase('done')
  }, [])
  const reset = useCallback(() => {
    token.current++
    setPhase('idle')
    setSteps([])
  }, [])
  return { phase, steps, run, reset }
}

export function AnalysisProgress({ steps, color }: { steps: StepState[]; color: string }) {
  return (
    <ul className="space-y-2">
      {steps.map((s) => (
        <li key={s.label} className="flex items-center gap-2.5 text-[12.5px]">
          <span className="grid size-5 shrink-0 place-items-center rounded-full border" style={{ borderColor: s.status === 'pending' ? 'var(--line-strong)' : color, color }}>
            {s.status === 'done' ? <Check size={11} /> : s.status === 'running' ? <Loader2 size={11} className="animate-spin" /> : <CircleDashed size={11} className="text-tx-3" />}
          </span>
          <span className={s.status === 'pending' ? 'text-tx-3' : 'text-tx-2'}>{s.label}</span>
          {s.note && <span className="ml-auto truncate font-mono text-[10.5px] text-tx-3">{s.note}</span>}
        </li>
      ))}
    </ul>
  )
}

/* ------------------------------ results ------------------------------ */
export function Collapsible({ title, icon, count, children, defaultOpen }: { title: string; icon?: ReactNode; count?: number; children: ReactNode; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(!!defaultOpen)
  return (
    <div className="rounded-xl border border-line bg-surface-2/30">
      <button onClick={() => setOpen(!open)} className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left text-[12.5px] font-medium text-tx-2 hover:text-tx">
        {icon}
        <span className="flex-1">
          {title}
          {count != null && <span className="ml-1 text-tx-3">({count})</span>}
        </span>
        <ChevronDown size={14} className={cn('text-tx-3 transition-transform', open && 'rotate-180')} />
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
            <div className="border-t border-line px-3.5 py-3">{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

export function riskBand(p: number | null) {
  if (p == null) return { label: 'Not scored', color: C.text3 }
  if (p >= 0.75) return { label: 'High risk', color: C.critical }
  if (p >= 0.5) return { label: 'Medium', color: C.high }
  if (p >= 0.3) return { label: 'Low-medium', color: C.warn }
  return { label: 'Low risk', color: C.ok }
}

/** Probability headline. Shows no number unless a model actually produced one. */
export function ScoreHeadline({ d, label, sampleNote }: { d: DetectionResult; label: string; sampleNote?: boolean }) {
  const band = riskBand(d.probability)
  const reason = d.status === 'failed' ? (d.indicators[0]?.value ?? 'Analysis failed') : d.status === 'unavailable' ? 'No detection model is connected. Nothing below is a model prediction.' : d.status === 'pending' ? 'Waiting for the model…' : null
  return (
    <div className="rounded-xl border p-4" style={{ borderColor: `${band.color}40`, background: `color-mix(in oklab, ${band.color} 6%, transparent)` }}>
      <div className="flex items-center justify-between gap-3">
        <span className="text-[12px] text-tx-3">{label}</span>
        <span className="rounded-full px-2 py-0.5 text-[11px] font-semibold" style={{ color: band.color, background: `color-mix(in oklab, ${band.color} 16%, transparent)` }}>
          {d.status === 'failed' ? 'Failed' : band.label}
        </span>
      </div>
      <div className="mt-1 flex items-end gap-2">
        <span className="num font-display text-[38px] font-bold leading-none tracking-[-0.02em]" style={{ color: d.probability != null ? band.color : 'var(--tx-3)' }}>
          {d.probability != null ? `${Math.round(d.probability * 100)}%` : '—'}
        </span>
      </div>
      {reason && <p className="mt-2 text-[12px] leading-snug text-tx-3">{reason}</p>}
      <div className="mt-2 font-mono text-[10.5px] text-tx-3">
        {d.modelId} · {d.modelVersion}
        {sampleNote && ' · sample output'}
      </div>
    </div>
  )
}

export function MetricBar({ label, value, color, hint, suffix }: { label: string; value: number | null; color: string; hint?: string; suffix?: string }) {
  return (
    <div title={hint}>
      <div className="mb-1 flex items-baseline justify-between text-[12px]">
        <span className="text-tx-2">{label}</span>
        <span className="num font-mono font-semibold text-tx">{value == null ? '—' : suffix ?? value.toFixed(2)}</span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-surface-3">
        {value != null && <motion.div className="h-full rounded-full" style={{ background: color }} initial={{ width: 0 }} animate={{ width: `${Math.min(1, value) * 100}%` }} transition={{ duration: 0.8 }} />}
      </div>
    </div>
  )
}

export function EmptyCanvas({ icon, title, detail, color }: { icon: ReactNode; title: string; detail: string; color: string }) {
  return (
    <div className="relative flex h-full min-h-[340px] flex-col items-center justify-center overflow-hidden p-8 text-center">
      <div aria-hidden className="absolute inset-0 opacity-60 [background:radial-gradient(closest-side,var(--c)_0%,transparent_70%)] [--c:color-mix(in_oklab,var(--ac)_10%,transparent)]" style={{ ['--ac' as string]: color }} />
      <div className="relative grid size-14 place-items-center rounded-2xl border" style={{ borderColor: `${color}55`, color, background: `${color}12` }}>
        {icon}
      </div>
      <div className="relative mt-4 text-[14px] font-semibold text-tx">{title}</div>
      <div className="relative mt-1 max-w-[340px] text-[12.5px] leading-relaxed text-tx-3">{detail}</div>
    </div>
  )
}

export function ResultsPlaceholder({ phase }: { phase: Phase }) {
  return (
    <div className="flex h-full min-h-[200px] flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-line p-6 text-center text-[12.5px] text-tx-3">
      <Layers size={18} />
      {phase === 'analysing' ? 'Analysing…' : 'Results and findings appear here after you upload a file or load a sample.'}
    </div>
  )
}

/** Bundled sample artefacts (synthetic, labelled). Taken from the sample specs, so the
 *  studio offers samples without adding investigations to the workspace. */
const SAMPLE_EVENTS: DetectionEvent[] = Object.entries(SPEC_REGISTRY).flatMap(([cid, f]) =>
  f().events.map((e) => ({ ...e, campaignId: cid, artifactId: `${cid}:art` }) as DetectionEvent),
)
export const SAMPLE_ENTITIES: Record<string, Entity> = Object.fromEntries(Object.values(SPEC_REGISTRY).flatMap((f) => f().entities.map((e) => [e.id, e])))
export const sampleRaw = (e: DetectionEvent) => (e as DetectionEvent & { artifact?: { content: string } }).artifact?.content
export function useSamples(m: Modality) {
  return SAMPLE_EVENTS.filter((e) => e.modality === m && e.detection.origin === 'synthetic-demo' && (m === 'voice' ? e.voice : m === 'email' ? e.email : e.document)).sort((a, b) => (a.campaignId === 'CAM-024' ? -1 : b.campaignId === 'CAM-024' ? 1 : a.timestamp < b.timestamp ? 1 : -1))
}

/** Add analysed evidence to a new or existing investigation. */
export function AddToInvestigation({ m, src, className }: { m: Modality; src: Source | null; className?: string }) {
  const nav = useNavigate()
  const campaigns = useCampaigns()
  const loadSample = useApp((s) => s.loadSample)
  const addEvidence = useApp((s) => s.addEvidence)
  const world = useApp((s) => s.world)
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const h = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false)
    document.addEventListener('mousedown', h)
    return () => document.removeEventListener('mousedown', h)
  }, [open])
  if (!src) return null
  if (src.kind === 'sample') {
    const cid = src.event.campaignId!
    const loaded = !!world.campaigns[cid]
    return (
      <Button
        variant="primary"
        className={className}
        icon={<Share2 size={14} />}
        onClick={() => {
          if (!loaded) {
            loadSample(cid)
            toast.success(`Sample case ${cid} added to Investigations`)
          }
          nav(`/graph/${cid}?sel=${encodeURIComponent(src.event.id)}`)
        }}
      >
        {loaded ? `Open in ${cid} graph` : 'Add sample case to investigations'}
      </Button>
    )
  }
  const attach = async (cid: string) => {
    if (src.kind !== 'upload') return
    setBusy(true)
    const { event, entities } = await intakeUpload(cid, m, src.file, { suffix: `${Date.now().toString(36).slice(-5)}` })
    addEvidence(cid, event, entities)
    setBusy(false)
    setOpen(false)
    toast.success(`Added to ${cid} — correlation re-running`)
    nav(`/investigations/${cid}`)
  }
  return (
    <div ref={ref} className={cn('relative', className)}>
      <Button variant="primary" icon={busy ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />} iconRight={<ChevronDown size={13} />} onClick={() => setOpen(!open)}>
        Add to investigation
      </Button>
      <AnimatePresence>
        {open && (
          <motion.ul initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 4 }} className="absolute bottom-12 right-0 z-30 max-h-[340px] w-[300px] overflow-y-auto rounded-2xl border border-line-strong bg-surface p-1.5 shadow-2xl">
            <li>
              <button onClick={() => nav('/investigations/new', { state: { prefill: src.kind === 'upload' ? { [m]: src.file } : {} } })} className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-[12.5px] text-tx hover:bg-surface-3">
                <Plus size={14} className="text-cyan" /> New investigation
              </button>
            </li>
            {campaigns.length > 0 && <li className="px-3 pb-1 pt-2 text-[11px] text-tx-3">Existing investigations</li>}
            {campaigns.map((c) => (
              <li key={c.id}>
                <button disabled={busy || src.kind !== 'upload'} onClick={() => attach(c.id)} className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left hover:bg-surface-3 disabled:opacity-50">
                  <span className="font-mono text-[11px] text-cyan">{c.id}</span>
                  <span className="min-w-0 flex-1 truncate text-[12.5px] text-tx-2">{c.name}</span>
                </button>
              </li>
            ))}
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  )
}

/** First screen of a studio tab: one focused intake, no empty result panels. */
export function Intake({ m, icon, title, detail, accept, onFile, samples, onSample, extra }: { m: Modality; icon: ReactNode; title: string; detail: string; accept: string; onFile: (u: UploadedFile | null) => void; samples: DetectionEvent[]; onSample: (e: DetectionEvent) => void; extra?: ReactNode }) {
  const color = MOD_COLOR[m]
  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="mx-auto grid max-w-[980px] items-center gap-8 py-6 md:grid-cols-[1fr_1.15fr]">
      <div>
        <span className="grid size-12 place-items-center rounded-2xl" style={{ color, background: `${color}16`, boxShadow: `inset 0 0 0 1px ${color}40` }}>
          {icon}
        </span>
        <h2 className="mt-4 font-display text-[24px] font-bold tracking-[-0.02em]">{title}</h2>
        <p className="mt-2 max-w-[400px] text-[13.5px] leading-relaxed text-tx-3">{detail}</p>
        <div className="mt-5 max-w-[340px]">
          <SampleMenu samples={samples} onPick={onSample} label="Try a sample" />
        </div>
      </div>
      <div className="space-y-3">
        <Dropzone m={m} value={null} onChange={onFile} hint={accept} large />
        {extra}
      </div>
    </motion.div>
  )
}

export function Pane({ title, children, className, actions }: { title?: ReactNode; children: ReactNode; className?: string; actions?: ReactNode }) {
  return (
    <div className={cn('glass min-w-0', className)}>
      {title && (
        <div className="flex items-center gap-2 px-4 pb-1 pt-3.5">
          <span className="section-title flex-1">{title}</span>
          {actions}
        </div>
      )}
      <div className="p-4 pt-3">{children}</div>
    </div>
  )
}
