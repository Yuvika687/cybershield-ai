import { useMemo, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import { toast } from 'sonner'
import { Bot, Check, ChevronDown, CircleDashed, FileSearch, Gauge, Hand, ListChecks, Loader2, Network, RotateCcw, ScrollText, ShieldAlert, ShieldCheck, Sparkles, Terminal, X } from 'lucide-react'
import { CampaignPicker } from '@/components/campaign/CampaignPicker'
import { ModalityIcon, TierBadge } from '@/components/ui/data'
import { Button } from '@/components/ui/primitives'
import { specFor, useApp } from '@/store/app'
import { useCampaign, useCampaignEvents, useCampaignGraph, useCampaigns, usePendingApprovals, useRisk, useRun } from '@/store/selectors'
import { specFromWorld } from '@/domain/world'
import type { AgentAction, ApprovalRequest } from '@/domain/types'
import { C, MOD_COLOR } from '@/lib/theme'
import { cn, formatDateTime, formatINR, formatTime } from '@/lib/utils'
import { PageHero } from '@/components/ui/PageTabs'

type PS = 'done' | 'active' | 'waiting' | 'pending'

const TERMINAL = new Set(['verified', 'failed', 'rejected', 'skipped'])

function StatusIcon({ s }: { s: PS }) {
  if (s === 'done') return <span className="grid size-7 place-items-center rounded-full bg-ok/15 text-ok"><Check size={14} /></span>
  if (s === 'active') return <span className="grid size-7 place-items-center rounded-full bg-agent/15 text-agent"><Loader2 size={14} className="animate-spin" /></span>
  if (s === 'waiting') return <span className="relative grid size-7 place-items-center rounded-full bg-high/15 text-high"><span className="absolute inset-0 animate-ping rounded-full bg-high/20" /><Hand size={13} /></span>
  return <span className="grid size-7 place-items-center rounded-full border border-dashed border-line-strong text-tx-3"><CircleDashed size={13} /></span>
}

function Phase({ i, s, icon, title, summary, children, last }: { i: number; s: PS; icon: ReactNode; title: string; summary?: ReactNode; children?: ReactNode; last?: boolean }) {
  const [open, setOpen] = useState(false)
  const shown = s !== 'pending'
  return (
    <motion.li layout initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }} className="relative grid grid-cols-[28px_minmax(0,1fr)] gap-4">
      {!last && <span className={cn('absolute left-[13.5px] top-8 bottom-[-10px] w-px', s === 'done' ? 'bg-ok/35' : 'bg-line')} />}
      <StatusIcon s={s} />
      <div className={cn('min-w-0 pb-6', !shown && 'opacity-45')}>
        <button disabled={!shown || !children} onClick={() => setOpen(!open)} className="flex w-full items-center gap-2 text-left">
          <span className="text-tx-3">{icon}</span>
          <span className={cn('text-[14px] font-semibold', s === 'active' ? 'text-agent' : s === 'waiting' ? 'text-high' : 'text-tx')}>{title}</span>
          {s === 'active' && <span className="text-[11.5px] text-agent/80">working…</span>}
          {s === 'waiting' && <span className="text-[11.5px] text-high">waiting for you</span>}
          {shown && children && <ChevronDown size={14} className={cn('ml-auto text-tx-3 transition-transform', open && 'rotate-180')} />}
        </button>
        {shown && summary && <div className="mt-1.5 text-[13px] leading-relaxed text-tx-2">{summary}</div>}
        <AnimatePresence initial={false}>
          {open && shown && children && (
            <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
              <div className="mt-3 rounded-xl border border-line bg-bg-2/50 p-3.5">{children}</div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </motion.li>
  )
}

/* Lifecycle of one action: requested → approved → executed → verified, each a separate state. */
const LIFE = ['Planned', 'Approved', 'Executed', 'Verified'] as const
function lifeIndex(a: AgentAction, ap?: ApprovalRequest) {
  if (a.status === 'verified') return 4
  if (a.status === 'executed' || a.status === 'failed') return 3
  if (a.status === 'executing') return 2.5
  if (a.status === 'approved' || ap?.status === 'approved') return 2
  return 1
}
function Lifecycle({ a, ap }: { a: AgentAction; ap?: ApprovalRequest }) {
  const k = lifeIndex(a, ap)
  const failed = a.status === 'failed' || a.verification?.status === 'failed'
  const rejected = a.status === 'rejected' || ap?.status === 'rejected'
  const awaiting = a.status === 'awaiting-approval' || ap?.status === 'requested' || ap?.status === 'more-evidence'
  const steps = a.tier === 2 ? LIFE : (['Planned', 'Executed', 'Verified'] as const)
  const at = a.tier === 2 ? k : k >= 3 ? k - 1 : 1
  return (
    <div className="flex items-center gap-1">
      {steps.map((l, i) => {
        const done = i < at
        const bad = (failed && i === steps.length - 1) || (rejected && i === 1)
        return (
          <div key={l} className="flex items-center gap-1">
            <span className={cn('rounded-full px-2 py-0.5 text-[10.5px] font-medium transition-colors', bad ? 'bg-critical/15 text-critical' : done ? 'bg-ok/12 text-ok' : awaiting && i === 1 ? 'bg-high/15 text-high' : i === Math.floor(at) ? 'bg-agent/15 text-agent' : 'text-tx-3')}>
              {bad ? (rejected ? 'Rejected' : 'Failed') : awaiting && i === 1 ? 'Awaiting approval' : l}
            </span>
            {i < steps.length - 1 && <span className={cn('h-px w-3', done ? 'bg-ok/40' : 'bg-line-strong')} />}
          </div>
        )
      })}
    </div>
  )
}

function ApprovalCard({ ap, action }: { ap: ApprovalRequest; action?: AgentAction }) {
  const decide = useApp((s) => s.decide)
  const [comment, setComment] = useState('')
  const [more, setMore] = useState(false)
  const act = (d: 'approved' | 'rejected' | 'more-evidence') => {
    decide(ap.id, d, comment || (d === 'approved' ? 'Approved after review' : d === 'rejected' ? 'Rejected after review' : 'More evidence requested'))
    toast.success(d === 'approved' ? 'Approved. The agent will execute and then verify.' : d === 'rejected' ? 'Rejected. The action will not run.' : 'More evidence requested')
  }
  return (
    <motion.div layout initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} className="relative overflow-hidden rounded-2xl border border-high/40 bg-[linear-gradient(180deg,rgba(245,158,87,.08),transparent)] p-4">
      <div className="flex items-start gap-2">
        <ShieldAlert size={16} className="mt-0.5 shrink-0 text-high" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[14px] font-semibold text-tx">{ap.title}</span>
            <TierBadge tier={ap.tier} />
            <span className="rounded-full bg-high/15 px-2 text-[10.5px] font-semibold text-high">{ap.priority}</span>
          </div>
          <div className="mt-1 text-[12.5px] leading-relaxed text-tx-2">{ap.recommendation}</div>
        </div>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2 text-[11.5px]">
        <div className="rounded-lg bg-surface-2/60 px-2.5 py-2">
          <div className="text-tx-3">Loss at stake</div>
          <div className="num font-mono text-[13px] text-tx">{formatINR(ap.expectedLoss)}</div>
        </div>
        <div className="rounded-lg bg-surface-2/60 px-2.5 py-2">
          <div className="text-tx-3">Reversibility</div>
          <div className="text-tx-2">{ap.reversibility}</div>
        </div>
      </div>
      <button onClick={() => setMore(!more)} className="mt-2 text-[11.5px] text-cyan hover:underline">{more ? 'Hide rationale' : 'Why the agent recommends this'}</button>
      {more && (
        <ul className="mt-2 space-y-1 text-[12px] text-tx-2">
          {ap.rationale.map((r) => (
            <li key={r} className="flex gap-2"><span className="mt-1.5 size-1 shrink-0 rounded-full bg-tx-3" />{r}</li>
          ))}
          <li className="pt-1 text-[11px] text-tx-3">Impact: {ap.impact} · Policy: {ap.policy}</li>
          {action && <li className="font-mono text-[11px] text-tx-3">{action.tool} · {action.input}</li>}
        </ul>
      )}
      <input value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Add a note for the audit trail (optional)" className="mt-3 h-9 w-full rounded-lg border border-line bg-bg-2 px-3 text-[12.5px] outline-none focus:border-cyan/50" />
      <div className="mt-2.5 flex flex-wrap gap-2">
        <Button size="sm" variant="primary" icon={<Check size={13} />} onClick={() => act('approved')}>Approve</Button>
        <Button size="sm" variant="danger" icon={<X size={13} />} onClick={() => act('rejected')}>Reject</Button>
        <Button size="sm" variant="ghost" onClick={() => act('more-evidence')}>Need more evidence</Button>
      </div>
    </motion.div>
  )
}

export default function AIResponse() {
  const cid = useApp((s) => s.activeCampaignId)
  const campaigns = useCampaigns()
  const world = useApp((s) => s.world)
  const running = useApp((s) => s.running[cid])
  const create = useApp((s) => s.createInvestigation)
  const settings = useApp((s) => s.settings)
  const campaign = useCampaign(cid)
  const events = useCampaignEvents(cid)
  const g = useCampaignGraph(cid)
  const risk = useRisk(cid)
  const { run, actions } = useRun(cid)
  const pendingAll = usePendingApprovals()
  const approvals = Object.values(world.approvals).filter((a) => a.campaignId === cid)
  const pending = approvals.filter((a) => a.status === 'requested' || a.status === 'more-evidence')
  const otherPending = pendingAll.filter((a) => a.campaignId !== cid)
  const [showLog, setShowLog] = useState(false)

  const shared = useMemo(() => {
    if (!g) return []
    const kind = new Map(g.graph.nodes.map((n) => [n.id, n.kind]))
    const deg = new Map<string, Set<string>>()
    for (const e of g.graph.edges)
      for (const [a, b] of [[e.source, e.target], [e.target, e.source]])
        if (kind.get(a) === 'entity' && kind.get(b) === 'event') deg.set(a, (deg.get(a) ?? new Set()).add(b))
    return g.graph.nodes.filter((n) => n.kind === 'entity' && (deg.get(n.id)?.size ?? 0) > 1)
  }, [g])
  const tl = campaign?.timeline ?? []
  const hasCorr = tl.some((t) => t.kind === 'correlation')
  const hasRisk = tl.some((t) => t.kind === 'risk')
  const allTerminal = actions.length > 0 && actions.every((a) => TERMINAL.has(a.status))
  const waiting = run?.status === 'awaiting-approval' || pending.length > 0

  const flags: boolean[] = [events.length > 0, hasCorr, hasRisk, !!run?.hypotheses.length, actions.length > 0, allTerminal, run?.status === 'complete']
  const firstOpen = flags.indexOf(false)
  const st = (i: number): PS => (flags[i] ? 'done' : i === firstOpen ? (i === 5 && waiting ? 'waiting' : running || (run && run.status === 'running') ? 'active' : i === 5 && actions.length ? 'active' : 'pending') : 'pending')
  const progress = firstOpen === -1 ? 1 : firstOpen / flags.length

  const replay = () => {
    const spec = specFor(cid) ?? specFromWorld(world, cid)
    create(spec)
    toast.success(`Agent run restarted for ${cid}`)
  }

  if (!campaigns.length || !campaign)
    return (
      <div className="mx-auto max-w-[640px] py-20 text-center">
        <Bot size={30} className="mx-auto text-agent" />
        <h1 className="mt-4 font-display text-[22px] font-bold">No investigation to respond to</h1>
        <p className="mt-2 text-[13.5px] text-tx-3">The agent works on investigations. Create one, or load a sample from Investigations.</p>
        <Link to="/investigations" className="mt-5 inline-flex h-10 items-center rounded-xl bg-cyan px-4 text-[13px] font-semibold text-[#03131b]">Go to Investigations</Link>
      </div>
    )

  const statusLabel = run?.status === 'complete' ? 'Run complete' : waiting ? 'Waiting for approval' : running || run?.status === 'running' ? 'Agent working' : run ? 'Paused' : 'Not started'
  const statusColor = run?.status === 'complete' ? C.ok : waiting ? C.high : C.agent

  return (
    <div className="space-y-5">
      <PageHero
        icon={Bot}
        accent="#a78bfa"
        eyebrow="Agentic response · Hypothesise → Plan → Act → Verify"
        title="AI Response"
        sub="Watch the agent work through the case. Tier 2 actions never run without your approval."
        meta={
          <div className="flex flex-wrap items-center gap-3 text-[13px] text-tx-3">
            <span className="inline-flex items-center gap-2 font-medium" style={{ color: statusColor }}>
              <span className="relative size-2 rounded-full" style={{ background: statusColor }}>
                {run?.status !== 'complete' && <span className="absolute inset-0 animate-ping rounded-full" style={{ background: statusColor }} />}
              </span>
              {statusLabel}
            </span>
            {run && <span className="rounded-full border border-line bg-white/[.03] px-2.5 py-0.5 font-mono text-[11.5px]">{run.id} · iteration {run.iteration}</span>}
          </div>
        }
        right={
          <>
            <CampaignPicker />
            <Button variant="ghost" icon={<RotateCcw size={14} />} onClick={replay}>Replay run</Button>
          </>
        }
      />

      {/* progress */}
      <div className="h-1.5 overflow-hidden rounded-full bg-surface-3/70">
        <motion.div className="h-full rounded-full bg-[linear-gradient(90deg,#22d3ee,#8b5cf6)]" animate={{ width: `${Math.max(4, progress * 100)}%` }} transition={{ duration: 0.6 }} />
      </div>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_400px]">
        {/* activity */}
        <div className="glass p-6">
          <ol>
            <Phase i={0} s={st(0)} icon={<FileSearch size={15} />} title="Examining evidence"
              summary={<span className="inline-flex flex-wrap items-center gap-2">{events.map((e) => (
                <span key={e.id} className="inline-flex items-center gap-1.5 rounded-full border border-line px-2 py-0.5 text-[12px]" style={{ borderColor: `${MOD_COLOR[e.modality]}44` }}>
                  <ModalityIcon m={e.modality} size={12} /> {e.detection.probability != null ? `${Math.round(e.detection.probability * 100)}%` : 'unscored'}
                </span>))}</span>}>
              <ul className="space-y-1.5 text-[12.5px]">
                {events.map((e) => (
                  <li key={e.id} className="flex justify-between gap-3"><span className="truncate text-tx-2">{e.title}</span><span className="shrink-0 font-mono text-[11.5px] text-tx-3">{e.detection.modelId}</span></li>
                ))}
              </ul>
            </Phase>
            <Phase i={1} s={st(1)} icon={<Network size={15} />} title="Identifying related threats"
              summary={shared.length ? <>Found <b className="text-tx">{shared.length} shared identifiers</b> linking the evidence: {shared.slice(0, 3).map((n) => n.label).join(', ')}{shared.length > 3 ? '…' : ''}</> : 'No identifiers shared across evidence yet.'}>
              <div className="flex items-center justify-between gap-3 text-[12.5px] text-tx-2">
                <span>Correlation confidence {g ? `${Math.round(g.confidence * 100)}%` : '—'} · {g?.graph.edges.length ?? 0} weighted edges</span>
                <Link to={`/graph/${cid}`} className="text-cyan hover:underline">Open graph →</Link>
              </div>
            </Phase>
            <Phase i={2} s={st(2)} icon={<Gauge size={15} />} title="Assessing financial risk"
              summary={risk?.assessed ? <>Fused probability <b className="text-tx">{risk.pReported.toFixed(2)}</b> · expected loss <b className="text-tx">{formatINR(risk.expectedLoss)}</b>{risk.decision && <> → <span style={{ color: C.high }}>{risk.decision.action}</span></>}</> : 'Risk cannot be scored without model outputs.'}>
              <div className="text-[12.5px] text-tx-2">
                Transaction {formatINR(campaign.transaction.amount)} · control effectiveness {Math.round((campaign.transaction.controlEffectiveness ?? 0) * 100)}% ·{' '}
                <Link to="/risk/assessment" className="text-cyan hover:underline">Open Risk Intelligence →</Link>
              </div>
            </Phase>
            <Phase i={3} s={st(3)} icon={<Sparkles size={15} />} title="Evaluating hypotheses"
              summary={run?.hypotheses[0] && <>Leading: <b className="text-tx">{run.hypotheses[0].title}</b> <span className="font-mono text-[12px] text-agent">{Math.round(run.hypotheses[0].confidence * 100)}%</span>{run.hypotheses.length > 1 && <span className="text-tx-3"> · {run.hypotheses.length - 1} alternative{run.hypotheses.length > 2 ? 's' : ''} considered</span>}</>}>
              <div className="space-y-3">
                {run?.hypotheses.map((h, i) => (
                  <div key={h.id}>
                    <div className="flex items-center gap-3 text-[12.5px]">
                      <span className="min-w-0 flex-1 truncate text-tx">{h.title}</span>
                      <div className="h-1.5 w-24 overflow-hidden rounded-full bg-surface-3"><motion.div initial={{ width: 0 }} animate={{ width: `${h.confidence * 100}%` }} className="h-full rounded-full" style={{ background: i === 0 ? C.agent : C.text3 }} /></div>
                      <span className="num w-9 text-right font-mono text-[11.5px] text-tx-2">{Math.round(h.confidence * 100)}%</span>
                    </div>
                    {i === 0 && (
                      <div className="mt-2 grid gap-2 text-[11.5px] sm:grid-cols-2">
                        <div><div className="mb-1 text-ok">Supporting</div>{h.supporting.slice(0, 3).map((x) => <div key={x.text} className="text-tx-2">+ {x.text}</div>)}</div>
                        <div><div className="mb-1 text-critical">Against / missing</div>{[...h.contradicting.map((x) => x.text), ...h.missing].slice(0, 3).map((x) => <div key={x} className="text-tx-2">− {x}</div>)}</div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </Phase>
            <Phase i={4} s={st(4)} icon={<ListChecks size={15} />} title="Generating response actions"
              summary={actions.length ? <>{actions.length} actions planned · <span style={{ color: C.critical }}>{actions.filter((a) => a.tier === 2).length} need approval</span></> : undefined} />
            <Phase i={5} s={st(5)} icon={<ShieldCheck size={15} />} title="Executing & verifying"
              summary={actions.length ? <>{actions.filter((a) => a.status === 'verified').length} verified · {actions.filter((a) => a.status === 'awaiting-approval').length} awaiting approval · {actions.filter((a) => a.status === 'failed' || a.verification?.status === 'failed').length} failed</> : undefined} />
            <Phase i={6} s={st(6)} icon={<Check size={15} />} title="Outcome" last
              summary={run?.status === 'complete' ? <>Campaign <b className="text-tx">{campaign.status}</b>. Every action and decision is sealed in the <Link to={`/evidence?campaign=${cid}`} className="text-cyan hover:underline">Evidence Vault</Link>.</> : undefined} />
          </ol>

          {/* actions */}
          {actions.length > 0 && (
            <div className="mt-2 border-t border-line pt-5">
              <div className="mb-3 flex items-center justify-between">
                <span className="text-[13px] font-semibold">Actions</span>
                <span className="text-[11.5px] text-tx-3">Simulated connectors: nothing is sent to a bank, mail server or telecom</span>
              </div>
              <ul className="space-y-1.5">
                {actions.map((a) => {
                  const ap = a.approvalId ? world.approvals[a.approvalId] : undefined
                  return (
                    <motion.li layout key={a.id} className="flex flex-wrap items-center gap-3 rounded-xl px-3 py-2.5 hover:bg-surface-2/50">
                      <TierBadge tier={a.tier} />
                      <span className="min-w-0 flex-1 text-[13px] text-tx">{a.label}</span>
                      {(a.status === 'running' || a.status === 'executing') && <Loader2 size={13} className="animate-spin text-agent" />}
                      <Lifecycle a={a} ap={ap} />
                    </motion.li>
                  )
                })}
              </ul>
            </div>
          )}
        </div>

        {/* right column */}
        <div className="space-y-4">
          <div>
            <div className="mb-2 flex items-center justify-between px-1">
              <span className="text-[13px] font-semibold">Needs your decision</span>
              <span className="text-[11.5px] text-tx-3">{pending.length} pending</span>
            </div>
            <AnimatePresence mode="popLayout">
              {pending.length ? (
                pending.map((ap) => <ApprovalCard key={ap.id} ap={ap} action={world.actions[ap.actionId]} />)
              ) : (
                <motion.div key="none" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="glass flex items-center gap-3 p-4 text-[12.5px] text-tx-3">
                  <ShieldCheck size={16} className="text-ok" /> Nothing waiting for approval on {cid}.
                </motion.div>
              )}
            </AnimatePresence>
            {otherPending.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5 px-1 text-[11.5px] text-tx-3">
                Also pending:
                {[...new Set(otherPending.map((a) => a.campaignId))].map((c) => (
                  <button key={c} onClick={() => useApp.getState().setActiveCampaign(c)} className="font-mono text-high hover:underline">{c}</button>
                ))}
              </div>
            )}
          </div>

          {approvals.some((a) => a.decision) && (
            <div className="glass p-4">
              <div className="mb-2 text-[13px] font-semibold">Decision history</div>
              <ul className="space-y-2 text-[12px]">
                {approvals.filter((a) => a.decision).map((a) => (
                  <li key={a.id} className="flex items-start gap-2">
                    <span className={cn('mt-1 size-1.5 shrink-0 rounded-full', a.decision!.decision === 'rejected' ? 'bg-critical' : 'bg-ok')} />
                    <span className="min-w-0 flex-1 text-tx-2">
                      <b className="font-medium capitalize text-tx">{a.decision!.decision.replace('-', ' ')}</b> · {a.title}
                      <span className="block text-[11px] text-tx-3">{a.decision!.by} · {formatDateTime(a.decision!.at)}{a.decision!.comment ? ` · “${a.decision!.comment}”` : ''}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="glass overflow-hidden">
            <button onClick={() => setShowLog(!showLog)} className="flex w-full items-center gap-2 px-4 py-3 text-left text-[13px] font-semibold">
              <Terminal size={14} className="text-agent" /> Agent log
              <span className="font-normal text-tx-3">· {run?.log.length ?? 0} entries</span>
              <ChevronDown size={14} className={cn('ml-auto text-tx-3 transition-transform', showLog && 'rotate-180')} />
            </button>
            {!showLog && run?.log.length ? (
              <div className="border-t border-line px-4 py-2.5 font-mono text-[11.5px] text-tx-3">
                <AnimatePresence mode="wait">
                  <motion.div key={run.log.length} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} className="truncate">
                    <span className="text-agent">›</span> {run.log[run.log.length - 1].text}
                  </motion.div>
                </AnimatePresence>
              </div>
            ) : null}
            {showLog && (
              <ul className="max-h-[320px] space-y-1 overflow-y-auto border-t border-line bg-bg-2/40 px-4 py-3 font-mono text-[11.5px]">
                {run?.log.map((l, i) => (
                  <li key={i} className="flex gap-2">
                    <span className="shrink-0 text-tx-3">{formatTime(l.at)}</span>
                    <span className="shrink-0 text-agent">{l.stage}</span>
                    <span className="text-tx-2">{l.text}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="glass overflow-hidden">
            <ToolCalls actions={actions} />
          </div>
          <p className="px-1 text-[11px] leading-relaxed text-tx-3">
            Policy: T0 {settings.agentPolicy.tier0Auto ? 'automatic' : 'manual'} · T1 automatic at P* ≥ {settings.thresholds.tier1Confidence.toFixed(2)} · T2 always human. Change in <Link to="/settings" className="text-cyan hover:underline">Settings</Link>.
          </p>
        </div>
      </div>
    </div>
  )
}

function ToolCalls({ actions }: { actions: AgentAction[] }) {
  const [open, setOpen] = useState(false)
  const done = actions.filter((a) => a.startedAt)
  return (
    <>
      <button onClick={() => setOpen(!open)} className="flex w-full items-center gap-2 px-4 py-3 text-left text-[13px] font-semibold">
        <ScrollText size={14} className="text-cyan" /> Tool calls
        <span className="font-normal text-tx-3">· {done.length}</span>
        <ChevronDown size={14} className={cn('ml-auto text-tx-3 transition-transform', open && 'rotate-180')} />
      </button>
      {open && (
        <ul className="max-h-[340px] divide-y divide-line overflow-y-auto border-t border-line text-[12px]">
          {done.map((a) => (
            <li key={a.id} className="space-y-1 px-4 py-2.5">
              <div className="flex items-center gap-2">
                <span className="font-mono text-[11.5px] text-cyan">{a.tool}</span>
                {a.simulated && <span className="rounded bg-violet/15 px-1.5 text-[10px] text-violet">simulated</span>}
                <span className="ml-auto font-mono text-[10.5px] text-tx-3">{formatTime(a.startedAt!)}</span>
              </div>
              <div className="text-tx-3">in: <span className="text-tx-2">{a.input}</span></div>
              {a.output && <div className="text-tx-3">out: <span className="text-tx-2">{a.output}</span></div>}
              {a.verification && <div className="text-tx-3">verify: <span style={{ color: a.verification.status === 'failed' ? C.critical : C.ok }}>{a.verification.detail}</span></div>}
            </li>
          ))}
          {!done.length && <li className="px-4 py-3 text-tx-3">No tool calls yet.</li>}
        </ul>
      )}
    </>
  )
}
