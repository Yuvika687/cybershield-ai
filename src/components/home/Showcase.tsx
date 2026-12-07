/* Homepage showcase sections — compact, interactive previews built on the real domain code. */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion, useInView } from 'motion/react'
import { AudioLines, Check, CheckCircle2, FileText, Link2, Lock, Mail, ScanLine, Unlink, X } from 'lucide-react'
import { coordinatedSpec } from '@/domain/scenarios'
import { fuse } from '@/domain/risk'
import { DEFAULT_SETTINGS } from '@/domain/defaults'
import { charDiff } from '@/domain/email-parse'
import { sha256 } from '@/lib/sha256'
import { synthSpeech } from '@/components/voice/audio'
import { EmailBody } from '@/components/email/EmailBody'
import { SpecimenDoc } from '@/components/document/SpecimenDoc'
import { C, MOD_COLOR } from '@/lib/theme'
import { cn, formatINR, truncHash } from '@/lib/utils'
import type { Modality } from '@/domain/types'

export const SPEC = coordinatedSpec()
export const EV = {
  email: SPEC.events.find((e) => e.modality === 'email')!,
  voice: SPEC.events.find((e) => e.modality === 'voice')!,
  document: SPEC.events.find((e) => e.modality === 'document')!,
}
export const RISK = fuse(
  { probabilities: { email: 0.7, voice: 0.65, document: 0.6 }, assetValue: SPEC.transaction.assetValue, controlEffectiveness: SPEC.transaction.controlEffectiveness, criticality: SPEC.transaction.criticality, falsePositiveCost: SPEC.transaction.falsePositiveCost },
  DEFAULT_SETTINGS,
)

export function SectionHead({ kicker, title, text, center }: { kicker: string; title: ReactNode; text?: ReactNode; center?: boolean }) {
  return (
    <motion.div initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: '-12%' }} transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }} className={cn('mb-8 max-w-[760px]', center && 'mx-auto text-center')}>
      <div className={cn('mb-3 inline-flex items-center gap-2 text-[12px] font-semibold uppercase tracking-[.14em] text-cyan', center && 'justify-center')}>{kicker}</div>
      <h2 className="font-display text-[30px] font-bold leading-[1.12] tracking-[-0.025em] text-tx md:text-[36px]">{title}</h2>
      {text && <p className="mt-3 text-[15px] leading-relaxed text-tx-3">{text}</p>}
    </motion.div>
  )
}

/* ------------------------------------------------------------------ */
/* Detection preview: one section, three detectors                     */
/* ------------------------------------------------------------------ */
const TABS: { m: Modality; label: string; icon: typeof Mail; title: string }[] = [
  { m: 'voice', label: 'Voice', icon: AudioLines, title: 'Cloned-voice call' },
  { m: 'email', label: 'Email', icon: Mail, title: 'Look-alike vendor email' },
  { m: 'document', label: 'Document', icon: FileText, title: 'Forged signatory ID' },
]

function useBars(n = 120) {
  return useMemo(() => {
    const v = EV.voice.voice!
    const s = synthSpeech(v.seed, v.durationSec, v.sampleRate, v.regions)
    const chunk = Math.floor(s.length / n)
    const out: number[] = []
    for (let i = 0; i < n; i++) {
      let acc = 0
      for (let j = 0; j < chunk; j += 4) acc += Math.abs(s[i * chunk + j])
      out.push(acc / (chunk / 4))
    }
    const max = Math.max(...out)
    return out.map((x) => x / max)
  }, [n])
}

export function VoicePreview({ active }: { active: boolean }) {
  const v = EV.voice.voice!
  const bars = useBars()
  const [t, setT] = useState(0)
  useEffect(() => {
    if (!active) return
    let raf = 0
    const t0 = performance.now()
    const tick = (now: number) => {
      setT((((now - t0) / 1000) % v.durationSec) / v.durationSec)
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [active, v.durationSec])
  return (
    <div className="flex h-full flex-col">
      <div className="relative h-[150px] rounded-xl bg-canvas/60 px-3">
        {v.regions.map((r) => (
          <div key={r.id} className="absolute inset-y-2 rounded-md border border-critical/40 bg-critical/10" style={{ left: `${(r.start / v.durationSec) * 100}%`, width: `${((r.end - r.start) / v.durationSec) * 100}%` }}>
            <span className="absolute -top-0.5 left-1 -translate-y-full whitespace-nowrap font-mono text-[9.5px] text-critical">{r.label}</span>
          </div>
        ))}
        <div className="absolute inset-x-3 inset-y-4 flex items-center gap-[2px]">
          {bars.map((b, i) => {
            const played = i / bars.length < t
            return <span key={i} className="flex-1 rounded-full" style={{ height: `${8 + b * 88}%`, background: played ? MOD_COLOR.voice : 'rgba(157,124,255,0.32)' }} />
          })}
        </div>
        <div className="absolute inset-y-2 w-px bg-white/80" style={{ left: `calc(12px + ${t} * (100% - 24px))` }} />
      </div>
      <div className="mt-2 flex justify-between font-mono text-[10px] text-tx-3">
        <span>0:00</span>
        <span>Caller {v.callerId} · claims {v.claimedSpeaker.split(' —')[0]}</span>
        <span>0:{v.durationSec}</span>
      </div>
      <div className="mt-4 grid grid-cols-3 gap-2">
        {[
          ['Speaker similarity', v.speakerSimilarity.toFixed(2)],
          ['Embedding drift', v.embeddingDrift.toFixed(2)],
          ['Pitch jitter', '0.21 %'],
        ].map(([k, val]) => (
          <div key={k} className="soft px-3 py-2">
            <div className="text-[10.5px] text-tx-3">{k}</div>
            <div className="num mt-0.5 font-mono text-[14px] font-semibold text-tx">{val}</div>
          </div>
        ))}
      </div>
    </div>
  )
}

export function EmailPreview() {
  const e = EV.email.email!
  const diff = charDiff(e.claimedDomain, e.senderDomain)
  return (
    <div className="flex h-full flex-col gap-3">
      <div className="rounded-xl bg-canvas/60 p-4">
        <div className="text-[13px] font-semibold text-tx">{e.subject}</div>
        <div className="mt-1 text-[11.5px] text-tx-3">
          {e.displayName} &lt;<span className="text-critical">{e.from}</span>&gt;
        </div>
        <div className="mt-3 line-clamp-[7] text-[12.5px] leading-relaxed text-tx-2">
          <EmailBody body={e.body.split('\n').slice(0, 9).join('\n')} highlights={e.highlights} />
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {(['spf', 'dkim', 'dmarc'] as const).map((k) => {
          const ok = e.auth[k] === 'pass'
          return (
            <span key={k} className="inline-flex h-7 items-center gap-1.5 rounded-lg border border-line px-2.5 text-[11.5px]">
              <span className="font-semibold uppercase text-tx-2">{k}</span>
              <span style={{ color: ok ? C.ok : C.high }}>{e.auth[k]}</span>
            </span>
          )
        })}
        <span className="inline-flex h-7 items-center gap-1 rounded-lg border border-line px-2.5 font-mono text-[11.5px]">
          {diff.ops
            .filter((d) => d.op !== 'del')
            .map((d, i) => (
              <span key={i} className={d.op === 'eq' ? 'text-tx-2' : 'rounded bg-critical/25 px-px text-critical'}>
                {d.b}
              </span>
            ))}
          <span className="ml-1.5 text-tx-3">vs {e.claimedDomain}</span>
        </span>
      </div>
    </div>
  )
}

export function DocumentPreview({ active }: { active: boolean }) {
  const d = EV.document.document!
  return (
    <div className="flex h-full flex-col">
      <div className="relative overflow-hidden rounded-xl">
        <SpecimenDoc doc={d} className="block w-full" />
        <svg viewBox="0 0 1000 620" className="absolute inset-0 h-full w-full">
          {d.regions.map((r, i) => (
            <motion.rect
              key={r.id}
              x={r.x}
              y={r.y}
              width={r.w}
              height={r.h}
              rx={8}
              fill="rgba(244,86,107,0.14)"
              stroke="#F4566B"
              strokeWidth={3}
              initial={{ opacity: 0 }}
              animate={{ opacity: active ? 1 : 0 }}
              transition={{ delay: active ? 0.6 + i * 0.35 : 0, duration: 0.4 }}
            />
          ))}
        </svg>
        {active && <div className="scanline pointer-events-none absolute inset-x-0 top-0 h-1/3 bg-[linear-gradient(180deg,transparent,rgba(34,211,238,0.22),transparent)]" />}
      </div>
      <div className="mt-3 flex flex-wrap gap-2 text-[11.5px]">
        <span className="inline-flex h-7 items-center gap-1.5 rounded-lg border border-critical/35 bg-critical/10 px-2.5 text-critical">
          <X size={12} /> MRZ check digit fails
        </span>
        <span className="inline-flex h-7 items-center gap-1.5 rounded-lg border border-high/35 bg-high/10 px-2.5 text-high">Cross-field consistency 0.62</span>
        <span className="inline-flex h-7 items-center gap-1.5 rounded-lg border border-line px-2.5 text-tx-2">5 tamper regions</span>
      </div>
    </div>
  )
}

export function DetectionShowcase() {
  const [tab, setTab] = useState<Modality>('voice')
  const [auto, setAuto] = useState(true)
  const ref = useRef<HTMLDivElement>(null)
  const inView = useInView(ref, { margin: '-20%' })
  useEffect(() => {
    if (!auto || !inView) return
    const id = setInterval(() => setTab((t) => (t === 'voice' ? 'email' : t === 'email' ? 'document' : 'voice')), 6500)
    return () => clearInterval(id)
  }, [auto, inView])
  const ev = EV[tab]
  const color = MOD_COLOR[tab]
  const findings: Record<Modality, string[]> = {
    voice: ['High-frequency smoothing typical of a vocoder', 'Pitch jitter far below the human range', 'Phase break at a concatenation boundary'],
    email: ['Look-alike sender domain registered 6 days ago', 'Reply-To diverts to a third-party relay', 'Beneficiary change with an artificial deadline'],
    document: ['Document-number MRZ check digit is invalid', 'Copy-move texture in the document number', 'Face boundary shows blending artefacts'],
  }
  return (
    <div ref={ref} className="glass overflow-hidden">
      <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-3">
        {TABS.map((t) => (
          <button
            key={t.m}
            onClick={() => {
              setTab(t.m)
              setAuto(false)
            }}
            className={cn('relative inline-flex h-9 items-center gap-2 rounded-xl px-3.5 text-[13px] font-medium transition-colors', tab === t.m ? 'text-tx' : 'text-tx-3 hover:text-tx-2')}
          >
            {tab === t.m && <motion.span layoutId="det-tab" className="absolute inset-0 rounded-xl border bg-surface-3/70" style={{ borderColor: `${MOD_COLOR[t.m]}55` }} />}
            <t.icon size={15} className="relative" style={{ color: tab === t.m ? MOD_COLOR[t.m] : undefined }} />
            <span className="relative">{t.label} intelligence</span>
          </button>
        ))}
        {auto && inView && (
          <div className="ml-auto h-1 w-24 overflow-hidden rounded-full bg-surface-3">
            <motion.div key={tab} className="h-full bg-cyan/70" initial={{ width: 0 }} animate={{ width: '100%' }} transition={{ duration: 6.5, ease: 'linear' }} />
          </div>
        )}
      </div>
      <div className="grid gap-0 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <div className="min-h-[300px] p-5">
          <AnimatePresence mode="wait">
            <motion.div key={tab} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.3 }} className="h-full">
              {tab === 'voice' ? <VoicePreview active={inView} /> : tab === 'email' ? <EmailPreview /> : <DocumentPreview active={inView} />}
            </motion.div>
          </AnimatePresence>
        </div>
        <div className="border-t border-line p-5 lg:border-l lg:border-t-0">
          <div className="text-[12px] text-tx-3">{TABS.find((t) => t.m === tab)!.title}</div>
          <div className="mt-2 flex items-end gap-3">
            <span className="num font-display text-[44px] font-bold leading-none" style={{ color }}>
              {Math.round((ev.detection.probability ?? 0) * 100)}%
            </span>
            <span className="mb-1.5 text-[12.5px] text-tx-2">{tab === 'voice' ? 'synthetic-speech probability' : tab === 'email' ? 'phishing / BEC probability' : 'forgery probability'}</span>
          </div>
          <div className="mt-1 text-[12px] text-high">Medium on its own — not enough to block</div>
          <ul className="mt-5 space-y-2.5">
            {findings[tab].map((f, i) => (
              <motion.li key={tab + f} initial={{ opacity: 0, x: 8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.15 + i * 0.12 }} className="flex gap-2.5 text-[13px] leading-snug text-tx-2">
                <span className="mt-1.5 size-1.5 shrink-0 rounded-full" style={{ background: color }} />
                {f}
              </motion.li>
            ))}
          </ul>
          <div className="mt-6 rounded-xl border border-line bg-canvas/40 p-3 text-[12px] leading-relaxed text-tx-3">
            Explainable by design: every score comes with the regions, header fields and pixels that produced it.
          </div>
        </div>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Fusion → expected loss → agent                                       */
/* ------------------------------------------------------------------ */
function Count({ to, active, format, duration = 1.2 }: { to: number; active: boolean; format: (v: number) => string; duration?: number }) {
  const [v, setV] = useState(0)
  useEffect(() => {
    if (!active) return
    let raf = 0
    const t0 = performance.now()
    const tick = (now: number) => {
      const p = Math.min(1, (now - t0) / (duration * 1000))
      setV(to * (1 - Math.pow(1 - p, 3)))
      if (p < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [active, to, duration])
  return <>{format(v)}</>
}

export function FusionShowcase() {
  const ref = useRef<HTMLDivElement>(null)
  const on = useInView(ref, { once: true, margin: '-25%' })
  const mods: Modality[] = ['email', 'voice', 'document']
  return (
    <div ref={ref} className="glass p-6">
      <div className="grid items-center gap-6 md:grid-cols-[1fr_auto_1fr]">
        <div className="space-y-3">
          {mods.map((m, i) => (
            <div key={m}>
              <div className="mb-1 flex justify-between text-[12px]">
                <span className="text-tx-2">{m === 'email' ? 'Email' : m === 'voice' ? 'Voice' : 'Document'}</span>
                <span className="num font-mono text-tx-3">
                  p {RISK.probabilities[m]!.toFixed(2)} · w {RISK.weights[m].toFixed(2)}
                </span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-surface-3">
                <motion.div className="h-full rounded-full" style={{ background: MOD_COLOR[m] }} initial={{ width: 0 }} animate={{ width: on ? `${RISK.probabilities[m]! * 100}%` : 0 }} transition={{ duration: 0.9, delay: i * 0.15, ease: [0.22, 1, 0.36, 1] }} />
              </div>
            </div>
          ))}
        </div>
        <svg width="70" height="120" viewBox="0 0 70 120" className="hidden md:block" aria-hidden>
          {[14, 60, 106].map((y, i) => (
            <path key={y} d={`M0,${y} C40,${y} 30,60 70,60`} fill="none" stroke={MOD_COLOR[mods[i]]} strokeOpacity={0.6} strokeWidth={1.5} strokeDasharray="4 4" className="flow" />
          ))}
        </svg>
        <div className="grid grid-cols-2 gap-3">
          <div className="soft p-3">
            <div className="text-[11px] text-tx-3">Noisy-OR P꜀</div>
            <div className="num mt-1 font-mono text-[20px] font-semibold text-tx">
              <Count to={RISK.pc} active={on} format={(v) => v.toFixed(2)} />
            </div>
          </div>
          <div className="soft p-3">
            <div className="text-[11px] text-tx-3">Corroboration m = 3</div>
            <div className="num mt-1 font-mono text-[20px] font-semibold text-tx">×{(1 + RISK.lambda * 2).toFixed(2)}</div>
          </div>
          <div className="col-span-2 rounded-xl border border-critical/30 bg-critical/[.07] p-3">
            <div className="flex items-end justify-between">
              <div>
                <div className="whitespace-nowrap text-[11px] text-tx-3">Fraud probability P*</div>
                <div className="num font-display text-[30px] font-bold leading-tight text-critical">
                  <Count to={RISK.pReported} active={on} format={(v) => v.toFixed(2)} duration={1.6} />
                </div>
              </div>
              <div className="text-right">
                <div className="text-[11px] text-tx-3">Expected loss</div>
                <div className="num font-display text-[22px] font-bold text-tx">
                  <Count to={RISK.expectedLoss} active={on} format={(v) => formatINR(v)} duration={1.8} />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
      <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-line pt-4 font-mono text-[11.5px] text-tx-3">
        <span>P* = min(1, P꜀ · (1 + λ(m − 1)))</span>
        <span>EL = P* × ₹2,50,000 × (1 − 0.10)</span>
        <span className="text-tx-2">→ fuzzy decision: Hold transaction</span>
      </div>
    </div>
  )
}

const STAGES = ['Hypothesise', 'Plan', 'Act', 'Verify', 'Re-score'] as const
export function AgentShowcase({ step }: { step?: number } = {}) {
  const ref = useRef<HTMLDivElement>(null)
  const on = useInView(ref, { margin: '-20%' })
  const [own, setI] = useState(0)
  const i = step ?? own
  useEffect(() => {
    if (!on || step != null) return
    const id = setInterval(() => setI((x) => (x + 1) % 5), 1800)
    return () => clearInterval(id)
  }, [on, step])
  const plan = [
    { label: 'Generate forensic package', tier: 0, at: 2 },
    { label: 'Quarantine related messages', tier: 1, at: 2 },
    { label: 'Hold payment PAY-2026-11873', tier: 1, at: 2 },
    { label: 'Freeze beneficiary & block payee', tier: 2, at: 99 },
  ]
  return (
    <div ref={ref} className="glass p-6">
      <div className="flex items-center gap-1.5">
        {STAGES.map((s, k) => (
          <div key={s} className="flex flex-1 items-center gap-1.5">
            <div className={cn('flex h-9 flex-1 items-center justify-center rounded-lg border text-[12px] font-medium transition-all duration-500', k === i ? 'border-violet/60 bg-violet/15 text-tx' : k < i ? 'border-line text-tx-2' : 'border-line text-tx-3')}>
              {k < i ? <Check size={13} className="mr-1 text-ok" /> : null}
              {s}
            </div>
          </div>
        ))}
      </div>
      <div className="mt-5 space-y-2">
        {plan.map((p) => {
          const done = i >= p.at && p.tier < 2
          const tierColor = p.tier === 0 ? C.ok : p.tier === 1 ? C.info : C.amber
          return (
            <div key={p.label} className="flex items-center gap-3 rounded-xl border border-line bg-canvas/40 px-3.5 py-2.5">
              <span className="w-[52px] shrink-0 whitespace-nowrap rounded-md px-1.5 py-0.5 text-center font-mono text-[10.5px] font-semibold" style={{ color: tierColor, background: `${tierColor}1a` }}>
                Tier {p.tier}
              </span>
              <span className="flex-1 text-[13px] text-tx-2">{p.label}</span>
              {p.tier === 2 ? (
                <span className="inline-flex items-center gap-1.5 text-[11.5px] text-amber">
                  <Lock size={12} /> Needs human approval
                </span>
              ) : done ? (
                <span className="inline-flex items-center gap-1 text-[11.5px] text-ok">
                  <CheckCircle2 size={13} /> Verified
                </span>
              ) : (
                <span className="text-[11.5px] text-tx-3">Queued</span>
              )}
            </div>
          )
        })}
      </div>
      <p className="mt-4 text-[12px] text-tx-3">Tier 0 runs automatically, Tier 1 above the confidence policy, and Tier 2 never runs without a recorded human decision.</p>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Chain of custody (real SHA-256, tamper a copy)                       */
/* ------------------------------------------------------------------ */
export function ChainShowcase({ wrap }: { wrap?: boolean } = {}) {
  const base = useMemo(
    () => [
      { title: 'Email (.eml)', content: 'eml:INV-88412:atlas-suppl1es.com', color: MOD_COLOR.email },
      { title: 'Call recording', content: 'wav:seed=2417:+919000041733', color: MOD_COLOR.voice },
      { title: 'ID document', content: 'img:X4417P829:KARAN MALIK', color: MOD_COLOR.document },
      { title: 'Risk calculation', content: 'P*=0.86;EL=193500', color: C.cyan },
      { title: 'Agent action', content: 'payment.hold:PAY-2026-11873', color: C.agent },
    ],
    [],
  )
  const [tampered, setTampered] = useState<number | null>(null)
  const chain = useMemo(() => {
    let prev = '0'.repeat(64)
    return base.map((b) => {
      const art = sha256(b.content)
      const rec = sha256(prev + art + b.title)
      const r = { ...b, art, rec, prev }
      prev = rec
      return r
    })
  }, [base])
  const broken = (k: number) => tampered != null && k >= tampered
  return (
    <div className="glass p-5">
      <div className={cn('flex items-stretch gap-2 pb-1', wrap ? 'flex-wrap gap-y-3' : 'overflow-x-auto')}>
        {chain.map((r, k) => (
          <div key={r.title} className={cn('flex flex-1 items-center gap-2', wrap ? 'min-w-[30%]' : 'min-w-[200px]')}>
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: k * 0.12 }}
              className="min-w-0 flex-1 rounded-xl border p-3 transition-colors"
              style={{ borderColor: broken(k) ? 'rgba(244,86,107,.55)' : 'rgba(52,211,160,.28)', background: broken(k) ? 'rgba(244,86,107,.06)' : 'rgba(52,211,160,.03)' }}
            >
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-[12.5px] font-medium text-tx">
                  <span className="size-2 rounded-full" style={{ background: r.color }} />
                  {r.title}
                </span>
                {broken(k) ? <Unlink size={13} className="text-critical" /> : <Check size={13} className="text-ok" />}
              </div>
              <div className="mt-2 font-mono text-[10.5px] text-tx-3">
                sha256 <span className={tampered === k ? 'text-critical' : 'text-tx-2'}>{truncHash(tampered === k ? sha256(r.content + '!') : r.art, 6)}</span>
              </div>
              <div className="font-mono text-[10.5px] text-tx-3">
                prev <span className={broken(k) && k > 0 ? 'text-critical' : 'text-tx-2'}>{truncHash(r.prev, 6)}</span>
              </div>
              <button onClick={() => setTampered(tampered === k ? null : k)} className="mt-2.5 w-full rounded-md border border-line py-1 text-[11px] text-tx-3 transition-colors hover:border-critical/50 hover:text-critical">
                {tampered === k ? 'Restore' : 'Tamper with copy'}
              </button>
            </motion.div>
            {k < chain.length - 1 && <Link2 size={15} className={broken(k + 1) ? 'text-critical' : 'text-ok/70'} />}
          </div>
        ))}
      </div>
      <div className="mt-3 flex items-center gap-2 text-[12.5px]" style={{ color: tampered == null ? C.ok : C.critical }}>
        <ScanLine size={14} />
        {tampered == null ? 'All 5 records verify. Chain intact.' : `Record ${tampered + 1} no longer matches its hash, so every later record is untrusted.`}
      </div>
    </div>
  )
}
