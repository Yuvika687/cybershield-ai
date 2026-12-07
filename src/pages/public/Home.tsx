import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowRight, AudioLines, BarChart3, Bot, FileText, FolderSearch, Gauge, Mail, Network, ScanSearch, ShieldCheck, Vault } from 'lucide-react'
import { IntelNetwork3D } from '@/components/viz/IntelNetwork3D'
import { Constellation, toConstellation } from '@/components/viz/Constellation'
import { AgentShowcase, ChainShowcase, DocumentPreview, EmailPreview, EV, FusionShowcase, RISK, SPEC, VoicePreview } from '@/components/home/Showcase'
import { buildCampaignGraph } from '@/domain/graph'
import { buildSteps, emptyWorld, runSteps } from '@/domain/world'
import { DEFAULT_SETTINGS } from '@/domain/defaults'
import { useAllRisk, useCampaigns } from '@/store/selectors'
import { useApp } from '@/store/app'
import { C, MOD_COLOR, MOD_LABEL, SEVERITY_COLOR } from '@/lib/theme'
import { cn, formatINR } from '@/lib/utils'
import type { Modality } from '@/domain/types'

function Hero() {
  const nav = useNavigate()
  const reduce = useApp((s) => s.settings.reducedMotion)
  return (
    <section className="relative overflow-hidden">
      <div aria-hidden className="pointer-events-none absolute inset-0">
        <div className="absolute -right-32 top-0 h-[680px] w-[860px] rounded-full bg-[radial-gradient(closest-side,rgba(59,130,246,.14),transparent)]" />
        <div className="absolute -left-48 bottom-[-120px] h-[460px] w-[640px] rounded-full bg-[radial-gradient(closest-side,rgba(139,92,246,.10),transparent)]" />
        <div className="coord-grid absolute inset-0 opacity-30 [mask-image:radial-gradient(ellipse_at_70%_45%,black,transparent_70%)]" />
      </div>
      <div className="relative mx-auto grid min-h-[calc(100svh-61px)] max-w-[1400px] items-center gap-4 px-5 py-10 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] lg:px-8 lg:py-6">
        <motion.div initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }} className="relative z-10 max-w-[560px]">
          <div className="mb-5 inline-flex items-center gap-2 text-[13px] font-semibold tracking-wide text-cyan">
            <span className="size-1.5 rounded-full bg-cyan shadow-[0_0_10px] shadow-cyan" /> CyberShield AI
          </div>
          <h1 className="font-display text-[40px] font-extrabold leading-[1.05] tracking-[-0.035em] text-tx sm:text-[52px] xl:text-[58px]">
            Fraud hides across channels.
            <br />
            <span className="text-gradient-accent">We connect them.</span>
          </h1>
          <p className="mt-5 max-w-[500px] text-[16px] leading-relaxed text-tx-2">
            Detect cloned voices, phishing emails and forged IDs. Link them into one campaign, price the financial risk, and let an AI agent respond, with a human approving every high-impact action.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <button onClick={() => nav('/detect/voice')} className="group inline-flex h-12 items-center gap-2 rounded-2xl bg-[linear-gradient(135deg,#38dcf3,#3b82f6_60%,#8b5cf6)] px-6 text-[14.5px] font-semibold text-white shadow-[0_10px_30px_-10px_rgba(34,211,238,.7)] transition hover:brightness-110">
              Open Detection Studio <ArrowRight size={16} className="transition-transform group-hover:translate-x-0.5" />
            </button>
            <Link to="/graph" className="inline-flex h-12 items-center gap-2 rounded-2xl border border-line-strong px-5 text-[14px] text-tx-2 transition-colors hover:border-cyan/50 hover:text-tx">
              <Network size={16} /> Correlation graph
            </Link>
          </div>
          <div className="mt-9 flex flex-wrap gap-2">
            {(['voice', 'email', 'document'] as Modality[]).map((m) => (
              <Link key={m} to={`/detect/${m}`} className="inline-flex items-center gap-2 rounded-full border border-line bg-surface/40 px-3 py-1.5 text-[12px] text-tx-2 transition-colors hover:text-tx" style={{ borderColor: `${MOD_COLOR[m]}33` }}>
                {m === 'voice' ? <AudioLines size={13} style={{ color: MOD_COLOR[m] }} /> : m === 'email' ? <Mail size={13} style={{ color: MOD_COLOR[m] }} /> : <FileText size={13} style={{ color: MOD_COLOR[m] }} />}
                {m === 'voice' ? 'Voice cloning' : m === 'email' ? 'Phishing & BEC' : 'Forged IDs'}
              </Link>
            ))}
          </div>
        </motion.div>
        <motion.div initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 1, delay: 0.15 }} className="relative min-w-0">
          <IntelNetwork3D reduced={reduce} className="aspect-[1.1] w-full max-lg:max-h-[520px] lg:h-[min(640px,calc(100svh-120px))] lg:aspect-auto" />
        </motion.div>
      </div>
    </section>
  )
}

/* ---------------------------- feature previews ---------------------------- */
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
  return (
    <div className="relative mx-auto aspect-[4/3] h-full max-h-[340px]">
      {data && <Constellation data={data} stage={4} pStar={RISK.pReported} riskLabel="fraud" />}
    </div>
  )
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
    <section className="relative mx-auto max-w-[1400px] px-5 pb-20 pt-6 lg:px-8">
      <div className="grid gap-5 lg:grid-cols-[340px_minmax(0,1fr)]">
        <ul className="flex gap-1 overflow-x-auto lg:flex-col" role="tablist" aria-label="Platform features">
          {FEATURES.map((x) => (
            <li key={x.k} className="shrink-0">
              <button
                role="tab"
                aria-selected={k === x.k}
                onMouseEnter={() => setK(x.k)}
                onFocus={() => setK(x.k)}
                onClick={() => setK(x.k)}
                className={cn('relative flex w-full items-center gap-3 rounded-2xl px-4 py-3 text-left transition-colors', k === x.k ? '' : 'hover:bg-surface/40')}
              >
                {k === x.k && <motion.span layoutId="feat-hl" className="absolute inset-0 rounded-2xl border border-line-strong bg-surface/70" transition={{ type: 'spring', stiffness: 400, damping: 34 }} />}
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
        <div className="glass relative flex min-h-[380px] min-w-0 flex-col overflow-hidden p-5">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-[15px] font-semibold">
              <f.icon size={17} style={{ color: f.color }} /> {f.label}
            </div>
            <Link to={f.to} className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-line-strong px-3.5 text-[12.5px] text-tx-2 transition-colors hover:border-cyan/50 hover:text-tx">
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
      <div className="mt-10 flex flex-wrap items-center justify-center gap-x-8 gap-y-2 text-[12.5px] text-tx-3">
        <span className="inline-flex items-center gap-1.5">
          <ShieldCheck size={14} className="text-ok" /> Irreversible actions always need a human
        </span>
        <span>Sample results are labelled as samples</span>
        <span>Evidence stays in memory, never in browser storage</span>
      </div>
    </section>
  )
}

export default function Home() {
  return (
    <div className="-mt-px">
      <Hero />
      <Features />
    </div>
  )
}
