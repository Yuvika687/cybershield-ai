import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { toast } from 'sonner'
import { Bar, BarChart, CartesianGrid, Cell, Line, LineChart, Pie, PieChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { BarChart3, CircleSlash, Download, FileJson, FileUp, Fingerprint, ShieldCheck, Sheet } from 'lucide-react'
import { Badge, Button, Panel, PanelHeader, Segmented } from '@/components/ui/primitives'
import { SectionHeader } from '@/components/ui/PageTabs'
import { verifyChain } from '@/domain/ledger'
import { buildCampaignGraph, correlationConfidence } from '@/domain/graph'
import { StatTile } from '@/components/ui/data'
import { useApp } from '@/store/app'
import { useAllRisk, useCampaigns } from '@/store/selectors'
import { MODALITIES, type ModelEvaluation, type Severity } from '@/domain/types'
import { C, MOD_COLOR, MOD_LABEL, SEVERITY_COLOR } from '@/lib/theme'
import { download, formatINR, formatINRCompact, toCSV } from '@/lib/utils'

const tooltip = { background: 'var(--surface)', border: '1px solid var(--line-strong)', borderRadius: 8, fontSize: 12 }

const EVAL_SLOTS: ModelEvaluation[] = [
  { module: 'Email detector', metric: 'ROC-AUC', value: null, status: 'not-evaluated' },
  { module: 'Email detector', metric: 'F1 @ threshold', value: null, status: 'not-evaluated' },
  { module: 'Voice detector', metric: 'Equal error rate', value: null, status: 'not-evaluated' },
  { module: 'Document detector', metric: 'ROC-AUC', value: null, status: 'not-evaluated' },
  { module: 'Correlation engine', metric: 'Campaign linkage precision', value: null, status: 'not-evaluated' },
  { module: 'Risk fusion', metric: 'Calibration (ECE)', value: null, status: 'not-evaluated' },
  { module: 'Agent', metric: 'Decision agreement with analysts', value: null, status: 'not-evaluated' },
]

interface Confusion { tp: number; fp: number; fn: number; tn: number }
type Roc = { fpr: number; tpr: number }[]

export default function Reports() {
  const world = useApp((s) => s.world)
  const tau = useApp((s) => s.settings.tauHours)
  const all = useCampaigns()
  const [scope, setScope] = useState<'all' | 'active' | 'resolved'>('all')
  const campaigns = all.filter((c) => scope === 'all' || (scope === 'resolved' ? c.status === 'contained' || c.status === 'closed' : c.status !== 'contained' && c.status !== 'closed'))
  const [confusion, setConfusion] = useState<Record<string, Confusion>>({})
  const [roc, setRoc] = useState<Record<string, Roc>>({})
  const [integrity, setIntegrity] = useState<{ ok: number; total: number; chains: number } | null>(null)
  useEffect(() => {
    let live = true
    ;(async () => {
      const arts = new Map(Object.entries(world.artifacts))
      let ok = 0
      let total = 0
      for (const chain of Object.values(world.ledger)) {
        const res = await verifyChain(chain, arts)
        total += res.length
        ok += res.filter((x) => x.artifactOk && x.recordOk && x.linkOk).length
      }
      if (live) setIntegrity({ ok, total, chains: Object.keys(world.ledger).length })
    })()
    return () => {
      live = false
    }
  }, [world.ledger, world.artifacts])
  const corr = useMemo(() => {
    const evs = Object.values(world.events)
    const ents = Object.values(world.entities)
    return all.filter((c) => c.eventIds.length > 1).map((c) => ({ id: c.id, conf: Math.round(correlationConfidence(buildCampaignGraph(c, evs, ents, tau)) * 100) / 100 }))
  }, [all, world.events, world.entities, tau])
  const safety = useMemo(() => {
    const acts = Object.values(world.actions)
    const t2 = acts.filter((a) => a.tier === 2)
    const t2Executed = t2.filter((a) => a.status === 'executed' || a.status === 'verified')
    const t2WithoutApproval = t2Executed.filter((a) => !a.approvalId || !['approved', 'modified'].includes(world.approvals[a.approvalId]?.decision?.decision ?? '')).length
    const verifiable = acts.filter((a) => a.verification)
    return { t2: t2.length, t2Executed: t2Executed.length, t2WithoutApproval, verifiedRate: verifiable.length ? verifiable.filter((a) => a.verification!.status === 'verified').length / verifiable.length : null, simulated: acts.filter((a) => a.simulated).length, total: acts.length }
  }, [world.actions, world.approvals])
  const risk = useAllRisk()
  const [evals, setEvals] = useState<ModelEvaluation[]>(EVAL_SLOTS)
  const [evalSource, setEvalSource] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  const m = useMemo(() => {
    const actions = Object.values(world.actions)
    const approvals = Object.values(world.approvals)
    const events = Object.values(world.events)
    const decided = approvals.filter((a) => a.decision)
    const decisionMins = decided.map((a) => (Date.parse(a.decision!.at) - Date.parse(a.requestedAt)) / 60000).filter((x) => x >= 0)
    const sev: Record<Severity, number> = { critical: 0, high: 0, medium: 0, low: 0, unassessed: 0 }
    for (const c of campaigns) sev[risk[c.id]?.severity ?? 'unassessed']++
    return {
      totalEL: campaigns.reduce((s, c) => s + (risk[c.id]?.assessed ? risk[c.id]!.expectedLoss : 0), 0),
      exposure: campaigns.reduce((s, c) => s + c.transaction.assetValue, 0),
      contained: campaigns.filter((c) => c.status === 'contained' || c.status === 'closed').length,
      executed: actions.filter((a) => a.status === 'executed' || a.status === 'verified').length,
      verified: actions.filter((a) => a.status === 'verified').length,
      failed: actions.filter((a) => a.status === 'failed').length,
      approvals: approvals.length,
      approved: decided.filter((a) => a.decision!.decision === 'approved' || a.decision!.decision === 'modified').length,
      rejected: decided.filter((a) => a.decision!.decision === 'rejected').length,
      medianDecision: decisionMins.length ? [...decisionMins].sort((a, b) => a - b)[Math.floor(decisionMins.length / 2)] : null,
      ledger: Object.values(world.ledger).reduce((s, l) => s + l.length, 0),
      sev: (Object.keys(sev) as Severity[]).filter((k) => sev[k]).map((k) => ({ name: k, value: sev[k] })),
      byMod: MODALITIES.map((mm) => ({ m: mm, total: events.filter((e) => e.modality === mm).length, scored: events.filter((e) => e.modality === mm && e.detection.probability != null).length })),
      el: campaigns.map((c) => ({ id: c.id, el: risk[c.id]?.assessed ? Math.round(risk[c.id]!.expectedLoss) : 0, sev: risk[c.id]?.severity ?? 'unassessed' })).sort((a, b) => b.el - a.el),
    }
  }, [world, campaigns, risk])

  const exportCampaigns = () => {
    download(
      'cybershield-campaigns.csv',
      toCSV(campaigns.map((c) => ({ id: c.id, name: c.name, status: c.status, attackType: c.attackType, origin: c.origin, events: c.eventIds.length, pStar: risk[c.id]?.assessed ? risk[c.id]!.pReported : '', expectedLoss: risk[c.id]?.assessed ? Math.round(risk[c.id]!.expectedLoss) : '', decision: risk[c.id]?.decision?.action ?? '', exposure: c.transaction.assetValue }))),
      'text/csv',
    )
    toast.success('Campaign report exported')
  }
  const exportApprovals = () => {
    download('cybershield-approvals.csv', toCSV(Object.values(world.approvals).map((a) => ({ id: a.id, campaign: a.campaignId, tier: a.tier, title: a.title, status: a.status, expectedLoss: Math.round(a.expectedLoss), requestedAt: a.requestedAt, decision: a.decision?.decision ?? '', decidedBy: a.decision?.by ?? '', decidedAt: a.decision?.at ?? '' }))), 'text/csv')
    toast.success('Approval audit exported')
  }
  const exportJson = () => {
    download('cybershield-summary.json', JSON.stringify({ generatedAt: new Date().toISOString(), notice: 'Computed from the sample workspace', metrics: { ...m, sev: undefined, el: undefined }, modelEvaluation: evals, evaluationSource: evalSource ?? 'none' }, null, 2))
    toast.success('Summary JSON exported')
  }
  const loadEvals = async (f?: File) => {
    if (!f) return
    try {
      const parsed = JSON.parse(await f.text()) as unknown
      const obj = (!Array.isArray(parsed) && parsed && typeof parsed === 'object' ? parsed : {}) as { metrics?: unknown; confusion?: Record<string, Confusion>; roc?: Record<string, Roc> }
      const data = Array.isArray(parsed) ? parsed : obj.metrics ?? []
      if (!Array.isArray(data)) throw new Error('Expected a JSON array or { metrics, confusion, roc }')
      const cm: Record<string, Confusion> = {}
      for (const [k, v] of Object.entries(obj.confusion ?? {})) if ([v?.tp, v?.fp, v?.fn, v?.tn].every((n) => typeof n === 'number')) cm[k] = v
      const rc: Record<string, Roc> = {}
      for (const [k, v] of Object.entries(obj.roc ?? {})) if (Array.isArray(v) && v.every((p) => typeof p?.fpr === 'number' && typeof p?.tpr === 'number')) rc[k] = [...v].sort((a, b) => a.fpr - b.fpr)
      setConfusion(cm)
      setRoc(rc)
      const rows = data.map((r) => {
        const x = r as Partial<ModelEvaluation>
        if (typeof x.module !== 'string' || typeof x.metric !== 'string') throw new Error('Each row needs module and metric')
        const value = typeof x.value === 'number' ? x.value : null
        return { module: x.module, metric: x.metric, value, status: value == null ? 'not-evaluated' : 'evaluated', dataset: typeof x.dataset === 'string' ? x.dataset : undefined } as ModelEvaluation
      })
      setEvals(rows)
      setEvalSource(f.name)
      toast.success(`Loaded ${rows.length} evaluation rows from ${f.name}`)
    } catch (e) {
      toast.error(`Could not load evaluation file: ${(e as Error).message}`)
    }
  }

  return (
    <div className="space-y-4">
      <SectionHeader icon={BarChart3} accent="#8b5cf6" eyebrow="Workspace analytics" title="Reports & Analytics" sub="Computed from your workspace. Model accuracy appears only when evaluation results are loaded." right={<div className="flex flex-wrap gap-2">
            <Button size="sm" variant="secondary" icon={<Sheet size={13} />} onClick={exportCampaigns}>
              Campaigns CSV
            </Button>
            <Button size="sm" variant="secondary" icon={<Sheet size={13} />} onClick={exportApprovals}>
              Approvals CSV
            </Button>
            <Button size="sm" variant="secondary" icon={<FileJson size={13} />} onClick={exportJson}>
              Summary JSON
            </Button>
          </div>} />
      <div className="flex items-center gap-2">
        <span className="text-[12px] text-tx-3">Campaigns</span>
        <Segmented size="xs" value={scope} onChange={setScope} options={[{ value: 'all', label: 'All' }, { value: 'active', label: 'Active' }, { value: 'resolved', label: 'Resolved' }]} />
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <StatTile label="Campaigns" value={campaigns.length} sub={`${m.contained} contained or closed`} />
        <StatTile label="Expected loss under watch" value={formatINRCompact(m.totalEL)} sub={`of ${formatINRCompact(m.exposure)} exposure`} accent={C.high} />
        <StatTile label="Actions executed" value={m.executed} sub={`${m.verified} verified · ${m.failed} failed`} accent={C.agent} />
        <StatTile label="Human decisions" value={`${m.approved + m.rejected}/${m.approvals}`} sub={m.medianDecision != null ? `median ${m.medianDecision.toFixed(0)} min to decide` : 'none yet'} accent={C.warn} />
        <StatTile label="Ledger records" value={m.ledger} sub="hash-chained" accent={C.ok} />
      </div>

      <div className="grid gap-4 xl:grid-cols-12">
        <Panel className="xl:col-span-6">
          <PanelHeader eyebrow="Exposure" title="Expected loss by campaign" />
          <div className="h-[260px] p-2">
            <ResponsiveContainer>
              <BarChart data={m.el} margin={{ left: 4, right: 8, top: 10 }}>
                <CartesianGrid stroke="var(--line)" strokeDasharray="2 4" vertical={false} />
                <XAxis dataKey="id" tick={{ fill: 'var(--tx-3)', fontSize: 10 }} axisLine={false} tickLine={false} />
                <YAxis tickFormatter={(v) => formatINRCompact(v)} tick={{ fill: 'var(--tx-3)', fontSize: 10 }} axisLine={false} tickLine={false} width={56} />
                <Tooltip contentStyle={tooltip} cursor={{ fill: 'var(--surface-3)' }} formatter={(v) => formatINR(Number(v))} />
                <Bar maxBarSize={64} dataKey="el" name="Expected loss" radius={[4, 4, 0, 0]}>
                  {m.el.map((d) => (
                    <Cell key={d.id} fill={SEVERITY_COLOR[d.sev]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>
        <Panel className="xl:col-span-3">
          <PanelHeader eyebrow="Severity" title="Campaign mix" />
          <div className="h-[200px]">
            <ResponsiveContainer>
              <PieChart>
                <Pie data={m.sev} dataKey="value" nameKey="name" innerRadius={52} outerRadius={78} paddingAngle={3} stroke="none">
                  {m.sev.map((d) => (
                    <Cell key={d.name} fill={SEVERITY_COLOR[d.name as Severity]} />
                  ))}
                </Pie>
                <Tooltip contentStyle={tooltip} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="flex flex-wrap justify-center gap-2 px-3 pb-4 text-[11px]">
            {m.sev.map((d) => (
              <span key={d.name} className="inline-flex items-center gap-1.5 capitalize text-tx-2">
                <span className="size-2 rounded-full" style={{ background: SEVERITY_COLOR[d.name as Severity] }} />
                {d.name} {d.value}
              </span>
            ))}
          </div>
        </Panel>
        <Panel className="xl:col-span-3">
          <PanelHeader eyebrow="Coverage" title="Evidence by modality" />
          <div className="space-y-4 p-4">
            {m.byMod.map((x) => (
              <div key={x.m}>
                <div className="flex justify-between text-[12px]">
                  <span className="text-tx-2">{MOD_LABEL[x.m]}</span>
                  <span className="num font-mono text-tx-3">
                    {x.scored}/{x.total} scored
                  </span>
                </div>
                <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-surface-3">
                  <div className="h-full rounded-full" style={{ width: `${x.total ? (x.scored / x.total) * 100 : 0}%`, background: MOD_COLOR[x.m] }} />
                </div>
              </div>
            ))}
          </div>
        </Panel>
      </div>

      <div className="grid gap-4 xl:grid-cols-12">
        <Panel className="xl:col-span-5">
          <PanelHeader eyebrow="Correlation engine" title="Correlation confidence per multi-artefact campaign" />
          <div className="h-[220px] p-2">
            <ResponsiveContainer>
              <BarChart data={corr} layout="vertical" margin={{ left: 8, right: 16, top: 6 }}>
                <CartesianGrid stroke="var(--line)" strokeDasharray="2 4" horizontal={false} />
                <XAxis type="number" domain={[0, 1]} tick={{ fill: 'var(--tx-3)', fontSize: 10 }} axisLine={false} tickLine={false} />
                <YAxis type="category" dataKey="id" tick={{ fill: 'var(--tx-3)', fontSize: 10.5 }} axisLine={false} tickLine={false} width={64} />
                <Tooltip contentStyle={tooltip} cursor={{ fill: 'var(--surface-3)' }} />
                <Bar maxBarSize={64} dataKey="conf" name="Correlation confidence" fill={C.xmodal} radius={[0, 4, 4, 0]} barSize={14} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <p className="px-4 pb-4 text-[11px] text-tx-3">These are engine outputs on the sample campaigns, not a linkage-accuracy measurement. Precision and recall appear in Model evaluation once loaded.</p>
        </Panel>
        <Panel className="xl:col-span-4">
          <PanelHeader eyebrow="Agent safety" title="Human-in-the-loop guarantees" icon={<ShieldCheck size={14} />} />
          <div className="space-y-2.5 p-4 text-[12.5px]">
            <Row k="Tier 2 actions proposed" v={safety.t2} />
            <Row k="Tier 2 executed" v={safety.t2Executed} />
            <Row k="Tier 2 executed without approval" v={<span className={safety.t2WithoutApproval ? 'text-critical' : 'text-ok'}>{safety.t2WithoutApproval}</span>} />
            <Row k="Post-condition verification pass rate" v={safety.verifiedRate == null ? '—' : `${Math.round(safety.verifiedRate * 100)}%`} />
            <Row k="Tool calls on sample connectors" v={`${safety.simulated}/${safety.total}`} />
          </div>
        </Panel>
        <Panel className="xl:col-span-3">
          <PanelHeader eyebrow="Evidence integrity" title="Ledger re-verification" icon={<Fingerprint size={14} />} />
          <div className="p-4">
            <div className="num font-display text-[30px] font-bold" style={{ color: integrity && integrity.ok === integrity.total ? C.ok : C.critical }}>
              {integrity ? `${integrity.ok}/${integrity.total}` : '…'}
            </div>
            <div className="text-[12px] text-tx-3">records intact across {integrity?.chains ?? '…'} campaign chains</div>
            <p className="mt-3 text-[11px] text-tx-3">Recomputed now with Web Crypto SHA-256: artefact hash, record hash and previous-hash link.</p>
          </div>
        </Panel>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Panel>
          <PanelHeader eyebrow="Model evaluation" title="Confusion matrices" />
          {Object.keys(confusion).length ? (
            <div className="grid gap-4 p-4 sm:grid-cols-2">
              {Object.entries(confusion).map(([k, v]) => (
                <ConfusionMatrix key={k} name={k} c={v} />
              ))}
            </div>
          ) : (
            <NotEvaluated what="confusion matrices" />
          )}
        </Panel>
        <Panel>
          <PanelHeader eyebrow="Model evaluation" title="ROC curves" />
          {Object.keys(roc).length ? (
            <div className="h-[260px] p-2">
              <ResponsiveContainer>
                <LineChart margin={{ left: 0, right: 12, top: 10 }}>
                  <CartesianGrid stroke="var(--line)" strokeDasharray="2 4" />
                  <XAxis type="number" dataKey="fpr" domain={[0, 1]} tick={{ fill: 'var(--tx-3)', fontSize: 10 }} label={{ value: 'False-positive rate', fill: 'var(--tx-3)', fontSize: 10, position: 'insideBottom', offset: -2 }} />
                  <YAxis type="number" domain={[0, 1]} tick={{ fill: 'var(--tx-3)', fontSize: 10 }} />
                  <ReferenceLine segment={[{ x: 0, y: 0 }, { x: 1, y: 1 }]} stroke="var(--tx-3)" strokeDasharray="3 3" />
                  <Tooltip contentStyle={tooltip} />
                  {Object.entries(roc).map(([k, pts], i) => (
                    <Line key={k} data={pts} dataKey="tpr" name={k} type="monotone" dot={false} strokeWidth={2} stroke={[MOD_COLOR.email, MOD_COLOR.voice, MOD_COLOR.document, C.xmodal][i % 4]} />
                  ))}
                </LineChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <NotEvaluated what="ROC curves" />
          )}
        </Panel>
      </div>

      <Panel>
        <PanelHeader
          eyebrow="Model evaluation"
          title={evalSource ? `Results loaded from ${evalSource}` : 'No evaluation results have been loaded'}
          actions={
            <>
              <input ref={fileRef} type="file" accept=".json,application/json" hidden onChange={(e) => loadEvals(e.target.files?.[0])} />
              <Button size="xs" variant="secondary" icon={<FileUp size={12} />} onClick={() => fileRef.current?.click()}>
                Load evaluation JSON
              </Button>
              {evalSource && (
                <Button size="xs" variant="ghost" onClick={() => { setEvals(EVAL_SLOTS); setEvalSource(null) }}>
                  Clear
                </Button>
              )}
            </>
          }
        />
        <table className="w-full text-[12.5px]">
          <thead className="text-left text-[10.5px] uppercase tracking-wider text-tx-3">
            <tr className="border-b border-line">
              <th className="px-4 py-2 font-medium">Module</th>
              <th className="px-2 py-2 font-medium">Metric</th>
              <th className="px-2 py-2 font-medium">Dataset</th>
              <th className="px-4 py-2 text-right font-medium">Value</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {evals.map((e, i) => (
              <tr key={i}>
                <td className="px-4 py-2.5 text-tx">{e.module}</td>
                <td className="px-2 text-tx-2">{e.metric}</td>
                <td className="px-2 text-tx-3">{e.dataset ?? '—'}</td>
                <td className="px-4 text-right">
                  {e.status === 'evaluated' && e.value != null ? (
                    <span className="num font-mono text-tx">{e.value.toFixed(3)}</span>
                  ) : (
                    <Badge color={C.text3}>
                      <CircleSlash size={10} /> Not evaluated
                    </Badge>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="px-4 py-3 text-[11px] leading-relaxed text-tx-3">
          CyberShield does not display accuracy figures it has not measured. Load a JSON array of <span className="font-mono">{'{ module, metric, value, dataset }'}</span>, or an object <span className="font-mono">{'{ metrics, confusion, roc }'}</span>, produced by your evaluation pipeline.
          <button className="ml-2 inline-flex items-center gap-1 text-cyan hover:underline" onClick={() => download('evaluation-template.json', JSON.stringify(EVAL_SLOTS.map(({ module, metric }) => ({ module, metric, value: null, dataset: '' })), null, 2))}>
            <Download size={11} /> template
          </button>
        </div>
      </Panel>
      <p className="text-[11px] text-tx-3">Operational figures are computed live from the workspace, which currently holds the sample campaigns.</p>
    </div>
  )
}

function Row({ k, v }: { k: string; v: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-line pb-2 last:border-0">
      <span className="text-tx-3">{k}</span>
      <span className="num font-mono text-tx">{v}</span>
    </div>
  )
}

function NotEvaluated({ what }: { what: string }) {
  return (
    <div className="flex flex-col items-center gap-2 px-6 py-10 text-center">
      <Badge color={C.text3}>
        <CircleSlash size={10} /> Not evaluated
      </Badge>
      <p className="max-w-[340px] text-[12px] text-tx-3">No {what} are shown until evaluation results from a labelled test set are loaded below. Nothing here is estimated or invented.</p>
    </div>
  )
}

function ConfusionMatrix({ name, c }: { name: string; c: Confusion }) {
  const total = c.tp + c.fp + c.fn + c.tn || 1
  const cells = [
    ['TP', c.tp, C.ok],
    ['FN', c.fn, C.critical],
    ['FP', c.fp, C.high],
    ['TN', c.tn, C.ok],
  ] as const
  const prec = c.tp + c.fp ? c.tp / (c.tp + c.fp) : 0
  const rec = c.tp + c.fn ? c.tp / (c.tp + c.fn) : 0
  return (
    <div>
      <div className="mb-2 text-[12.5px] font-medium text-tx">{name}</div>
      <div className="grid grid-cols-2 gap-1">
        {cells.map(([l, n, col]) => (
          <div key={l} className="rounded-lg p-2.5 text-center" style={{ background: `${col}${Math.round(20 + (n / total) * 120).toString(16).padStart(2, '0')}` }}>
            <div className="text-[10px] text-tx-2">{l}</div>
            <div className="num font-mono text-[15px] font-semibold text-tx">{n}</div>
          </div>
        ))}
      </div>
      <div className="mt-1.5 text-[11px] text-tx-3">
        precision {prec.toFixed(3)} · recall {rec.toFixed(3)}
      </div>
    </div>
  )
}
