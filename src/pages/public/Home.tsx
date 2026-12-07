/* Landing page. The order follows the capstone report: the problem (Fig. 1),
 * the pipeline (Fig. 3), the risk engine (Noisy-OR + fuzzy, Table 6),
 * the agent loop and safety tiers (Table 7), and the evidence chain. */
import { lazy, Suspense, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import {
  ArrowRight, AudioLines, BarChart3, Bot, Building2, Check, ChevronDown, FileText, Fingerprint, FolderSearch, Gauge, GitMerge, Hand, Layers,
  Lightbulb, Link2, ListChecks, Lock, Mail, MousePointerClick, Network, RotateCcw, ScanSearch, ShieldAlert, ShieldCheck, Sparkles, Unlink, UserX, Vault, Workflow, Zap,
} from 'lucide-react'
import { Constellation, toConstellation } from '@/components/viz/Constellation'
import { AgentShowcase, ChainShowcase, DocumentPreview, EmailPreview, EV, FusionShowcase, RISK, SPEC, VoicePreview } from '@/components/home/Showcase'
import { Magnetic, Reveal, SplitText, Tilt } from '@/components/fx/Interactive'
import { buildCampaignGraph } from '@/domain/graph'
import { buildSteps, emptyWorld, runSteps } from '@/domain/world'
import { DEFAULT_SETTINGS } from '@/domain/defaults'
import { fuse } from '@/domain/risk'
import { sha256 } from '@/lib/sha256'
import { useAllRisk, useCampaigns } from '@/store/selectors'
import { useApp } from '@/store/app'
import { C, MOD_COLOR, MOD_LABEL, SEVERITY_COLOR } from '@/lib/theme'
import { cn, formatINR, truncHash } from '@/lib/utils'
import type { DecisionAction, Modality } from '@/domain/types'

const HeroScene = lazy(() => import('@/components/three/HeroScene'))

/* ================================ shared bits ================================ */
function Kicker({ children, color = C.cyan }: { children: ReactNode; color?: string }) {
  return (
    <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[.04] px-3 py-1 text-[11.5px] font-semibold uppercase tracking-[.14em] backdrop-blur" style={{ color }}>
      <span className="size-1.5 rounded-full" style={{ background: color, boxShadow: `0 0 10px ${color}` }} />
      {children}
    </div>
  )
}
function Head({ kicker, title, text, color, center }: { kicker: string; title: ReactNode; text?: ReactNode; color?: string; center?: boolean }) {
  return (
    <Reveal className={cn('mb-10 max-w-[760px]', center && 'mx-auto text-center')}>
      <Kicker color={color}>{kicker}</Kicker>
      <h2 className="font-display text-[32px] font-extrabold leading-[1.08] tracking-[-0.03em] text-tx sm:text-[44px]">{title}</h2>
      {text && <p className="mt-4 text-[16px] leading-relaxed text-tx-2">{text}</p>}
    </Reveal>
  )
}
const ModIcon = ({ m, size = 16 }: { m: Modality; size?: number }) =>
  m === 'voice' ? <AudioLines size={size} /> : m === 'email' ? <Mail size={size} /> : <FileText size={size} />

/* =================================== HERO =================================== */
function Hero() {
  const nav = useNavigate()
  const reduce = useApp((s) => s.settings.reducedMotion)
  return (
    <section className="force-dark relative -mt-[72px] min-h-[100svh] overflow-hidden bg-[#050913]">
      <Suspense fallback={<div className="absolute inset-0 bg-[radial-gradient(circle_at_68%_45%,rgba(34,211,238,.18),transparent_45%)]" />}>
        <HeroScene reduced={reduce} className="inset-x-0 top-0 h-[56svh] lg:inset-y-0 lg:left-[46%] lg:right-0 lg:h-auto" />
      </Suspense>
      {/* readability veil on the text side */}
      <div aria-hidden className="pointer-events-none absolute inset-0 bg-[linear-gradient(90deg,#050913_0%,rgba(5,9,19,.86)_30%,rgba(5,9,19,.2)_58%,transparent_75%)] max-lg:bg-[linear-gradient(180deg,transparent_0%,transparent_32%,rgba(5,9,19,.92)_52%,#050913_100%)]" />
      <div aria-hidden className="grid-floor pointer-events-none absolute inset-x-0 bottom-0 h-[38%] opacity-50" />
      <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-40 bg-gradient-to-b from-transparent to-[var(--canvas)]" />

      <div className="pointer-events-none relative mx-auto flex min-h-[100svh] max-w-[1400px] flex-col justify-end px-5 pb-24 pt-[44svh] lg:justify-center lg:px-8 lg:pb-28 lg:pt-[120px]">
        <div className="pointer-events-auto max-w-[620px]">
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }}>
            <Kicker>Agentic multimodal fraud intelligence</Kicker>
          </motion.div>
          <h1 className="font-display text-[44px] font-extrabold leading-[1.02] tracking-[-0.04em] text-white sm:text-[62px] xl:text-[74px]">
            <SplitText text="Fraud hides across channels." delay={0.1} />
            <br />
            <span className="shine-text">
              <SplitText text="We connect them." delay={0.35} />
            </span>
          </h1>
          <motion.p initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7, delay: 0.6 }} className="mt-6 max-w-[520px] text-[16.5px] leading-relaxed text-[#b4c2d8]">
            One platform that catches cloned voices, phishing emails and forged IDs, links them into a single campaign, prices the risk in rupees, and lets an AI agent respond. A human approves every high-impact action.
          </motion.p>
          <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7, delay: 0.75 }} className="mt-9 flex flex-wrap items-center gap-4">
            <Magnetic>
              <button data-cursor="Go" onClick={() => nav('/detect/voice')} className="btn-aurora group isolate inline-flex h-[52px] items-center gap-2.5 rounded-2xl px-7 text-[15px] font-semibold text-white">
                Open Detection Studio <ArrowRight size={17} className="transition-transform group-hover:translate-x-1" />
              </button>
            </Magnetic>
            <Magnetic strength={0.25}>
              <Link to="/graph" className="glass-xl inline-flex h-[52px] items-center gap-2 !rounded-2xl px-6 text-[14.5px] font-medium text-[#dbe6f7] transition-colors hover:text-white">
                <Network size={17} className="text-cyan" /> See the correlation graph
              </Link>
            </Magnetic>
          </motion.div>
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.1 }} className="mt-8 hidden items-center gap-2 text-[12.5px] text-[#7f8ea8] lg:flex">
            <MousePointerClick size={14} className="text-cyan" /> Move your mouse to tilt the shield · click it to send a pulse
          </motion.div>
        </div>
      </div>

      <motion.a href="#problem" initial={{ opacity: 0 }} animate={{ opacity: 1, y: [0, 6, 0] }} transition={{ opacity: { delay: 1.4 }, y: { repeat: Infinity, duration: 2 } }} className="absolute bottom-7 left-1/2 z-10 grid size-10 -translate-x-1/2 place-items-center rounded-full border border-white/15 bg-white/5 text-[#9fb0c9] backdrop-blur" aria-label="Scroll to the problem section">
        <ChevronDown size={18} />
      </motion.a>
    </section>
  )
}

/* ================================== MARQUEE ================================== */
const TERMS = ['Voice-clone detection', 'Email forensics', 'Document forgery', 'Cross-Modal Correlation Graph', 'Unified Campaign Object', 'Noisy-OR fusion', 'Expected loss in ₹', 'Mamdani fuzzy decisions', 'Plan · Act · Verify', 'Human-in-the-loop', 'SHA-256 chain of custody', 'Genetic-algorithm budget optimiser']
function Marquee() {
  return (
    <div className="relative overflow-hidden border-y border-line py-4 [mask-image:linear-gradient(90deg,transparent,black_12%,black_88%,transparent)]">
      <div className="marquee gap-10">
        {[...TERMS, ...TERMS].map((t, i) => (
          <span key={i} className="flex shrink-0 items-center gap-10 whitespace-nowrap font-display text-[15px] font-semibold text-tx-3">
            {t}
            <Sparkles size={13} className="text-cyan/60" />
          </span>
        ))}
      </div>
    </div>
  )
}

/* ================================= PROBLEM ================================== */
const ALERTS: { m: Modality; title: string; tool: string; band: string; p: number }[] = [
  { m: 'email', title: '“Our bank account has changed”', tool: 'Email filter', band: 'Medium', p: 0.7 },
  { m: 'voice', title: 'Call in the CFO’s cloned voice', tool: 'Call checker', band: 'Medium', p: 0.65 },
  { m: 'document', title: 'Forged ID + new bank form', tool: 'ID checker', band: 'Low', p: 0.6 },
]
function Problem() {
  const [linked, setLinked] = useState(false)
  return (
    <section id="problem" className="relative mx-auto max-w-[1400px] scroll-mt-24 px-5 py-24 lg:px-8">
      <div className="grid items-center gap-12 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
        <div>
          <Head
            kicker="The problem"
            color={C.critical}
            title={
              <>
                Three tools. Three quiet alerts.
                <br />
                <span className="text-gradient-accent">One real fraud.</span>
              </>
            }
            text="A business email compromise starts with a look-alike email, continues with a call in a cloned executive voice, and ends with a forged ID. Each tool sees one step, rates it “medium” or “low”, and nobody notices the campaign. The FBI logged 21,442 BEC complaints in 2024, with about USD 2.77 billion lost."
          />
          <Reveal delay={0.1}>
            <div className="inline-flex rounded-2xl border border-line bg-surface/40 p-1 backdrop-blur" role="tablist" aria-label="View">
              {[
                { v: false, l: 'Siloed tools', i: Unlink },
                { v: true, l: 'CyberShield AI', i: GitMerge },
              ].map((o) => (
                <button key={o.l} role="tab" aria-selected={linked === o.v} onClick={() => setLinked(o.v)} className={cn('relative inline-flex h-11 items-center gap-2 rounded-xl px-5 text-[13.5px] font-semibold transition-colors', linked === o.v ? 'text-tx' : 'text-tx-3 hover:text-tx-2')}>
                  {linked === o.v && <motion.span layoutId="prob-tab" className="absolute inset-0 rounded-xl bg-white/[.07] shadow-[inset_0_1px_0_rgba(255,255,255,.1),0_0_0_1px_rgba(103,232,249,.25)]" transition={{ type: 'spring', stiffness: 420, damping: 34 }} />}
                  <o.i size={15} className="relative" style={{ color: o.v ? C.cyan : C.critical }} />
                  <span className="relative">{o.l}</span>
                </button>
              ))}
            </div>
          </Reveal>
        </div>

        <Reveal delay={0.15}>
          <AttackReplay linked={linked} />
        </Reveal>
      </div>
    </section>
  )
}

/** Animated replay of the BEC campaign: three silo detectors vs one correlated view. Loops; restarts on toggle. */
const THRESH = 0.8
function AttackReplay({ linked }: { linked: boolean }) {
  const reduce = useApp((s) => s.settings.reducedMotion)
  const [step, setStep] = useState(0)
  useEffect(() => {
    setStep(reduce ? 7 : 0)
    if (reduce) return
    const id = setInterval(() => setStep((x) => (x >= 9 ? 0 : x + 1)), 1000)
    return () => clearInterval(id)
  }, [linked, reduce])
  const hit = (i: number) => step >= i + 1
  const fused = linked && step >= 4
  const moving = step >= 5
  const done = step >= 6
  const bad = C.critical
  const good = C.ok
  return (
    <div className="glass-xl spotlight relative overflow-hidden p-5 sm:p-7">
      <div aria-hidden className="pointer-events-none absolute inset-0 bg-[linear-gradient(rgba(148,163,184,.05)_1px,transparent_1px),linear-gradient(90deg,rgba(148,163,184,.05)_1px,transparent_1px)] bg-[size:28px_28px] [mask-image:radial-gradient(ellipse_at_center,black,transparent_75%)]" />
      <div className="relative">
        {/* header */}
        <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-[.14em] text-tx-3">
          <span className="inline-flex items-center gap-2">
            <span className="size-1.5 animate-pulse rounded-full" style={{ background: linked ? C.cyan : bad }} /> Attack replay · {linked ? 'CyberShield AI' : 'siloed tools'}
          </span>
          <button onClick={() => setStep(0)} className="inline-flex items-center gap-1 normal-case tracking-normal text-tx-3 hover:text-tx">
            <RotateCcw size={12} /> Replay
          </button>
        </div>

        {/* timeline */}
        <div className="relative mt-9 h-8">
          <div className="absolute inset-x-[16.6%] top-1/2 h-px -translate-y-1/2 bg-[var(--line-strong)]" />
          <motion.div className="absolute left-[16.6%] top-1/2 h-px -translate-y-1/2" style={{ background: `linear-gradient(90deg, ${bad}, ${bad}aa)` }} animate={{ width: `${Math.min(2, Math.max(0, step - 1)) * 33.3}%` }} transition={{ duration: 0.8, ease: 'easeInOut' }} />
          {ALERTS.map((a, i) => (
            <div key={a.m} className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 text-center" style={{ left: `${16.6 + i * 33.3}%` }}>
              <span className="block rounded-full border px-2 py-0.5 font-mono text-[10px] transition-colors duration-500" style={hit(i) ? { borderColor: `${bad}88`, color: bad, background: `${bad}14` } : { borderColor: 'var(--line-strong)', color: 'var(--tx-3)' }}>
                Day {i + 1}
              </span>
            </div>
          ))}
          <motion.span aria-hidden className="absolute top-1/2 grid size-6 -translate-x-1/2 -translate-y-[170%] place-items-center rounded-full text-white" style={{ background: bad, boxShadow: `0 0 18px ${bad}` }} animate={{ left: `${16.6 + Math.min(2, Math.max(0, step - 1)) * 33.3}%`, opacity: step >= 1 && step <= 3 ? 1 : 0 }} transition={{ duration: 0.8, ease: 'easeInOut' }}>
            <UserX size={12} />
          </motion.span>
        </div>

        {/* silo detectors */}
        <div className="relative mt-3 grid grid-cols-3 gap-2.5 sm:gap-4">
          {ALERTS.map((a, i) => {
            const c = MOD_COLOR[a.m]
            const on = hit(i)
            return (
              <motion.div key={a.m} animate={{ y: on && step === i + 1 ? -6 : 0, scale: on && step === i + 1 ? 1.03 : 1 }} transition={{ type: 'spring', stiffness: 300, damping: 18 }} className="relative overflow-hidden rounded-2xl border bg-[rgba(10,16,30,.6)] p-3 backdrop-blur [html:not(.dark)_&]:bg-white/75 sm:p-3.5" style={{ borderColor: on ? `${c}66` : 'var(--line)', boxShadow: on ? `0 10px 40px -18px ${c}` : undefined }}>
                {on && step === i + 1 && <motion.span aria-hidden className="absolute inset-x-0 h-10" style={{ background: `linear-gradient(180deg, transparent, ${c}30, transparent)` }} initial={{ top: '-30%' }} animate={{ top: '110%' }} transition={{ duration: 0.9, ease: 'easeInOut' }} />}
                <div className="relative flex items-center gap-2">
                  <span className="hidden size-8 shrink-0 place-items-center rounded-lg sm:grid" style={{ background: `${c}1c`, color: c }}>
                    <ModIcon m={a.m} size={15} />
                  </span>
                  <div className="min-w-0">
                    <div className="truncate text-[12px] font-semibold text-tx">{a.tool}</div>
                    <div className="hidden truncate text-[10.5px] text-tx-3 sm:block">{a.title}</div>
                  </div>
                </div>
                {/* meter with the tool's own alert threshold */}
                <div className="relative mt-3 h-2 rounded-full bg-[var(--line)]">
                  <motion.div className="h-full rounded-full" style={{ background: c }} animate={{ width: on ? `${a.p * 100}%` : '0%' }} transition={{ duration: 0.7, ease: 'easeOut' }} />
                  <span className="absolute -top-1 bottom-[-4px] w-0.5 rounded bg-critical/80" style={{ left: `${THRESH * 100}%` }} />
                </div>
                <div className="relative mt-1.5 flex items-center justify-between font-mono text-[10px]">
                  <span style={{ color: on ? c : 'var(--tx-3)' }}>{on ? a.p.toFixed(2) : '—'}</span>
                  <span className="hidden text-tx-3 sm:inline">alert ≥ {THRESH.toFixed(2)}</span>
                </div>
                <AnimatePresence mode="wait">
                  {on && (
                    <motion.div key={String(linked)} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} className="relative mt-2 rounded-md px-1.5 py-1 text-center text-[10.5px] font-semibold" style={linked ? { color: c, background: `${c}18` } : { color: a.band === 'Low' ? C.ok : C.warn, background: `${a.band === 'Low' ? C.ok : C.warn}16` }}>
                      {linked ? 'sent to graph' : `${a.band} · no alert`}
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.div>
            )
          })}
        </div>

        {/* connectors: walls between silos, or flows into one core */}
        <div className="relative h-16 sm:h-20">
          <svg viewBox="0 0 300 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full" aria-hidden>
            {linked
              ? ALERTS.map((a, i) => {
                  const x = 50 + i * 100
                  return (
                    <g key={a.m}>
                      <path d={`M ${x} 0 C ${x} 55, 150 45, 150 100`} fill="none" stroke="var(--line-strong)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
                      <motion.path d={`M ${x} 0 C ${x} 55, 150 45, 150 100`} fill="none" stroke={MOD_COLOR[a.m]} strokeWidth="2.2" vectorEffect="non-scaling-stroke" initial={{ pathLength: 0 }} animate={{ pathLength: fused ? 1 : 0 }} transition={{ duration: 0.6, delay: i * 0.1 }} style={{ filter: `drop-shadow(0 0 4px ${MOD_COLOR[a.m]})` }} />
                    </g>
                  )
                })
              : [100, 200].map((x) => <motion.line key={x} x1={x} x2={x} y1="0" y2="100" stroke={bad} strokeWidth="1.5" strokeDasharray="4 4" vectorEffect="non-scaling-stroke" animate={{ opacity: step >= 4 ? [0.25, 0.9, 0.25] : 0.2 }} transition={{ duration: 1.2, repeat: step >= 4 ? Infinity : 0 }} />)}
          </svg>
          {!linked && step >= 4 && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="absolute inset-0 grid place-items-center">
              <span className="rounded-full border border-critical/30 bg-critical/10 px-3 py-1 text-[11px] font-semibold text-critical backdrop-blur">No shared context · 3 separate low alerts</span>
            </motion.div>
          )}
        </div>

        {/* core + payment rail */}
        <div className="relative grid items-center gap-4">
          <div className="relative mx-auto grid size-[132px] place-items-center">
            {fused && !reduce && <span className="ping-soft absolute inset-0 rounded-full border border-critical/60" />}
            <svg viewBox="0 0 100 100" className="absolute inset-0 -rotate-90" aria-hidden>
              <circle cx="50" cy="50" r="44" fill="none" stroke="var(--line)" strokeWidth="6" />
              <motion.circle cx="50" cy="50" r="44" fill="none" stroke={linked ? bad : 'var(--line-strong)'} strokeWidth="6" strokeLinecap="round" pathLength={1} strokeDasharray="1 1" animate={{ strokeDashoffset: fused ? 1 - 0.86 : 1 }} transition={{ duration: 1, ease: 'easeOut' }} />
              <line x1="50" y1="2" x2="50" y2="12" stroke={bad} strokeWidth="2" transform={`rotate(${THRESH * 360} 50 50)`} />
            </svg>
            <div className="text-center">
              <div className="text-[9px] font-semibold uppercase tracking-[.1em] text-tx-3">{linked ? 'One campaign' : 'No campaign'}</div>
              <div className="num font-display text-[28px] font-extrabold leading-none" style={{ color: fused ? bad : 'var(--tx-3)' }}>
                {fused ? '0.86' : '—'}
              </div>
              <div className="text-[9.5px] text-tx-3">fused P*</div>
            </div>
          </div>

          <div className="relative rounded-2xl border border-line bg-[rgba(10,16,30,.45)] p-3.5 [html:not(.dark)_&]:bg-white/60">
            <div className="flex items-center justify-between text-[11px] text-tx-3">
              <span className="inline-flex items-center gap-1.5"><Building2 size={13} /> Company</span>
              <span className="inline-flex items-center gap-1.5" style={{ color: done && !linked ? bad : undefined }}><UserX size={13} /> Fraudster</span>
            </div>
            <div className="relative mt-3 h-9">
              <div className="absolute inset-x-0 top-1/2 h-px -translate-y-1/2 border-t border-dashed border-[var(--line-strong)]" />
              {linked && (
                <motion.div className="absolute left-[55%] top-0 grid h-full w-1 place-items-center rounded-full" style={{ background: good, boxShadow: `0 0 18px ${good}` }} initial={{ scaleY: 0 }} animate={{ scaleY: fused ? 1 : 0 }} transition={{ duration: 0.4, delay: 0.3 }} />
              )}
              <motion.span className="absolute top-1/2 -translate-y-1/2 whitespace-nowrap rounded-full px-2.5 py-1 font-mono text-[11px] font-bold" style={{ background: done ? (linked ? `${good}22` : `${bad}22`) : 'rgba(250,204,21,.15)', color: done ? (linked ? good : bad) : '#facc15', border: '1px solid currentColor' }} animate={{ left: moving ? (linked ? '30%' : 'calc(100% - 92px)') : '0%' }} transition={{ duration: 1.1, ease: [0.65, 0, 0.35, 1] }}>
                ₹2,50,000
              </motion.span>
            </div>
            <AnimatePresence mode="wait">
              <motion.div key={`${linked}-${done}`} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="mt-2 flex items-start gap-2 text-[12px] leading-snug" style={{ color: done ? (linked ? good : bad) : 'var(--tx-3)' }}>
                {done ? linked ? <ShieldCheck size={15} className="mt-px shrink-0" /> : <ShieldAlert size={15} className="mt-px shrink-0" /> : <Workflow size={15} className="mt-px shrink-0" />}
                {done
                  ? linked
                    ? 'Linked by a shared bank account, phone and 2-day window. Payment held before release.'
                    : 'Every alert stayed under its own threshold. The payment went to the fraudster.'
                  : 'Payment waiting for release…'}
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
      </div>
    </div>
  )
}

/* ================================= PIPELINE ================================= */
const LAYERS = [
  { t: 'Multi-channel inputs', d: 'Phone and VoIP calls, raw emails with headers, identity documents and bank forms arrive through connectors.', c: '#7aa2ff', i: Layers },
  { t: 'Detection modules A · B · C', d: 'A: CNN + LSTM voice-clone detector. B: email intent, header and look-alike domain checks. C: forensic CNN, OCR, MRZ checksums.', c: '#9d7cff', i: ScanSearch },
  { t: 'Cross-Modal Correlation Graph', d: 'Shared names, phones, accounts, domains and IPs link events. Time-decayed edges plus rules and a GNN form one Unified Campaign Object.', c: '#22d3ee', i: Network },
  { t: 'Financial risk quantification', d: 'Noisy-OR fuses the scores into one probability, multiplied by money at risk. A fuzzy engine picks monitor, alert, hold or block.', c: '#f59e57', i: Gauge },
  { t: 'Agentic response loop', d: 'Hypothesise, plan, act and verify, using only approved tools, then re-score the campaign.', c: '#a78bfa', i: Bot },
  { t: 'Investigator console', d: 'One-click approve, modify or reject. Every decision becomes feedback for the models.', c: '#4f8dff', i: Hand },
  { t: 'Chain-of-custody ledger', d: 'Every artefact, score and action gets a SHA-256 fingerprint in a hash-chained, append-only log, ready for court.', c: '#34d3a0', i: Fingerprint },
]
function Pipeline() {
  const [active, setActive] = useState(2)
  const reduce = useApp((s) => s.settings.reducedMotion)
  return (
    <section className="relative mx-auto max-w-[1400px] px-5 py-24 lg:px-8">
      <Head kicker="How it works" title={<>Seven layers. <span className="text-gradient-accent">One pipeline.</span></>} text="Every input goes through the same stack. Hover a layer in the stack or the list to see what it does." center />
      <div className="grid items-center gap-10 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)]">
        {/* isometric 3D stack */}
        <Reveal>
          <div className="relative mx-auto grid h-[560px] w-full max-w-[560px] place-items-center [perspective:1600px]">
            <div className="relative h-[230px] w-[340px] [transform-style:preserve-3d]" style={{ transform: 'rotateX(58deg) rotateZ(-38deg)' }}>
              {LAYERS.map((l, i) => {
                const on = active === i
                const z = (LAYERS.length - 1 - i) * 46 + (on ? 26 : 0)
                return (
                  <motion.button
                    key={l.t}
                    aria-label={l.t}
                    onMouseEnter={() => setActive(i)}
                    onFocus={() => setActive(i)}
                    onClick={() => setActive(i)}
                    className="absolute inset-0 rounded-[22px] border text-left outline-none"
                    animate={{ z, opacity: on ? 1 : 0.78 }}
                    transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 220, damping: 22 }}
                    style={{
                      borderColor: on ? l.c : `${l.c}55`,
                      background: `linear-gradient(135deg, ${l.c}${on ? '40' : '1f'}, rgba(10,16,32,.35))`,
                      boxShadow: on ? `0 0 0 1px ${l.c}, 0 0 60px -6px ${l.c}` : `0 18px 40px -20px rgba(0,0,0,.8)`,
                      backdropFilter: 'blur(6px)',
                    }}
                  >
                    <span className="absolute left-5 top-4 flex items-center gap-2 font-display text-[15px] font-bold" style={{ color: on ? '#fff' : `${l.c}` }}>
                      <l.i size={16} /> {String(i + 1).padStart(2, '0')}
                    </span>
                    <span className="absolute inset-3 rounded-[16px] border border-white/[.06]" />
                  </motion.button>
                )
              })}
            </div>
          </div>
        </Reveal>
        <div className="relative">
          <div aria-hidden className="absolute bottom-4 left-[22px] top-4 w-px bg-line" />
          <motion.div aria-hidden className="absolute left-[22px] top-4 w-px bg-[linear-gradient(#22d3ee,#8b5cf6)]" animate={{ height: `calc(${(active / (LAYERS.length - 1)) * 100}% - ${(active / (LAYERS.length - 1)) * 32}px)` }} transition={{ type: 'spring', stiffness: 160, damping: 24 }} />
          <ol className="space-y-1.5">
            {LAYERS.map((l, i) => {
              const on = active === i
              return (
                <li key={l.t}>
                  <button onMouseEnter={() => setActive(i)} onFocus={() => setActive(i)} onClick={() => setActive(i)} className={cn('relative flex w-full gap-4 rounded-2xl p-3 text-left transition-colors', on ? 'bg-white/[.045]' : 'hover:bg-white/[.025]')}>
                    <span className="relative z-10 grid size-[22px] shrink-0 translate-x-[11px] place-items-center rounded-full border text-[10px] font-bold transition-all" style={{ borderColor: i <= active ? l.c : 'var(--line-strong)', background: i <= active ? l.c : 'var(--canvas)', color: i <= active ? '#06101a' : 'var(--tx-3)', boxShadow: on ? `0 0 16px ${l.c}` : undefined }}>
                      {i < active ? <Check size={12} strokeWidth={3} /> : i + 1}
                    </span>
                    <span className="min-w-0 pl-3">
                      <span className={cn('block text-[15px] font-semibold transition-colors', on ? 'text-tx' : 'text-tx-2')}>{l.t}</span>
                      <motion.span initial={false} animate={{ height: on ? 'auto' : 0, opacity: on ? 1 : 0 }} className="block overflow-hidden text-[13.5px] leading-relaxed text-tx-3">
                        <span className="block pt-1">{l.d}</span>
                      </motion.span>
                    </span>
                  </button>
                </li>
              )
            })}
          </ol>
        </div>
      </div>
    </section>
  )
}

/* ================================== ENGINE ================================== */
const LADDER: { a: DecisionAction; label: string; c: string }[] = [
  { a: 'Monitor', label: 'Monitor', c: C.ok },
  { a: 'Alert Investigator', label: 'Alert', c: C.warn },
  { a: 'Hold Transaction', label: 'Hold', c: C.high },
  { a: 'Block', label: 'Block', c: C.critical },
  { a: 'Hold & Freeze', label: 'Freeze', c: '#ff3b6b' },
]
function Slider({ label, value, onChange, color, min = 0, max = 1, step = 0.01, fmt = (v: number) => v.toFixed(2), icon, off, onToggle }: { label: string; value: number; onChange: (v: number) => void; color: string; min?: number; max?: number; step?: number; fmt?: (v: number) => string; icon?: ReactNode; off?: boolean; onToggle?: () => void }) {
  const pct = ((value - min) / (max - min)) * 100
  return (
    <div className={cn('transition-opacity', off && 'opacity-40')}>
      <div className="mb-2 flex items-center gap-2 text-[13px]">
        {onToggle ? (
          <button onClick={onToggle} role="switch" aria-checked={!off} aria-label={`Include ${label}`} className="relative h-5 w-9 shrink-0 rounded-full transition-colors" style={{ background: off ? 'var(--surface-3)' : color }}>
            <span className={cn('absolute top-0.5 size-4 rounded-full bg-white shadow transition-[left]', off ? 'left-0.5' : 'left-[18px]')} />
          </button>
        ) : null}
        <span className="flex items-center gap-1.5 font-medium text-tx-2" style={{ color: off ? undefined : color }}>
          {icon}
          {label}
        </span>
        <span className="num ml-auto font-mono text-[13px] font-semibold text-tx">{off ? 'missing' : fmt(value)}</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={off}
        aria-label={label}
        onChange={(e) => onChange(Number(e.target.value))}
        className="range h-2 w-full cursor-pointer appearance-none rounded-full"
        style={{ background: `linear-gradient(90deg, ${color} ${pct}%, var(--surface-3) ${pct}%)`, ['--thumb' as string]: color }}
      />
    </div>
  )
}
function RiskGaugeArc({ v, color }: { v: number; color: string }) {
  const R = 78
  const L = Math.PI * R
  return (
    <svg viewBox="0 -4 200 120" className="w-full max-w-[280px] overflow-visible" aria-hidden>
      <defs>
        <linearGradient id="g-arc" x1="0" x2="1">
          <stop offset="0" stopColor="#34d3a0" />
          <stop offset=".5" stopColor="#eccb62" />
          <stop offset="1" stopColor="#f4566b" />
        </linearGradient>
      </defs>
      {Array.from({ length: 21 }, (_, i) => {
        const a = Math.PI * (i / 20)
        const r1 = R + 12
        const r2 = R + (i % 5 === 0 ? 19 : 15)
        return <line key={i} x1={100 - r1 * Math.cos(a)} y1={100 - r1 * Math.sin(a)} x2={100 - r2 * Math.cos(a)} y2={100 - r2 * Math.sin(a)} stroke={i / 20 <= v ? color : 'var(--line-strong)'} strokeWidth={i % 5 === 0 ? 1.6 : 0.9} style={{ transition: 'stroke .4s' }} />
      })}
      <path d={`M 22 100 A ${R} ${R} 0 0 1 178 100`} fill="none" stroke="var(--surface-3)" strokeWidth="12" strokeLinecap="round" />
      <motion.path d={`M 22 100 A ${R} ${R} 0 0 1 178 100`} fill="none" stroke="url(#g-arc)" strokeWidth="12" strokeLinecap="round" strokeDasharray={L} initial={false} animate={{ strokeDashoffset: L * (1 - v) }} transition={{ type: 'spring', stiffness: 90, damping: 18 }} style={{ filter: `drop-shadow(0 0 10px ${color}88)` }} />
      <motion.circle r="7" fill="#fff" initial={false} animate={{ cx: 100 - R * Math.cos(Math.PI * v), cy: 100 - R * Math.sin(Math.PI * v) }} transition={{ type: 'spring', stiffness: 90, damping: 18 }} style={{ filter: `drop-shadow(0 0 8px ${color})` }} />
    </svg>
  )
}
/** Tweens a number toward its target, for counters that glide instead of jump. */
function useTween(target: number, ms = 600) {
  const [v, setV] = useState(target)
  const from = useRef(target)
  useEffect(() => {
    const start = performance.now()
    const a = from.current
    let raf = 0
    const tick = (now: number) => {
      const k = Math.min(1, (now - start) / ms)
      const e = 1 - Math.pow(1 - k, 3)
      const x = a + (target - a) * e
      from.current = x
      setV(x)
      if (k < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [target, ms])
  return v
}

/** Live data-flow diagram of the fusion maths. Particle speed follows each score; switched-off channels go dark. */
function FusionFlow({ p, on, pc, pStar, loss, assessed, color, action, reduce }: { p: Record<Modality, number>; on: Record<Modality, boolean>; pc: number; pStar: number; loss: number; assessed: boolean; color: string; action: string; reduce: boolean }) {
  const mods: Modality[] = ['email', 'voice', 'document']
  const ys = [40, 110, 180]
  const OR = [400, 110]
  const PS = [590, 110]
  const EL = [770, 110]
  const DEC = [930, 110]
  const curve = (y: number) => `M 120 ${y} C 260 ${y}, 270 ${OR[1]}, ${OR[0] - 34} ${OR[1]}`
  const seg = (a: number[], b: number[], ra = 34, rb = 34) => `M ${a[0] + ra} ${a[1]} L ${b[0] - rb} ${b[1]}`
  const downstream = [seg(OR, PS, 34, 40), seg(PS, EL, 40, 40), seg(EL, DEC, 40, 46)]
  const dur = (x: number) => `${(2.4 - 1.7 * x).toFixed(2)}s`
  return (
    <div className="glass-xl spotlight relative mb-5 overflow-hidden p-4 sm:p-6">
      <div className="mb-2 flex items-center justify-between text-[11px] font-semibold uppercase tracking-[.14em] text-tx-3">
        <span>Live fusion pipeline</span>
        <span className="hidden normal-case tracking-normal sm:inline">particle speed = detector score</span>
      </div>
      <div className="-mx-1 overflow-x-auto px-1">
      <svg viewBox="0 -22 1000 272" className="w-full min-w-[620px]" role="img" aria-label="Detector scores flow into Noisy-OR, then the fused probability, expected loss and decision">
        <defs>
          <filter id="ff-glow" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="3" result="b" />
            <feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
          </filter>
        </defs>
        {mods.map((m, i) => {
          const c = MOD_COLOR[m]
          const live = on[m]
          const d = curve(ys[i])
          return (
            <g key={m} opacity={live ? 1 : 0.3}>
              <path d={d} fill="none" stroke={c} strokeOpacity={live ? 0.25 + p[m] * 0.4 : 0.3} strokeWidth={1 + (live ? p[m] * 3 : 0)} strokeDasharray={live ? undefined : '4 6'} />
              {live && !reduce && [0, 1, 2].map((k) => (
                <circle key={k} r={2.5 + p[m] * 2.5} fill={c} filter="url(#ff-glow)">
                  <animateMotion dur={dur(p[m])} begin={`${(k * 2.4) / 3 / (1 + p[m])}s`} repeatCount="indefinite" path={d} />
                </circle>
              ))}
              <circle cx={90} cy={ys[i]} r={12 + (live ? p[m] * 14 : 0)} fill={`${c}22`} stroke={c} strokeWidth="1.5" />
              <circle cx={90} cy={ys[i]} r={5} fill={c} filter="url(#ff-glow)" />
              <text x={90} y={ys[i] + (i === 0 ? -34 : 44)} textAnchor="middle" className="fill-[var(--tx-2)] text-[13px] font-semibold">
                {MOD_LABEL[m]} <tspan className="font-mono" fill={c}>{live ? p[m].toFixed(2) : 'off'}</tspan>
              </text>
            </g>
          )
        })}
        {downstream.map((d, i) => (
          <g key={i}>
            <path d={d} stroke={assessed ? color : 'var(--line-strong)'} strokeOpacity={0.45} strokeWidth="2" />
            {assessed && !reduce && [0, 1].map((k) => (
              <circle key={k} r="3.5" fill={color} filter="url(#ff-glow)">
                <animateMotion dur={dur(pStar)} begin={`${k * 0.6 + i * 0.2}s`} repeatCount="indefinite" path={d} />
              </circle>
            ))}
          </g>
        ))}
        {/* Noisy-OR hexagon */}
        <g transform={`translate(${OR[0]} ${OR[1]})`}>
          <polygon points="0,-34 29,-17 29,17 0,34 -29,17 -29,-17" fill="rgba(34,211,238,.08)" stroke="#22d3ee" strokeWidth="1.5" />
          {!reduce && <polygon points="0,-42 36,-21 36,21 0,42 -36,21 -36,-21" fill="none" stroke="#22d3ee" strokeOpacity=".35" strokeDasharray="3 5" className="ff-spin" />}
          <text y="-2" textAnchor="middle" className="fill-[var(--tx)] text-[12px] font-bold">Noisy-OR</text>
          <text y="15" textAnchor="middle" className="font-mono text-[12px]" fill="#67e8f9">{assessed ? pc.toFixed(3) : '—'}</text>
        </g>
        {[
          { at: PS, t: 'P*', v: assessed ? pStar.toFixed(2) : '—', sub: '+ corroboration' },
          { at: EL, t: 'Exp. loss', v: assessed ? formatINR(loss) : '—', sub: 'P* × asset × (1−CE)' },
        ].map((n) => (
          <g key={n.t} transform={`translate(${n.at[0]} ${n.at[1]})`}>
            <circle r="40" fill={`${color}14`} stroke={assessed ? color : 'var(--line-strong)'} strokeWidth="1.5" />
            <text y="-6" textAnchor="middle" className="fill-[var(--tx-3)] text-[11px] font-semibold">{n.t}</text>
            <text y="11" textAnchor="middle" className={cn('font-mono font-bold', n.t === 'P*' ? 'text-[15px]' : 'text-[11px]')} fill={assessed ? color : 'var(--tx-3)'}>{n.v}</text>
            <text y="56" textAnchor="middle" className="fill-[var(--tx-3)] font-mono text-[10.5px]">{n.sub}</text>
          </g>
        ))}
        <g transform={`translate(${DEC[0]} ${DEC[1]})`}>
          {assessed && !reduce && <circle r="46" fill="none" stroke={color} strokeOpacity=".5" className="ff-ping" />}
          <rect x="-46" y="-24" width="92" height="48" rx="14" fill={`${color}22`} stroke={assessed ? color : 'var(--line-strong)'} strokeWidth="1.5" filter={assessed ? 'url(#ff-glow)' : undefined} />
          <text y="5" textAnchor="middle" className="text-[13px] font-bold" fill={assessed ? color : 'var(--tx-3)'}>{assessed ? action : 'Unassessed'}</text>
          <text y="56" textAnchor="middle" className="fill-[var(--tx-3)] font-mono text-[10.5px]">fuzzy decision</text>
        </g>
      </svg>
      </div>
    </div>
  )
}

const PRESETS: { l: string; p: Record<Modality, number>; on: Record<Modality, boolean> }[] = [
  { l: 'Worked example', p: { email: 0.7, voice: 0.65, document: 0.6 }, on: { email: true, voice: true, document: true } },
  { l: 'Email only', p: { email: 0.7, voice: 0.65, document: 0.6 }, on: { email: true, voice: false, document: false } },
  { l: 'Voice-clone spike', p: { email: 0.45, voice: 0.95, document: 0.6 }, on: { email: true, voice: true, document: false } },
  { l: 'Quiet day', p: { email: 0.15, voice: 0.1, document: 0.12 }, on: { email: true, voice: true, document: true } },
]

function Engine() {
  const [p, setP] = useState<Record<Modality, number>>({ email: 0.7, voice: 0.65, document: 0.6 })
  const [on, setOn] = useState<Record<Modality, boolean>>({ email: true, voice: true, document: true })
  const [asset, setAsset] = useState(250000)
  const [ce, setCe] = useState(0.1)
  const [crit, setCrit] = useState(SPEC.transaction.criticality)
  const r = useMemo(() => {
    const probabilities: Partial<Record<Modality, number>> = {}
    ;(Object.keys(p) as Modality[]).forEach((m) => on[m] && (probabilities[m] = p[m]))
    return fuse({ probabilities, assetValue: asset, controlEffectiveness: ce, criticality: crit, falsePositiveCost: SPEC.transaction.falsePositiveCost }, DEFAULT_SETTINGS)
  }, [p, on, asset, ce, crit])
  const action = r.decision?.action ?? 'Monitor'
  const step = LADDER.find((x) => x.a === action) ?? LADDER[0]
  const reduceMotion = useApp((s) => s.settings.reducedMotion)
  const [preset, setPreset] = useState(0)
  const shownP = useTween(r.pReported)
  const shownLoss = useTween(r.expectedLoss)
  const applyPreset = (i: number) => {
    setPreset(i)
    setP(PRESETS[i].p)
    setOn(PRESETS[i].on)
  }
  const reset = () => {
    setPreset(0)
    setP({ email: 0.7, voice: 0.65, document: 0.6 })
    setOn({ email: true, voice: true, document: true })
    setAsset(250000)
    setCe(0.1)
    setCrit(SPEC.transaction.criticality)
  }
  return (
    <section className="relative mx-auto max-w-[1400px] px-5 py-24 lg:px-8">
      <Head kicker="Try the engine" color={C.high} title={<>Move a slider. <span className="text-gradient-accent">Watch the risk move.</span></>} text="This is the real fusion code from the app: Noisy-OR over the three channels, a corroboration boost when channels agree, the expected loss in rupees, and a Mamdani fuzzy decision. It starts at the report’s worked example." />
      <Reveal>
        <div className="mb-5 flex flex-wrap items-center gap-2">
          <span className="mr-1 text-[12px] text-tx-3">Try a scenario:</span>
          {PRESETS.map((x, i) => (
            <button key={x.l} onClick={() => applyPreset(i)} className={cn('relative h-9 rounded-full border px-4 text-[12.5px] font-semibold transition-colors', preset === i ? 'border-transparent text-tx' : 'border-line text-tx-3 hover:border-line-strong hover:text-tx')}>
              {preset === i && <motion.span layoutId="preset-pill" className="absolute inset-0 rounded-full bg-[linear-gradient(90deg,rgba(34,211,238,.2),rgba(167,139,250,.2))] ring-1 ring-cyan/40" transition={{ type: 'spring', stiffness: 400, damping: 32 }} />}
              <span className="relative">{x.l}</span>
            </button>
          ))}
        </div>
        <FusionFlow p={p} on={on} pc={r.pc} pStar={r.pReported} loss={r.expectedLoss} assessed={r.assessed} color={step.c} action={step.label} reduce={reduceMotion} />
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div className="glass-xl spotlight space-y-6 p-6 sm:p-8">
            <div className="flex items-center justify-between">
              <div className="text-[13px] font-semibold uppercase tracking-[.12em] text-tx-3">Detector scores</div>
              <button onClick={reset} className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[12px] text-tx-3 transition-colors hover:bg-white/5 hover:text-tx">
                <RotateCcw size={13} /> Worked example
              </button>
            </div>
            {(['email', 'voice', 'document'] as Modality[]).map((m) => (
              <Slider key={m} label={`${MOD_LABEL[m]} detector`} icon={<ModIcon m={m} size={14} />} value={p[m]} color={MOD_COLOR[m]} off={!on[m]} onToggle={() => (setPreset(-1), setOn((o) => ({ ...o, [m]: !o[m] })))} onChange={(v) => (setPreset(-1), setP((o) => ({ ...o, [m]: v })))} />
            ))}
            <div className="h-px bg-line" />
            <Slider label="Payment at risk" value={asset} min={10000} max={1000000} step={10000} color={C.cyan} fmt={formatINR} onChange={setAsset} />
            <Slider label="Control effectiveness" value={ce} color={C.ok} fmt={(v) => `${Math.round(v * 100)}%`} onChange={setCe} />
            <Slider label="Asset criticality" value={crit} color={C.violet} onChange={setCrit} />
          </div>

          <div className="glass-xl spotlight flex flex-col p-6 sm:p-8">
            <div className="text-[13px] font-semibold uppercase tracking-[.12em] text-tx-3">Campaign result</div>
            <div className="mt-4 grid items-center gap-6 sm:grid-cols-[auto_1fr]">
              <div className="relative mx-auto w-[240px]">
                <RiskGaugeArc v={r.pReported} color={step.c} />
                <div className="absolute inset-x-0 bottom-0 text-center">
                  <div className="num font-display text-[46px] font-extrabold leading-none tracking-tight text-tx">{r.assessed ? shownP.toFixed(2) : '—'}</div>
                  <div className="text-[12px] text-tx-3">fused probability P*</div>
                </div>
              </div>
              <div className="space-y-3">
                <div className="rounded-2xl border border-line bg-white/[.03] p-4">
                  <div className="text-[12px] text-tx-3">Expected loss</div>
                  <motion.div key={Math.round(r.expectedLoss / 500)} initial={{ opacity: 0.4, y: -4 }} animate={{ opacity: 1, y: 0 }} className="num font-display text-[28px] font-bold tracking-tight" style={{ color: step.c }}>
                    {r.assessed ? formatINR(Math.round(shownLoss)) : '—'}
                  </motion.div>
                  <div className="font-mono text-[11px] text-tx-3">P* × asset × (1 − CE)</div>
                </div>
                <div className="rounded-2xl border border-line bg-white/[.03] p-4">
                  <div className="text-[12px] text-tx-3">Noisy-OR before corroboration</div>
                  <div className="num font-mono text-[17px] font-semibold text-tx">{r.assessed ? r.pc.toFixed(3) : '—'} <span className="text-[12px] text-tx-3">· {r.modalities.length} channel{r.modalities.length === 1 ? '' : 's'}</span></div>
                </div>
              </div>
            </div>
            <div className="mt-6">
              <div className="mb-2.5 text-[12px] text-tx-3">Fuzzy decision</div>
              <div className="grid grid-cols-5 gap-1.5">
                {LADDER.map((l) => {
                  const hit = r.assessed && l.a === action
                  return (
                    <div key={l.a} className="relative">
                      <div className="h-2 rounded-full" style={{ background: hit ? l.c : `${l.c}2a`, boxShadow: hit ? `0 0 16px ${l.c}` : undefined }} />
                      <div className={cn('mt-2 text-center text-[11.5px] font-semibold transition-colors', hit ? '' : 'text-tx-3')} style={hit ? { color: l.c } : undefined}>
                        {l.label}
                      </div>
                    </div>
                  )
                })}
              </div>
              <AnimatePresence mode="wait">
                <motion.div key={action + r.assessed} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="mt-4 rounded-xl border px-4 py-3 text-[13px] leading-relaxed text-tx-2" style={{ borderColor: `${step.c}44`, background: `${step.c}0d` }}>
                  {!r.assessed ? 'No channel is switched on, so the campaign stays unassessed. Missing evidence is never guessed.' : <><b className="text-tx">{action}.</b> {r.decision?.firedRules[0]?.rule}</>}
                </motion.div>
              </AnimatePresence>
            </div>
          </div>
        </div>
      </Reveal>
    </section>
  )
}

/* =============================== AGENT + TIERS =============================== */
const LOOP = [
  { t: 'Hypothesise', d: 'Ranks explanations: vendor-impersonation BEC vs a genuine bank update.', i: Lightbulb, c: '#a78bfa' },
  { t: 'Plan', d: 'Builds an ordered plan from the approved tool catalogue only.', i: ListChecks, c: '#60a5fa' },
  { t: 'Act', d: 'Prepares the forensic pack, quarantines emails, holds the payment.', i: Zap, c: '#22d3ee' },
  { t: 'Verify', d: 'Checks each action took effect, re-scores, closes or escalates.', i: ShieldCheck, c: '#34d3a0' },
]
const LAP_MS = 9600
/** Point on the loop circle (viewBox 0–100), angle 0 = top, clockwise. */
const onLoop = (frac: number, r = 40) => {
  const a = frac * Math.PI * 2 - Math.PI / 2
  return [50 + Math.cos(a) * r, 50 + Math.sin(a) * r] as const
}

function Agent() {
  const [p, setP] = useState(0) // 0..1 position of the comet around the loop
  const [lap, setLap] = useState(1)
  const [hover, setHover] = useState(false)
  const [approved, setApproved] = useState(false)
  const reduce = useApp((s) => s.settings.reducedMotion)
  const pRef = useRef(0)
  useEffect(() => {
    if (reduce) return
    let raf = 0
    let last = performance.now()
    const tick = (now: number) => {
      const dt = Math.max(0, now - last)
      last = now
      if (!hover) {
        const next = pRef.current + dt / LAP_MS
        if (next >= 1) setLap((l) => l + 1)
        pRef.current = next % 1
        setP(pRef.current)
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [hover, reduce])
  // a stage lights up when the comet reaches its node and stays lit until the next one
  const k = Math.max(0, Math.min(3, Math.floor(p * 4)))
  const jump = (i: number) => {
    pRef.current = i / 4 + 0.002
    setP(pRef.current)
  }
  const [cx, cy] = onLoop(p)
  const stage = LOOP[k]
  const acting = k === 2
  const tail = 0.22 // length of the glowing trail, as a fraction of the loop

  return (
    <section className="relative mx-auto max-w-[1400px] px-5 py-24 lg:px-8">
      <Head kicker="Agentic response" color={C.agent} title={<>An agent that acts. <span className="text-gradient-accent">A human who decides.</span></>} text="The agent runs a Plan, Act, Verify loop. Reversible steps can run by themselves. Anything high-impact waits for one click from an investigator." />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Reveal>
          <div className="glass-xl spotlight relative overflow-hidden p-6 sm:p-8" onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}>
            {/* ambient colour that follows the active stage */}
            <motion.div aria-hidden className="pointer-events-none absolute inset-0" animate={{ background: `radial-gradient(60% 55% at 50% 50%, ${stage.c}22, transparent 70%)` }} transition={{ duration: 0.8 }} />
            <div className="relative mx-auto aspect-square w-full max-w-[440px]">
              <svg viewBox="0 0 100 100" className="absolute inset-0 h-full w-full overflow-visible" aria-hidden>
                <defs>
                  <linearGradient id="trailg" gradientUnits="userSpaceOnUse" x1={onLoop((p - tail + 1) % 1)[0]} y1={onLoop((p - tail + 1) % 1)[1]} x2={cx} y2={cy}>
                    <stop offset="0" stopColor={stage.c} stopOpacity="0" />
                    <stop offset="1" stopColor={stage.c} stopOpacity="1" />
                  </linearGradient>
                  <filter id="glow" x="-50%" y="-50%" width="200%" height="200%">
                    <feGaussianBlur stdDeviation="1.4" result="b" />
                    <feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
                  </filter>
                </defs>
                {/* slowly rotating tick ring */}
                <motion.g animate={reduce ? undefined : { rotate: 360 }} transition={{ duration: 80, repeat: Infinity, ease: 'linear' }} style={{ transformOrigin: '50px 50px' }}>
                  {Array.from({ length: 72 }, (_, i) => {
                    const a = (i / 72) * Math.PI * 2
                    const long = i % 6 === 0
                    return <line key={i} x1={50 + Math.cos(a) * 47} y1={50 + Math.sin(a) * 47} x2={50 + Math.cos(a) * (long ? 45 : 46)} y2={50 + Math.sin(a) * (long ? 45 : 46)} stroke="var(--line-strong)" strokeWidth={long ? 0.35 : 0.2} />
                  })}
                </motion.g>
                {/* base track */}
                <circle cx="50" cy="50" r="40" fill="none" stroke="var(--line-strong)" strokeWidth=".35" strokeDasharray="0.8 1.6" />
                {/* completed portion of this lap */}
                <circle cx="50" cy="50" r="40" fill="none" stroke={stage.c} strokeOpacity=".18" strokeWidth=".6" pathLength={1} strokeDasharray={`${p} 1`} transform="rotate(-90 50 50)" />
                {/* glowing trail behind the comet */}
                <circle cx="50" cy="50" r="40" fill="none" stroke="url(#trailg)" strokeWidth="1.4" strokeLinecap="round" pathLength={1} strokeDasharray={`${tail} ${1 - tail}`} strokeDashoffset={-(p - tail)} transform="rotate(-90 50 50)" filter="url(#glow)" />
                {/* comet head */}
                <circle cx={cx} cy={cy} r="1.7" fill="#fff" filter="url(#glow)" />
                <circle cx={cx} cy={cy} r="3.2" fill={stage.c} opacity=".25" />
                {/* spokes from the core to each stage, lit when active */}
                {LOOP.map((s, i) => {
                  const [x, y] = onLoop(i / 4, 40)
                  const [x0, y0] = onLoop(i / 4, 17)
                  return <line key={s.t} x1={x0} y1={y0} x2={x} y2={y} stroke={s.c} strokeWidth={k === i ? 0.5 : 0.25} strokeOpacity={k === i ? 0.8 : 0.15} strokeDasharray="1 1.2" className={k === i ? 'loop-flow' : undefined} />
                })}
              </svg>

              {/* core */}
              <div className="absolute inset-[30%] grid place-items-center">
                {!reduce && [0, 1, 2].map((r) => (
                  <motion.span key={r} aria-hidden className="absolute inset-0 rounded-full border" style={{ borderColor: `${stage.c}55` }} animate={{ scale: [1, 1.55], opacity: [0.6, 0] }} transition={{ duration: 3, repeat: Infinity, delay: r, ease: 'easeOut' }} />
                ))}
                <motion.span aria-hidden className="absolute inset-[6%] rounded-full border border-dashed" style={{ borderColor: `${stage.c}66` }} animate={reduce ? undefined : { rotate: -360 }} transition={{ duration: 24, repeat: Infinity, ease: 'linear' }} />
                <div className="relative grid size-full place-items-center rounded-full border bg-[rgba(8,13,26,.85)] text-center backdrop-blur [html:not(.dark)_&]:bg-white/90" style={{ borderColor: `${stage.c}55`, boxShadow: `0 0 50px -10px ${stage.c}` }}>
                  <div className="px-4">
                    <AnimatePresence mode="wait">
                      <motion.div key={k} initial={{ opacity: 0, scale: 0.85 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }} transition={{ duration: 0.25 }}>
                        <stage.i size={26} className="mx-auto" style={{ color: stage.c }} />
                        <div className="mt-1.5 font-display text-[15px] font-bold text-tx">{stage.t}</div>
                        <p className="mx-auto mt-1 max-w-[170px] text-[11px] leading-snug text-tx-3">{stage.d}</p>
                      </motion.div>
                    </AnimatePresence>
                  </div>
                </div>
              </div>

              {/* stage nodes */}
              {LOOP.map((s, i) => {
                const [x, y] = onLoop(i / 4, 40)
                const on = k === i
                const done = i < k
                return (
                  <button key={s.t} onMouseEnter={() => jump(i)} onFocus={() => jump(i)} onClick={() => jump(i)} className="absolute -translate-x-1/2 -translate-y-1/2" style={{ left: `${x}%`, top: `${y}%` }} aria-label={s.t}>
                    <motion.span animate={{ scale: on ? 1.12 : 1 }} className={cn('flex items-center gap-2 rounded-full border py-1.5 pl-1.5 pr-3.5 text-[12.5px] font-semibold backdrop-blur transition-colors', on ? 'text-tx' : 'text-tx-3 hover:text-tx')} style={{ borderColor: on ? s.c : 'var(--line-strong)', background: on ? `${s.c}26` : 'rgba(10,16,30,.75)', boxShadow: on ? `0 0 28px -4px ${s.c}` : undefined }}>
                      <span className="grid size-6 place-items-center rounded-full" style={{ background: on || done ? `${s.c}33` : 'transparent', color: on || done ? s.c : undefined }}>
                        {done ? <Check size={12} /> : <s.i size={12} />}
                      </span>
                      {s.t}
                    </motion.span>
                  </button>
                )
              })}
            </div>
            <div className="relative mt-4 flex items-center justify-between text-[11.5px] text-tx-3">
              <span className="inline-flex items-center gap-1.5">
                <span className="size-1.5 animate-pulse rounded-full" style={{ background: stage.c }} /> {hover ? 'Paused · hover a stage' : 'Running'}
              </span>
              <span className="font-mono">loop {lap} · illustrative walkthrough</span>
            </div>
          </div>
        </Reveal>
        <div className="grid content-center gap-4">
          {[
            { tier: 'Tier 0', kind: 'Read-only', ex: 'Forensic package, incident report', run: 'Runs automatically', c: C.ok, i: ScanSearch },
            { tier: 'Tier 1', kind: 'Reversible', ex: 'Quarantine emails, flag or hold a payment', run: 'Automatic above 0.75 confidence', c: C.warn, i: Workflow },
            { tier: 'Tier 2', kind: 'High impact', ex: 'Freeze account, permanent block', run: approved ? 'Approved by investigator' : 'Waiting for investigator approval', c: C.critical, i: Lock },
          ].map((t, i) => {
            const running = acting && i < 2
            const waiting = i === 2 && !approved
            return (
              <Reveal key={t.tier} delay={i * 0.08}>
                <Tilt className={cn('glass-xl spotlight relative overflow-hidden p-5 transition-shadow duration-500', waiting && 'tier-wait')} max={5}>
                  {running && (
                    <motion.span aria-hidden className="absolute inset-y-0 left-0 w-1/3" style={{ background: `linear-gradient(90deg, transparent, ${t.c}22, transparent)` }} initial={{ x: '-100%' }} animate={{ x: '320%' }} transition={{ duration: 1.4, repeat: Infinity, ease: 'easeInOut' }} />
                  )}
                  <div className="relative flex items-start gap-4">
                    <span className="relative grid size-11 shrink-0 place-items-center rounded-2xl" style={{ background: `${t.c}1a`, color: t.c }}>
                      <t.i size={19} />
                      {(running || waiting) && <span className="absolute -right-0.5 -top-0.5 size-2.5 animate-ping rounded-full" style={{ background: t.c }} />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-display text-[16px] font-bold text-tx">{t.tier}</span>
                        <span className="rounded-full px-2 py-0.5 text-[11px] font-semibold" style={{ color: t.c, background: `${t.c}18` }}>
                          {t.kind}
                        </span>
                        <AnimatePresence>
                          {running && (
                            <motion.span initial={{ opacity: 0, x: -4 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} className="text-[11px] font-medium" style={{ color: t.c }}>
                              executing…
                            </motion.span>
                          )}
                        </AnimatePresence>
                      </div>
                      <div className="mt-1 text-[13.5px] text-tx-2">{t.ex}</div>
                      <div className="mt-0.5 text-[12px] text-tx-3">{t.run}</div>
                      {i < 2 && (
                        <div className="mt-2.5 h-1 overflow-hidden rounded-full bg-[var(--line)]">
                          <motion.div className="h-full rounded-full" style={{ background: t.c }} animate={{ width: k > 2 || (k === 2 && p > 0.5 + i * 0.05) ? '100%' : k === 2 ? '55%' : '0%' }} transition={{ duration: 0.8 }} />
                        </div>
                      )}
                    </div>
                    {i === 2 && (
                      <button onClick={() => setApproved((a) => !a)} data-cursor={approved ? 'Undo' : 'Approve'} className={cn('relative inline-flex h-10 shrink-0 items-center gap-1.5 overflow-hidden rounded-xl px-4 text-[13px] font-semibold transition-colors', approved ? 'bg-ok/15 text-ok ring-1 ring-ok/40' : 'bg-critical text-white shadow-[0_8px_24px_-8px_#f4566b] hover:brightness-110')}>
                        <AnimatePresence mode="wait" initial={false}>
                          <motion.span key={String(approved)} initial={{ y: 14, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -14, opacity: 0 }} className="inline-flex items-center gap-1.5">
                            {approved ? <><Check size={15} /> Approved</> : <>Approve freeze</>}
                          </motion.span>
                        </AnimatePresence>
                      </button>
                    )}
                  </div>
                  {i === 2 && (
                    <AnimatePresence>
                      {approved && (
                        <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="relative overflow-hidden">
                          <div className="mt-4 flex items-center gap-2 rounded-xl border border-ok/25 bg-ok/[.06] px-3 py-2.5 font-mono text-[11.5px] text-tx-2">
                            <Fingerprint size={14} className="shrink-0 text-ok" /> Approval recorded in the ledger · {truncHash(sha256('approve:CAM-024:freeze'), 10)}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  )}
                </Tilt>
              </Reveal>
            )
          })}
        </div>
      </div>
    </section>
  )
}

/* ================================ CHAIN DEMO ================================ */
const RECORDS = ['email artefact · invoice-update.eml', 'voice artefact · cfo-call.wav', 'document artefact · id-scan.png', 'scores · email 0.70 voice 0.65 doc 0.60', 'action · hold payment TXN-8841']
/** Shows hex noise for a moment whenever the value changes, then settles on it. */
function Scramble({ text, className, style }: { text: string; className?: string; style?: CSSProperties }) {
  const [shown, setShown] = useState(text)
  const first = useRef(true)
  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    let n = 0
    const hex = '0123456789abcdef'
    const id = setInterval(() => {
      n++
      if (n > 10) {
        clearInterval(id)
        setShown(text)
        return
      }
      setShown(text.split('').map((ch, i) => (ch === '…' || i < n - 2 ? ch : hex[(Math.random() * 16) | 0])).join(''))
    }, 45)
    return () => clearInterval(id)
  }, [text])
  return <span className={className} style={style}>{shown}</span>
}

/** Link between two blocks: hash packets flow along it; when broken it snaps apart. */
function ChainLink({ state, reduce }: { state: 'idle' | 'ok' | 'broken'; reduce: boolean }) {
  const c = state === 'broken' ? C.critical : state === 'ok' ? C.ok : '#22d3ee'
  return (
    <div className="relative flex h-10 w-12 shrink-0 items-center justify-center" aria-hidden>
      {state === 'broken' ? (
        <motion.div initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1, x: reduce ? 0 : [0, -2, 2, -1, 0] }} transition={{ duration: 0.4 }} className="flex items-center gap-2">
          <span className="h-0.5 w-3 rounded bg-critical" />
          <Unlink size={16} className="text-critical drop-shadow-[0_0_6px_#f4566b]" />
          <span className="h-0.5 w-3 rounded bg-critical" />
        </motion.div>
      ) : (
        <>
          <span className="absolute inset-x-0 top-1/2 h-0.5 -translate-y-1/2 rounded" style={{ background: `linear-gradient(90deg, ${c}55, ${c})` }} />
          {!reduce && [0, 1, 2].map((k) => <span key={k} className="chain-packet absolute top-1/2 size-1.5 -translate-y-1/2 rounded-full" style={{ background: c, boxShadow: `0 0 8px ${c}`, animationDelay: `${k * 0.45}s` }} />)}
          <span className="relative grid size-6 place-items-center rounded-full border bg-[var(--bg)]" style={{ borderColor: `${c}88`, color: c }}>
            <Link2 size={12} />
          </span>
        </>
      )}
    </div>
  )
}

/** What each record looks like after someone quietly edits it. */
const EDITS = ['email artefact · invoice-update-v2.eml', 'voice artefact · cfo-call-clean.wav', 'document artefact · id-scan-EDITED.png', 'scores · email 0.10 voice 0.65 doc 0.60', 'action · release payment TXN-8841']
function Chain() {
  const reduce = useApp((s) => s.settings.reducedMotion)
  const original = useMemo(() => {
    let prev = '0'.repeat(64)
    return RECORDS.map((d, i) => {
      const h = sha256(`${i}|${prev}|${d}`)
      const r = { d, prev, h }
      prev = h
      return r
    })
  }, [])
  const [tamperAt, setTamperAt] = useState<number | null>(null)
  const [checked, setChecked] = useState(-1)
  const [running, setRunning] = useState(false)
  const timer = useRef<ReturnType<typeof setInterval> | null>(null)
  useEffect(() => () => void (timer.current && clearInterval(timer.current)), [])
  const data = RECORDS.map((d, i) => (tamperAt === i ? EDITS[i] : d))
  const ok = data.map((d, i) => sha256(`${i}|${original[i].prev}|${d}`) === original[i].h)
  const firstBad = ok.indexOf(false)
  const tampered = firstBad !== -1
  const toggleTamper = (i: number) => {
    if (running) return
    setTamperAt((t) => (t === i ? null : i))
    setChecked(-1)
  }
  const verify = () => {
    if (timer.current) clearInterval(timer.current)
    setRunning(true)
    setChecked(-1)
    let i = 0
    timer.current = setInterval(() => {
      setChecked(i)
      if (i >= RECORDS.length - 1 || (firstBad !== -1 && i >= firstBad)) {
        clearInterval(timer.current!)
        setRunning(false)
      }
      i++
    }, 520)
  }
  const verdictDone = checked >= 0 && !running
  return (
    <section className="relative mx-auto max-w-[1400px] px-5 py-24 lg:px-8">
      <Head kicker="Chain of custody" color={C.ok} title={<>Change one byte. <span className="text-gradient-accent">The chain notices.</span></>} text="Each record stores its own SHA-256 fingerprint and the fingerprint of the record before it. These hashes are computed live in your browser. Click any record to tamper with it, then verify." center />
      <Reveal>
        <div className="glass-xl spotlight relative overflow-hidden p-6 sm:p-8">
          <div aria-hidden className="pointer-events-none absolute inset-0 opacity-60 [background:radial-gradient(600px_200px_at_50%_0%,rgba(52,211,160,.12),transparent)]" />
          {/* ledger status strip */}
          <div className="relative mb-5 flex flex-wrap items-center gap-x-5 gap-y-2 font-mono text-[11px] text-tx-3">
            <span className="inline-flex items-center gap-1.5">
              <span className="size-1.5 animate-pulse rounded-full" style={{ background: verdictDone ? (tampered ? C.critical : C.ok) : '#22d3ee' }} />
              ledger · append-only · SHA-256
            </span>
            <span>genesis {truncHash(original[0].prev, 4)}</span>
            <span>head <Scramble text={truncHash(sha256(`${RECORDS.length - 1}|${original[RECORDS.length - 1].prev}|${data[RECORDS.length - 1]}`), 6)} className="text-cyan" /></span>
            <span className="ml-auto">{RECORDS.length} blocks</span>
          </div>

          <div className="relative -mx-2 flex items-center overflow-x-auto px-2 pb-3 pt-2 xl:justify-center">
            {original.map((r, i) => {
              const bad = tampered && i >= firstBad
              const seen = checked >= i
              const scanning = running && checked === i
              const color = !seen ? 'var(--line-strong)' : bad ? C.critical : C.ok
              const isEdited = tamperAt === i
              const linkState: 'idle' | 'ok' | 'broken' = checked > i ? (tampered && i + 1 >= firstBad ? 'broken' : 'ok') : tampered && i + 1 === firstBad && verdictDone ? 'broken' : 'idle'
              return (
                <div key={i} className="flex shrink-0 items-center">
                  <motion.div animate={reduce || running ? { y: 0 } : { y: [0, -5, 0] }} transition={reduce || running ? { duration: 0.2 } : { duration: 3.2, repeat: Infinity, ease: 'easeInOut', delay: i * 0.25 }}>
                    <motion.button
                      type="button"
                      onClick={() => toggleTamper(i)}
                      whileHover={{ y: -4, scale: 1.02 }}
                      whileTap={{ scale: 0.98 }}
                      animate={seen && bad && !reduce ? { x: [0, -5, 5, -3, 3, 0] } : { x: 0 }}
                      transition={{ duration: 0.45 }}
                      title={isEdited ? 'Click to restore this record' : 'Click to tamper with this record'}
                      className="group relative block w-[200px] overflow-hidden rounded-2xl border bg-[rgba(10,16,30,.55)] p-4 text-left transition-colors [html:not(.dark)_&]:bg-white/70"
                      style={{ borderColor: isEdited && !seen ? `${C.critical}88` : color, boxShadow: seen ? `0 0 34px -10px ${color}` : undefined }}
                    >
                      {scanning && <motion.span aria-hidden className="absolute inset-y-0 w-16" style={{ background: 'linear-gradient(90deg, transparent, rgba(103,232,249,.35), transparent)' }} initial={{ left: '-30%' }} animate={{ left: '110%' }} transition={{ duration: 0.5, ease: 'linear' }} />}
                      <span aria-hidden className="absolute right-0 top-0 h-full w-1" style={{ background: seen ? color : isEdited ? C.critical : 'transparent' }} />
                      <div className="relative flex items-center justify-between text-[11px] font-semibold uppercase tracking-[.1em] text-tx-3">
                        <span>Block #{i + 1}</span>
                        <AnimatePresence mode="wait">
                          {seen ? (
                            <motion.span key="v" initial={{ scale: 0, rotate: -90 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 400, damping: 15 }}>
                              {bad ? <ShieldAlert size={15} className="text-critical" /> : <ShieldCheck size={15} className="text-ok" />}
                            </motion.span>
                          ) : (
                            <span key="h" className="text-[10px] normal-case tracking-normal text-tx-3 opacity-0 transition-opacity group-hover:opacity-100">
                              {isEdited ? 'restore' : 'tamper'}
                            </span>
                          )}
                        </AnimatePresence>
                      </div>
                      <div className={cn('relative mt-2 min-h-[36px] text-[12.5px] leading-snug transition-colors', isEdited ? 'text-critical' : 'text-tx')}>{data[i]}</div>
                      <div className="relative mt-3 space-y-1 rounded-lg bg-black/20 p-2 font-mono text-[10.5px] [html:not(.dark)_&]:bg-black/5">
                        <div className="text-tx-3">
                          prev <span className="text-tx-2">{truncHash(r.prev, 6)}</span>
                        </div>
                        <div className="text-tx-3">
                          hash <Scramble text={truncHash(sha256(`${i}|${r.prev}|${data[i]}`), 6)} style={{ color: isEdited ? C.critical : C.cyan }} />
                        </div>
                      </div>
                    </motion.button>
                  </motion.div>
                  {i < original.length - 1 && <ChainLink state={linkState} reduce={reduce} />}
                </div>
              )
            })}
          </div>

          <div className="relative mt-5 flex flex-wrap items-center gap-3">
            <Magnetic strength={0.2}>
              <button onClick={verify} disabled={running} className="btn-aurora isolate inline-flex h-11 items-center gap-2 rounded-xl px-5 text-[13.5px] font-semibold text-white disabled:opacity-60">
                <ShieldCheck size={16} /> {running ? 'Verifying…' : 'Verify chain'}
              </button>
            </Magnetic>
            <button onClick={() => toggleTamper(tamperAt ?? 2)} className={cn('inline-flex h-11 items-center gap-2 rounded-xl border px-5 text-[13.5px] font-semibold transition-colors', tamperAt !== null ? 'border-ok/40 text-ok hover:bg-ok/10' : 'border-critical/40 text-critical hover:bg-critical/10')}>
              {tamperAt !== null ? <><RotateCcw size={15} /> Restore block #{tamperAt + 1}</> : <><Unlink size={15} /> Tamper with block #3</>}
            </button>
            {/* verification progress */}
            <div className="flex items-center gap-1.5" aria-hidden>
              {RECORDS.map((_, i) => (
                <span key={i} className="h-1.5 w-6 rounded-full transition-colors duration-300" style={{ background: checked >= i ? (tampered && i >= firstBad ? C.critical : C.ok) : 'var(--line-strong)' }} />
              ))}
            </div>
            <AnimatePresence mode="wait">
              {verdictDone && (
                <motion.span key={String(tampered) + firstBad} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} className={cn('text-[13.5px] font-semibold', tampered ? 'text-critical' : 'text-ok')}>
                  {tampered ? `Broken at block #${firstBad + 1}. The edit is detected.` : `All ${RECORDS.length} blocks verified. Chain intact.`}
                </motion.span>
              )}
            </AnimatePresence>
          </div>
        </div>
      </Reveal>
    </section>
  )
}

/* ============================ FEATURE EXPLORER ============================ */
const FEATURES = [
  { k: 'detect', label: 'Detection Studio', to: '/detect/voice', icon: ScanSearch, color: C.cyan, line: 'Waveforms, highlighted emails, tamper heatmaps.' },
  { k: 'cases', label: 'Investigations', to: '/investigations', icon: FolderSearch, color: C.info, line: 'Every case, its evidence and its risk in one table.' },
  { k: 'graph', label: 'Correlation Graph', to: '/graph', icon: Network, color: C.cyan, line: 'Drag, expand and explain every connection.' },
  { k: 'risk', label: 'Risk Intelligence', to: '/risk/assessment', icon: Gauge, color: C.high, line: 'Fused probability, expected loss, what-if.' },
  { k: 'agent', label: 'AI Response', to: '/response', icon: Bot, color: C.agent, line: 'Watch the agent act. Approve what matters.' },
  { k: 'vault', label: 'Evidence Vault', to: '/evidence', icon: Vault, color: C.ok, line: 'Hash-chained custody, verified on demand.' },
  { k: 'reports', label: 'Reports & Analytics', to: '/reports', icon: BarChart3, color: C.violet, line: 'Detections, risk and agent outcomes over time.' },
] as const
type FK = (typeof FEATURES)[number]['k']

function DetectPreview() {
  const [m, setM] = useState<Modality>('voice')
  useEffect(() => {
    const id = setInterval(() => setM((x) => (x === 'voice' ? 'email' : x === 'email' ? 'document' : 'voice')), 5000)
    return () => clearInterval(id)
  }, [])
  return (
    <div className="flex h-full flex-col gap-3">
      <div className="flex gap-1">
        {(['voice', 'email', 'document'] as Modality[]).map((x) => (
          <button key={x} onClick={() => setM(x)} className={cn('h-7 rounded-lg px-3 text-[11.5px] font-medium', m === x ? 'text-tx' : 'text-tx-3')} style={m === x ? { background: `${MOD_COLOR[x]}1f`, color: MOD_COLOR[x] } : undefined}>
            {MOD_LABEL[x]}
          </button>
        ))}
        <span className="ml-auto self-center text-[11px] text-tx-3">Sample · {Math.round((EV[m].detection.probability ?? 0) * 100)}% risk</span>
      </div>
      <div className="min-h-0 flex-1">{m === 'voice' ? <VoicePreview active /> : m === 'email' ? <EmailPreview /> : <DocumentPreview active />}</div>
    </div>
  )
}
function CasesPreview() {
  const campaigns = useCampaigns()
  const risk = useAllRisk()
  return (
    <div className="overflow-hidden rounded-xl border border-line">
      <div className="grid grid-cols-[90px_1fr_80px_90px] gap-3 border-b border-line bg-surface-2/50 px-4 py-2.5 text-[11px] text-tx-3">
        <span>ID</span>
        <span>Investigation</span>
        <span className="text-right">P*</span>
        <span className="text-right">Exp. loss</span>
      </div>
      {campaigns.slice(0, 5).map((c, i) => {
        const r = risk[c.id]
        return (
          <motion.div key={c.id} initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.06 }} className="grid grid-cols-[90px_1fr_80px_90px] items-center gap-3 border-b border-line px-4 py-3 text-[12.5px] last:border-0">
            <span className="font-mono text-[11.5px] text-cyan">{c.id}</span>
            <span className="truncate text-tx">{c.name}</span>
            <span className="num text-right font-mono" style={{ color: SEVERITY_COLOR[r?.severity ?? 'unassessed'] }}>{r?.assessed ? r.pReported.toFixed(2) : '—'}</span>
            <span className="num text-right font-mono text-tx-2">{r?.assessed ? formatINR(r.expectedLoss) : '—'}</span>
          </motion.div>
        )
      })}
      {campaigns.length === 0 && <div className="px-4 py-6 text-center text-[12.5px] text-tx-3">No investigations yet. Create one or try a sample.</div>}
    </div>
  )
}
function GraphPreview() {
  const data = useMemo(() => {
    const w = runSteps(emptyWorld(), buildSteps(SPEC), DEFAULT_SETTINGS)
    const c = w.campaigns[SPEC.campaignId]
    return c ? toConstellation(buildCampaignGraph(c, Object.values(w.events), Object.values(w.entities), DEFAULT_SETTINGS.tauHours), 7) : null
  }, [])
  return <div className="relative mx-auto aspect-[4/3] h-full max-h-[340px]">{data && <Constellation data={data} stage={4} pStar={RISK.pReported} riskLabel="fraud" />}</div>
}
function ReportsPreview() {
  const rows = (['email', 'voice', 'document'] as Modality[]).map((m) => ({ m, p: EV[m].detection.probability ?? 0 }))
  return (
    <div className="flex h-full flex-col justify-center gap-4 px-2">
      <div className="text-[12px] text-tx-3">Detection probability by channel · sample case</div>
      {rows.map((r, i) => (
        <div key={r.m} className="flex items-center gap-3">
          <span className="w-20 text-[12.5px] text-tx-2">{MOD_LABEL[r.m]}</span>
          <div className="h-7 flex-1 overflow-hidden rounded-lg bg-surface-3/60">
            <motion.div initial={{ width: 0 }} animate={{ width: `${r.p * 100}%` }} transition={{ duration: 0.9, delay: i * 0.12 }} className="h-full rounded-lg" style={{ background: `linear-gradient(90deg, ${MOD_COLOR[r.m]}55, ${MOD_COLOR[r.m]})` }} />
          </div>
          <span className="num w-12 text-right font-mono text-[12.5px] text-tx">{r.p.toFixed(2)}</span>
        </div>
      ))}
      <div className="flex items-center gap-3">
        <span className="w-20 text-[12.5px] font-semibold text-cyan">Fused P*</span>
        <div className="h-7 flex-1 overflow-hidden rounded-lg bg-surface-3/60">
          <motion.div initial={{ width: 0 }} animate={{ width: `${RISK.pReported * 100}%` }} transition={{ duration: 1, delay: 0.45 }} className="h-full rounded-lg bg-[linear-gradient(90deg,#22d3ee55,#22d3ee,#8b5cf6)]" />
        </div>
        <span className="num w-12 text-right font-mono text-[12.5px] text-tx">{RISK.pReported.toFixed(2)}</span>
      </div>
    </div>
  )
}
const PREVIEW: Record<FK, () => ReactNode> = {
  detect: () => <DetectPreview />,
  cases: () => <CasesPreview />,
  graph: () => <GraphPreview />,
  risk: () => <FusionShowcase />,
  agent: () => <AgentShowcase />,
  vault: () => <ChainShowcase />,
  reports: () => <ReportsPreview />,
}
function Features() {
  const [k, setK] = useState<FK>('detect')
  const f = FEATURES.find((x) => x.k === k)!
  return (
    <section className="relative mx-auto max-w-[1400px] px-5 py-24 lg:px-8">
      <Head kicker="Inside the platform" title={<>Seven workspaces. <span className="text-gradient-accent">One shared case.</span></>} text="Every page reads and writes the same campaign, so a detection in the studio shows up in the graph, the risk view, the agent and the vault at once." />
      <div className="grid gap-5 lg:grid-cols-[340px_minmax(0,1fr)]">
        <ul className="flex gap-1 overflow-x-auto lg:flex-col" role="tablist" aria-label="Platform features">
          {FEATURES.map((x) => (
            <li key={x.k} className="shrink-0">
              <button role="tab" aria-selected={k === x.k} onMouseEnter={() => setK(x.k)} onFocus={() => setK(x.k)} onClick={() => setK(x.k)} className={cn('relative flex w-full items-center gap-3 rounded-2xl px-4 py-3 text-left transition-colors', k === x.k ? '' : 'hover:bg-white/[.03]')}>
                {k === x.k && <motion.span layoutId="feat-hl" className="glass-xl absolute inset-0 !rounded-2xl" transition={{ type: 'spring', stiffness: 400, damping: 34 }} />}
                <span className="relative grid size-9 shrink-0 place-items-center rounded-xl" style={{ color: x.color, background: `${x.color}14` }}>
                  <x.icon size={17} />
                </span>
                <span className="relative min-w-0">
                  <span className={cn('block whitespace-nowrap text-[14px] font-semibold', k === x.k ? 'text-tx' : 'text-tx-2')}>{x.label}</span>
                  <span className="hidden text-[12px] text-tx-3 lg:block">{x.line}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
        <div className="glass-xl spotlight relative flex min-h-[420px] min-w-0 flex-col overflow-hidden p-5">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-[15px] font-semibold text-tx">
              <f.icon size={17} style={{ color: f.color }} /> {f.label}
            </div>
            <Link to={f.to} data-cursor="Open" className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-line-strong px-3.5 text-[12.5px] text-tx-2 transition-colors hover:border-cyan/50 hover:text-tx">
              Open <ArrowRight size={14} />
            </Link>
          </div>
          <AnimatePresence mode="wait">
            <motion.div key={k} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.22 }} className="min-h-0 flex-1">
              {PREVIEW[k]()}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </section>
  )
}

/* ================================ CTA + FOOTER ================================ */
function Closing() {
  const nav = useNavigate()
  return (
    <section className="relative mx-auto max-w-[1400px] px-5 pb-16 pt-10 lg:px-8">
      <Reveal>
        <div className="glass-xl spotlight relative overflow-hidden px-6 py-16 text-center sm:px-12">
          <div aria-hidden className="pointer-events-none absolute -top-40 left-1/2 h-80 w-[70%] -translate-x-1/2 rounded-full bg-[radial-gradient(closest-side,rgba(34,211,238,.25),transparent)] blur-2xl" />
          <h2 className="relative font-display text-[34px] font-extrabold leading-tight tracking-[-0.03em] text-tx sm:text-[50px]">
            Catch the campaign, <span className="shine-text">not just the alert.</span>
          </h2>
          <p className="relative mx-auto mt-4 max-w-[560px] text-[16px] text-tx-2">Open the sample case CAM-024 and follow it from the first email to a held payment and a verified evidence chain.</p>
          <div className="relative mt-9 flex flex-wrap justify-center gap-4">
            <Magnetic>
              <button data-cursor="Start" onClick={() => nav('/investigations/CAM-024')} className="btn-aurora isolate inline-flex h-[52px] items-center gap-2.5 rounded-2xl px-7 text-[15px] font-semibold text-white">
                Open the sample case <ArrowRight size={17} />
              </button>
            </Magnetic>
            <Magnetic strength={0.25}>
              <Link to="/response" className="inline-flex h-[52px] items-center gap-2 rounded-2xl border border-line-strong px-6 text-[14.5px] font-medium text-tx-2 transition-colors hover:border-agent/60 hover:text-tx">
                <Bot size={17} className="text-agent" /> Watch the agent
              </Link>
            </Magnetic>
          </div>
        </div>
      </Reveal>
      <footer className="mt-16 flex flex-col gap-6 border-t border-line pt-8 text-[12.5px] text-tx-3 md:flex-row md:items-start md:justify-between">
        <div className="max-w-[420px]">
          <div className="font-display text-[15px] font-semibold text-tx">
            CyberShield <span className="text-cyan">AI</span>
          </div>
          <p className="mt-2 leading-relaxed">Agentic Multimodal Fraud and Cyber Threat Intelligence Platform. Capstone project (CSE445), School of Computer Science and Engineering, Lovely Professional University, Aug–Dec 2026.</p>
        </div>
        <div>
          <div className="mb-2 font-semibold text-tx-2">Team</div>
          <div className="leading-relaxed">Pushpendra Singh · Manjeet · Yuvika Malhotra · Ankit Kumar · Abhishek Bansal</div>
          <div className="mt-1">Mentor: Manpreet Kaur, Assistant Professor</div>
        </div>
        <div className="flex flex-col gap-1.5">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck size={14} className="text-ok" /> Irreversible actions always need a human
          </span>
          <span>Sample results are labelled as samples</span>
          <span>Evidence stays in memory, never in browser storage</span>
        </div>
      </footer>
    </section>
  )
}

export default function Home() {
  return (
    <div className="relative">
      <Hero />
      <Marquee />
      <Problem />
      <Pipeline />
      <Engine />
      <Agent />
      <Chain />
      <Features />
      <Closing />
    </div>
  )
}
