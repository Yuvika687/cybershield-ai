/* Landing page. The order follows the capstone report: the problem (Fig. 1),
 * the pipeline (Fig. 3), the risk engine (Noisy-OR + fuzzy, Table 6),
 * the agent loop and safety tiers (Table 7), and the evidence chain. */
import { lazy, Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import {
  ArrowRight, AudioLines, BarChart3, Bot, Check, ChevronDown, FileText, Fingerprint, FolderSearch, Gauge, GitMerge, Hand, Layers,
  Link2, Lock, Mail, MousePointerClick, Network, RotateCcw, ScanSearch, ShieldAlert, ShieldCheck, Sparkles, Unlink, Vault, Workflow,
} from 'lucide-react'
import { Constellation, toConstellation } from '@/components/viz/Constellation'
import { AgentShowcase, ChainShowcase, DocumentPreview, EmailPreview, EV, FusionShowcase, RISK, SPEC, VoicePreview } from '@/components/home/Showcase'
import { CountUp, Magnetic, Reveal, SplitText, Tilt } from '@/components/fx/Interactive'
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
        <HeroScene reduced={reduce} className="inset-x-0 top-0 h-[56svh] lg:inset-0 lg:left-[22%] lg:h-auto" />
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
            <MousePointerClick size={14} className="text-cyan" /> Move your mouse to steer the scene · click the shield to send a pulse
          </motion.div>
        </div>

        {/* floating result cards — the report's worked example */}
        <div className="pointer-events-auto mt-12 grid max-w-[720px] grid-cols-3 gap-3 xl:absolute xl:bottom-24 xl:right-8 xl:mt-0 xl:w-[560px]">
          {[
            { k: 'Fused probability', v: <CountUp value={RISK.pReported} format={(v) => v.toFixed(2)} />, c: C.cyan, sub: 'from 0.70 · 0.65 · 0.60' },
            { k: 'Expected loss', v: <CountUp value={RISK.expectedLoss} format={(v) => formatINR(v)} />, c: C.high, sub: 'on ₹2,50,000 at risk' },
            { k: 'Decision', v: <span>Hold</span>, c: C.critical, sub: 'transaction · alert analyst' },
          ].map((x, i) => (
            <motion.div key={x.k} initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1 + i * 0.12, duration: 0.7, ease: [0.22, 1, 0.36, 1] }}>
              <Tilt className="glass-xl spotlight h-full p-4" max={12}>
                <div className="text-[11px] font-medium uppercase tracking-[.1em] text-[#8796b0]">{x.k}</div>
                <div className="mt-1.5 font-display text-[22px] font-bold tracking-tight sm:text-[26px]" style={{ color: x.c }}>
                  {x.v}
                </div>
                <div className="mt-0.5 text-[11.5px] text-[#7f8ea8]">{x.sub}</div>
              </Tilt>
            </motion.div>
          ))}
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
  const box = useRef<HTMLDivElement>(null)
  const cards = useRef<(HTMLDivElement | null)[]>([])
  const hub = useRef<HTMLDivElement>(null)
  const [geo, setGeo] = useState<{ w: number; h: number; paths: string[] } | null>(null)
  useEffect(() => {
    if (!linked) return setGeo(null)
    // offset* ignores transforms, so this reads the final layout even while cards are still animating
    const measure = () => {
      const b = box.current
      const h = hub.current
      if (!b || !h) return
      if (b.offsetWidth < 560) return setGeo(null)
      const hx = h.offsetLeft + 6
      const hy = h.offsetTop + h.offsetHeight / 2
      const paths = cards.current.map((c) => {
        const x = c!.offsetLeft + c!.offsetWidth
        const y = c!.offsetTop + c!.offsetHeight / 2
        const mx = (x + hx) / 2
        return `M ${x} ${y} C ${mx} ${y}, ${mx} ${hy}, ${hx} ${hy}`
      })
      setGeo({ w: b.offsetWidth, h: b.offsetHeight, paths })
    }
    const t = setTimeout(measure, 450)
    window.addEventListener('resize', measure)
    return () => {
      clearTimeout(t)
      window.removeEventListener('resize', measure)
    }
  }, [linked])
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
          <div className="glass-xl spotlight relative overflow-hidden p-6 sm:p-8">
            <div ref={box} className="relative grid min-h-[420px] place-items-center">
              {/* link lines when correlated, measured from the real card positions */}
              {geo && (
                <svg className="pointer-events-none absolute inset-0 h-full w-full overflow-visible" viewBox={`0 0 ${geo.w} ${geo.h}`} aria-hidden>
                  {geo.paths.map((d, i) => (
                    <motion.path key={i} d={d} fill="none" stroke={MOD_COLOR[ALERTS[i].m]} strokeWidth={2} strokeLinecap="round" initial={{ pathLength: 0, opacity: 0 }} animate={{ pathLength: 1, opacity: 0.9 }} transition={{ duration: 0.7, delay: i * 0.1 }} style={{ filter: `drop-shadow(0 0 6px ${MOD_COLOR[ALERTS[i].m]})` }} />
                  ))}
                </svg>
              )}
              <div className={cn('grid w-full items-center justify-items-center gap-6 transition-all sm:justify-items-stretch', linked ? 'grid-cols-1 sm:grid-cols-[1fr_auto]' : 'grid-cols-1')}>
                <div className="flex flex-col gap-4">
                  {ALERTS.map((a, i) => (
                    <motion.div key={a.m} ref={(el) => void (cards.current[i] = el)} layout transition={{ type: 'spring', stiffness: 200, damping: 26 }} className="flex items-center gap-3 rounded-2xl border bg-[rgba(10,16,30,.55)] p-3.5 backdrop-blur [html:not(.dark)_&]:bg-white/70" style={{ borderColor: `${MOD_COLOR[a.m]}40`, maxWidth: linked ? 330 : 520 }}>
                      <span className="grid size-10 shrink-0 place-items-center rounded-xl" style={{ background: `${MOD_COLOR[a.m]}1c`, color: MOD_COLOR[a.m] }}>
                        <ModIcon m={a.m} size={18} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[13.5px] font-semibold text-tx">{a.title}</div>
                        <div className="text-[11.5px] text-tx-3">
                          Step {i + 1} · {a.tool}
                        </div>
                      </div>
                      <AnimatePresence mode="wait">
                        <motion.span key={String(linked)} initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.8 }} className="num shrink-0 rounded-full px-2.5 py-1 font-mono text-[11px] font-semibold" style={linked ? { color: MOD_COLOR[a.m], background: `${MOD_COLOR[a.m]}18` } : { color: a.band === 'Low' ? C.ok : C.warn, background: `${a.band === 'Low' ? C.ok : C.warn}18` }}>
                          {linked ? `p ${a.p.toFixed(2)}` : `${a.band} risk`}
                        </motion.span>
                      </AnimatePresence>
                    </motion.div>
                  ))}
                </div>
                <AnimatePresence>
                  {linked && (
                    <motion.div ref={hub} initial={{ opacity: 0, scale: 0.6, filter: 'blur(10px)' }} animate={{ opacity: 1, scale: 1, filter: 'blur(0px)' }} exit={{ opacity: 0, scale: 0.6 }} transition={{ duration: 0.6, delay: 0.5, ease: [0.22, 1, 0.36, 1] }} className="relative grid size-[170px] place-items-center rounded-full text-center">
                      <span className="ping-soft absolute inset-0 rounded-full border border-critical/50" />
                      <span className="absolute inset-0 rounded-full bg-[radial-gradient(circle,rgba(244,86,107,.25),rgba(244,86,107,.05)_60%,transparent)]" />
                      <div className="relative">
                        <div className="text-[10.5px] font-semibold uppercase tracking-[.14em] text-tx-3">One campaign</div>
                        <div className="num font-display text-[40px] font-extrabold leading-none text-critical">0.86</div>
                        <div className="mt-1 text-[11.5px] font-semibold text-tx">Hold ₹2,50,000</div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
              <AnimatePresence mode="wait">
                <motion.div key={String(linked)} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className={cn('mt-6 flex w-full items-center gap-2.5 rounded-xl border px-4 py-3 text-[13px]', linked ? 'border-ok/30 bg-ok/[.07] text-tx' : 'border-critical/30 bg-critical/[.07] text-tx-2')}>
                  {linked ? <ShieldCheck size={17} className="shrink-0 text-ok" /> : <ShieldAlert size={17} className="shrink-0 text-critical" />}
                  {linked ? 'Linked by shared bank account, phone number and a 2-day window. Payment held before release.' : 'Every alert stays under its own threshold. The ₹2,50,000 payment goes to the fraudster.'}
                </motion.div>
              </AnimatePresence>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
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
    <svg viewBox="0 0 200 116" className="w-full max-w-[280px]" aria-hidden>
      <defs>
        <linearGradient id="g-arc" x1="0" x2="1">
          <stop offset="0" stopColor="#34d3a0" />
          <stop offset=".5" stopColor="#eccb62" />
          <stop offset="1" stopColor="#f4566b" />
        </linearGradient>
      </defs>
      <path d={`M 22 100 A ${R} ${R} 0 0 1 178 100`} fill="none" stroke="var(--surface-3)" strokeWidth="12" strokeLinecap="round" />
      <motion.path d={`M 22 100 A ${R} ${R} 0 0 1 178 100`} fill="none" stroke="url(#g-arc)" strokeWidth="12" strokeLinecap="round" strokeDasharray={L} initial={false} animate={{ strokeDashoffset: L * (1 - v) }} transition={{ type: 'spring', stiffness: 90, damping: 18 }} style={{ filter: `drop-shadow(0 0 10px ${color}88)` }} />
      <motion.circle r="7" fill="#fff" initial={false} animate={{ cx: 100 - R * Math.cos(Math.PI * v), cy: 100 - R * Math.sin(Math.PI * v) }} transition={{ type: 'spring', stiffness: 90, damping: 18 }} style={{ filter: `drop-shadow(0 0 8px ${color})` }} />
    </svg>
  )
}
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
  const reset = () => {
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
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div className="glass-xl spotlight space-y-6 p-6 sm:p-8">
            <div className="flex items-center justify-between">
              <div className="text-[13px] font-semibold uppercase tracking-[.12em] text-tx-3">Detector scores</div>
              <button onClick={reset} className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[12px] text-tx-3 transition-colors hover:bg-white/5 hover:text-tx">
                <RotateCcw size={13} /> Worked example
              </button>
            </div>
            {(['email', 'voice', 'document'] as Modality[]).map((m) => (
              <Slider key={m} label={`${MOD_LABEL[m]} detector`} icon={<ModIcon m={m} size={14} />} value={p[m]} color={MOD_COLOR[m]} off={!on[m]} onToggle={() => setOn((o) => ({ ...o, [m]: !o[m] }))} onChange={(v) => setP((o) => ({ ...o, [m]: v }))} />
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
                  <div className="num font-display text-[46px] font-extrabold leading-none tracking-tight text-tx">{r.assessed ? r.pReported.toFixed(2) : '—'}</div>
                  <div className="text-[12px] text-tx-3">fused probability P*</div>
                </div>
              </div>
              <div className="space-y-3">
                <div className="rounded-2xl border border-line bg-white/[.03] p-4">
                  <div className="text-[12px] text-tx-3">Expected loss</div>
                  <motion.div key={Math.round(r.expectedLoss / 500)} initial={{ opacity: 0.4, y: -4 }} animate={{ opacity: 1, y: 0 }} className="num font-display text-[28px] font-bold tracking-tight" style={{ color: step.c }}>
                    {r.assessed ? formatINR(r.expectedLoss) : '—'}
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
  { t: 'Hypothesise', d: 'Ranks explanations: “vendor-impersonation BEC with voice confirmation” vs “genuine bank update”.' },
  { t: 'Plan', d: 'Builds an ordered action plan from the approved tool catalogue only.' },
  { t: 'Act', d: 'Prepares the forensic pack, quarantines emails, puts the payment on hold.' },
  { t: 'Verify', d: 'Checks each action took effect, re-scores the campaign, closes or escalates.' },
]
function Agent() {
  const [k, setK] = useState(0)
  const [hover, setHover] = useState(false)
  const [approved, setApproved] = useState(false)
  const reduce = useApp((s) => s.settings.reducedMotion)
  useEffect(() => {
    if (hover || reduce) return
    const id = setInterval(() => setK((x) => (x + 1) % 4), 2400)
    return () => clearInterval(id)
  }, [hover, reduce])
  const pos = [
    [50, 6],
    [94, 50],
    [50, 94],
    [6, 50],
  ]
  return (
    <section className="relative mx-auto max-w-[1400px] px-5 py-24 lg:px-8">
      <Head kicker="Agentic response" color={C.agent} title={<>An agent that acts. <span className="text-gradient-accent">A human who decides.</span></>} text="The agent runs a Plan, Act, Verify loop. Reversible steps can run by themselves. Anything high-impact waits for one click from an investigator." />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Reveal>
          <div className="glass-xl spotlight relative p-6 sm:p-8" onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}>
            <div className="relative mx-auto aspect-square w-full max-w-[400px]">
              <svg viewBox="0 0 100 100" className="absolute inset-0 h-full w-full" aria-hidden>
                <circle cx="50" cy="50" r="44" fill="none" stroke="var(--line-strong)" strokeWidth=".4" strokeDasharray="1.5 1.5" />
                <motion.circle cx="50" cy="50" r="44" fill="none" stroke="url(#loopg)" strokeWidth="1.1" strokeLinecap="round" pathLength={1} strokeDasharray="0.25 0.75" animate={{ strokeDashoffset: [-0.25 * k + 0.125, -0.25 * k - 0.125] }} transition={{ duration: 0.6 }} transform="rotate(-90 50 50)" />
                <defs>
                  <linearGradient id="loopg">
                    <stop offset="0" stopColor="#22d3ee" />
                    <stop offset="1" stopColor="#a78bfa" />
                  </linearGradient>
                </defs>
              </svg>
              <div className="absolute inset-[26%] grid place-items-center rounded-full border border-agent/30 bg-[radial-gradient(circle,rgba(167,139,250,.18),transparent_70%)] text-center">
                <div>
                  <Bot size={28} className="mx-auto text-agent" />
                  <AnimatePresence mode="wait">
                    <motion.p key={k} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} className="mt-2 px-3 text-[12px] leading-snug text-tx-2">
                      {LOOP[k].d}
                    </motion.p>
                  </AnimatePresence>
                </div>
              </div>
              {LOOP.map((s, i) => (
                <button key={s.t} onMouseEnter={() => setK(i)} onFocus={() => setK(i)} onClick={() => setK(i)} className={cn('absolute -translate-x-1/2 -translate-y-1/2 rounded-full border px-4 py-2 text-[13px] font-semibold backdrop-blur transition-all', k === i ? 'scale-110 border-agent bg-agent/20 text-tx shadow-[0_0_30px_-6px_#a78bfa]' : 'border-line-strong bg-[rgba(10,16,30,.6)] text-tx-3 hover:text-tx [html:not(.dark)_&]:bg-white/80')} style={{ left: `${pos[i][0]}%`, top: `${pos[i][1]}%` }}>
                  {s.t}
                </button>
              ))}
            </div>
          </div>
        </Reveal>
        <div className="grid gap-4">
          {[
            { tier: 'Tier 0', kind: 'Read-only', ex: 'Forensic package, incident report', run: 'Runs automatically', c: C.ok, i: ScanSearch },
            { tier: 'Tier 1', kind: 'Reversible', ex: 'Quarantine emails, flag or hold a payment', run: 'Automatic above 0.75 confidence', c: C.warn, i: Workflow },
            { tier: 'Tier 2', kind: 'High impact', ex: 'Freeze account, permanent block', run: 'Only after investigator approval', c: C.critical, i: Lock },
          ].map((t, i) => (
            <Reveal key={t.tier} delay={i * 0.08}>
              <Tilt className="glass-xl spotlight p-5" max={5}>
                <div className="flex items-start gap-4">
                  <span className="grid size-11 shrink-0 place-items-center rounded-2xl" style={{ background: `${t.c}1a`, color: t.c }}>
                    <t.i size={19} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-display text-[16px] font-bold text-tx">{t.tier}</span>
                      <span className="rounded-full px-2 py-0.5 text-[11px] font-semibold" style={{ color: t.c, background: `${t.c}18` }}>
                        {t.kind}
                      </span>
                    </div>
                    <div className="mt-1 text-[13.5px] text-tx-2">{t.ex}</div>
                    <div className="mt-0.5 text-[12px] text-tx-3">{t.run}</div>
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
                      <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                        <div className="mt-4 flex items-center gap-2 rounded-xl border border-ok/25 bg-ok/[.06] px-3 py-2.5 font-mono text-[11.5px] text-tx-2">
                          <Fingerprint size={14} className="shrink-0 text-ok" /> Approval recorded in the ledger · {truncHash(sha256('approve:CAM-024:freeze'), 10)}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                )}
              </Tilt>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  )
}

/* ================================ CHAIN DEMO ================================ */
const RECORDS = ['email artefact · invoice-update.eml', 'voice artefact · cfo-call.wav', 'document artefact · id-scan.png', 'scores · email 0.70 voice 0.65 doc 0.60', 'action · hold payment TXN-8841']
function Chain() {
  const original = useMemo(() => {
    let prev = '0'.repeat(64)
    return RECORDS.map((d, i) => {
      const h = sha256(`${i}|${prev}|${d}`)
      const r = { d, prev, h }
      prev = h
      return r
    })
  }, [])
  const [tampered, setTampered] = useState(false)
  const [checked, setChecked] = useState(-1)
  const [running, setRunning] = useState(false)
  const data = RECORDS.map((d, i) => (tampered && i === 2 ? d.replace('id-scan', 'id-scan-EDITED') : d))
  const ok = data.map((d, i) => sha256(`${i}|${original[i].prev}|${d}`) === original[i].h)
  const firstBad = ok.indexOf(false)
  const verify = () => {
    setRunning(true)
    setChecked(-1)
    let i = 0
    const id = setInterval(() => {
      setChecked(i)
      if (i >= RECORDS.length - 1 || (firstBad !== -1 && i >= firstBad)) {
        clearInterval(id)
        setRunning(false)
      }
      i++
    }, 380)
  }
  return (
    <section className="relative mx-auto max-w-[1400px] px-5 py-24 lg:px-8">
      <Head kicker="Chain of custody" color={C.ok} title={<>Change one byte. <span className="text-gradient-accent">The chain notices.</span></>} text="Each record stores its own SHA-256 fingerprint and the fingerprint of the record before it. These hashes are computed live in your browser. Tamper with a record, then verify." center />
      <Reveal>
        <div className="glass-xl spotlight p-6 sm:p-8">
          <div className="flex gap-3 overflow-x-auto pb-2">
            {original.map((r, i) => {
              const bad = tampered && i >= firstBad && firstBad !== -1
              const seen = checked >= i
              const color = !seen ? 'var(--line-strong)' : bad ? C.critical : C.ok
              return (
                <div key={i} className="flex shrink-0 items-center gap-3">
                  <motion.div animate={{ y: seen ? [0, -6, 0] : 0 }} transition={{ duration: 0.4 }} className="w-[220px] rounded-2xl border bg-white/[.03] p-4 transition-colors" style={{ borderColor: color, boxShadow: seen ? `0 0 30px -10px ${color}` : undefined }}>
                    <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-[.1em] text-tx-3">
                      Record #{i + 1}
                      {seen && (bad ? <ShieldAlert size={14} className="text-critical" /> : <ShieldCheck size={14} className="text-ok" />)}
                    </div>
                    <div className={cn('mt-2 min-h-[36px] text-[12.5px] leading-snug', tampered && i === 2 ? 'text-critical' : 'text-tx')}>{data[i]}</div>
                    <div className="mt-3 space-y-1 font-mono text-[10.5px]">
                      <div className="text-tx-3">
                        prev <span className="text-tx-2">{truncHash(r.prev, 6)}</span>
                      </div>
                      <div className="text-tx-3">
                        hash <span style={{ color: tampered && i === 2 ? C.critical : C.cyan }}>{truncHash(sha256(`${i}|${r.prev}|${data[i]}`), 6)}</span>
                      </div>
                    </div>
                  </motion.div>
                  {i < original.length - 1 && <Link2 size={18} className="shrink-0" style={{ color: checked > i ? (bad || (tampered && i + 1 >= firstBad) ? C.critical : C.ok) : 'var(--tx-3)' }} />}
                </div>
              )
            })}
          </div>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Magnetic strength={0.2}>
              <button onClick={verify} disabled={running} className="btn-aurora isolate inline-flex h-11 items-center gap-2 rounded-xl px-5 text-[13.5px] font-semibold text-white disabled:opacity-60">
                <ShieldCheck size={16} /> {running ? 'Verifying…' : 'Verify chain'}
              </button>
            </Magnetic>
            <button
              onClick={() => {
                setTampered((t) => !t)
                setChecked(-1)
              }}
              className={cn('inline-flex h-11 items-center gap-2 rounded-xl border px-5 text-[13.5px] font-semibold transition-colors', tampered ? 'border-ok/40 text-ok hover:bg-ok/10' : 'border-critical/40 text-critical hover:bg-critical/10')}
            >
              {tampered ? <><RotateCcw size={15} /> Restore record #3</> : <><Unlink size={15} /> Tamper with record #3</>}
            </button>
            <AnimatePresence mode="wait">
              {checked >= 0 && !running && (
                <motion.span key={String(tampered)} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} className={cn('text-[13.5px] font-semibold', tampered ? 'text-critical' : 'text-ok')}>
                  {tampered ? 'Broken at record #3. The edit is detected.' : `All ${RECORDS.length} records verified. Chain intact.`}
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
