import { useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { CartesianGrid, ComposedChart, Line, Area, ResponsiveContainer, Tooltip, XAxis, YAxis, ReferenceLine } from 'recharts'
import { Calculator, ChevronDown, FlaskConical, RotateCcw } from 'lucide-react'
import { Badge, Button, KeyValue, Panel, PanelHeader } from '@/components/ui/primitives'
import { Slider, Switch, Tip } from '@/components/ui/controls'
import { AnimatedNumber, ModalityIcon, SeverityPill } from '@/components/ui/data'
import { RiskGauge } from '@/components/viz/RiskGauge'
import { FusionFlow } from '@/components/viz/FusionFlow'
import { useApp } from '@/store/app'
import { useCampaign, useCampaignEvents, useRisk } from '@/store/selectors'
import { fuse } from '@/domain/risk'
import { MODALITIES, type DecisionAction, type Modality } from '@/domain/types'
import { C, MOD_COLOR, MOD_LABEL } from '@/lib/theme'
import { cn, formatINR, formatPct } from '@/lib/utils'

const LEVELS: DecisionAction[] = ['Monitor', 'Alert Investigator', 'Hold Transaction', 'Block', 'Hold & Freeze']

function DecisionLadder({ action, score }: { action: DecisionAction | null; score?: number }) {
  return (
    <div className="space-y-1.5">
      {LEVELS.map((l, i) => {
        const on = l === action
        const c = [C.ok, C.info, C.high, C.critical, C.critical][i]
        return (
          <div key={l} className={cn('flex items-center gap-3 rounded-lg border px-3 py-2 text-[12.5px] transition-colors', on ? 'bg-surface-3' : 'border-transparent')} style={{ borderColor: on ? `${c}66` : undefined }}>
            <span className="size-2 rounded-full" style={{ background: on ? c : 'var(--line-strong)', boxShadow: on ? `0 0 10px ${c}` : undefined }} />
            <span className={on ? 'font-semibold text-tx' : 'text-tx-3'}>{l}</span>
            {on && score != null && <span className="num ml-auto font-mono text-[11px] text-tx-3">centroid {score.toFixed(1)}</span>}
          </div>
        )
      })}
    </div>
  )
}

export function RiskView({ view }: { view: 'assessment' | 'whatif' }) {
  const cid = useApp((s) => s.activeCampaignId)
  const settings = useApp((s) => s.settings)
  const campaign = useCampaign(cid)
  const events = useCampaignEvents(cid)
  const risk = useRisk(cid)
  const [inspect, setInspect] = useState(false)

  // what-if state (never written back to the investigation)
  const base = useMemo(() => {
    const p: Record<Modality, number> = { email: 0.5, voice: 0.5, document: 0.5 }
    const on: Record<Modality, boolean> = { email: false, voice: false, document: false }
    for (const m of MODALITIES)
      if (risk?.probabilities[m] != null) {
        p[m] = risk.probabilities[m]!
        on[m] = true
      }
    return { p, on, asset: campaign?.transaction.assetValue ?? 250_000, ce: campaign?.transaction.controlEffectiveness ?? 0.1, crit: campaign?.transaction.criticality ?? 0.6, fp: campaign?.transaction.falsePositiveCost ?? 15_000, lambda: settings.lambda }
  }, [risk, campaign, settings.lambda])
  const [wi, setWi] = useState<typeof base | null>(null)
  const w = wi ?? base
  const sim = fuse(
    { probabilities: Object.fromEntries(MODALITIES.filter((m) => w.on[m]).map((m) => [m, w.p[m]])), assetValue: w.asset, controlEffectiveness: w.ce, criticality: w.crit, falsePositiveCost: w.fp },
    { ...settings, lambda: w.lambda },
  )
  const set = (patch: Partial<typeof base>) => setWi({ ...w, ...patch })

  const evolution = useMemo(() => {
    if (!campaign) return []
    const scored = [...events].filter((e) => e.detection.probability != null).sort((a, b) => (a.timestamp < b.timestamp ? -1 : 1))
    const out: { step: string; p: number; el: number }[] = [{ step: 'Start', p: 0, el: 0 }]
    const probs: Partial<Record<Modality, number>> = {}
    for (const e of scored) {
      probs[e.modality] = Math.max(probs[e.modality] ?? 0, e.detection.probability!)
      const r = fuse({ probabilities: { ...probs }, assetValue: campaign.transaction.assetValue, controlEffectiveness: campaign.transaction.controlEffectiveness, criticality: campaign.transaction.criticality, falsePositiveCost: campaign.transaction.falsePositiveCost }, settings)
      out.push({ step: `+ ${MOD_LABEL[e.modality]}`, p: r.pReported, el: r.expectedLoss })
    }
    return out
  }, [events, campaign, settings])

  if (!campaign || !risk) return null
  const t = campaign.transaction

  return (
    <div className="space-y-4">
      {view === 'assessment' && (<>
      <div className="grid gap-4 xl:grid-cols-12">
        <Panel className="xl:col-span-4" glow={C.critical}>
          <PanelHeader eyebrow="Actual investigation result" title={`${campaign.id} campaign probability`} actions={<SeverityPill s={risk.severity} />} />
          <div className="flex flex-col items-center p-4">
            <RiskGauge value={risk.pReported} assessed={risk.assessed} size={240} threshold={settings.thresholds.alertProbability} />
            {!risk.assessed && <div className="text-[12px] text-tx-3">{risk.reason}</div>}
            <div className="mt-1 w-full space-y-0.5">
              <KeyValue k="Expected loss" v={<span className="num font-display text-[20px] font-semibold text-tx">{risk.assessed ? <AnimatedNumber value={risk.expectedLoss} format={formatINR} /> : '—'}</span>} />
              <KeyValue k="Transaction exposure" v={formatINR(t.assetValue)} />
              <KeyValue k="Control effectiveness" v={formatPct(t.controlEffectiveness)} />
              <KeyValue k="Asset criticality" v={t.criticality.toFixed(2)} />
              <KeyValue k="Est. false-positive cost" v={formatINR(t.falsePositiveCost)} />
            </div>
          </div>
        </Panel>

        <Panel className="xl:col-span-8">
          <PanelHeader eyebrow="Evidence fusion" title="Reliability weighting → Noisy-OR → corroboration → P* → expected loss" actions={<Button size="xs" variant="ghost" icon={<Calculator size={12} />} onClick={() => setInspect(!inspect)}>Calculation inspector</Button>} />
          <div className="px-4 pt-3">
            <FusionFlow risk={risk} />
          </div>
          <AnimatePresence>
            {inspect && (
              <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden border-t border-line">
                <div className="grid gap-3 p-4 font-mono text-[11.5px] leading-[1.9] md:grid-cols-3">
                  <div className="rounded-lg border border-line bg-bg-2/60 p-3">
                    <div className="text-tx-3">P_c = 1 − Π(1 − w_k·p_k)</div>
                    {risk.modalities.map((m) => (
                      <div key={m}>
                        <span style={{ color: MOD_COLOR[m] }}>{m}</span>: 1 − {risk.weights[m].toFixed(2)}×{risk.probabilities[m]!.toFixed(2)} = {(1 - risk.weights[m] * risk.probabilities[m]!).toFixed(4)}
                      </div>
                    ))}
                    <div className="mt-1 border-t border-line pt-1 text-xmodal">P_c = {risk.pc.toFixed(4)}</div>
                  </div>
                  <div className="rounded-lg border border-line bg-bg-2/60 p-3">
                    <div className="text-tx-3">P* = min(1, P_c·(1 + λ(m − 1)))</div>
                    <div>λ = {risk.lambda} · m = {risk.modalities.length}</div>
                    <div>
                      {risk.pc.toFixed(4)} × {(1 + risk.lambda * (risk.modalities.length - 1)).toFixed(2)} = {risk.pStar.toFixed(4)}
                    </div>
                    <div className="mt-1 border-t border-line pt-1 text-xmodal">P* reported = {risk.pReported.toFixed(2)}</div>
                  </div>
                  <div className="rounded-lg border border-line bg-bg-2/60 p-3">
                    <div className="text-tx-3">EL = P* × Asset × (1 − CE)</div>
                    <div>
                      {risk.pReported.toFixed(2)} × {formatINR(t.assetValue)} × {(1 - t.controlEffectiveness).toFixed(2)}
                    </div>
                    <div className="mt-1 border-t border-line pt-1 text-high">EL = {formatINR(risk.expectedLoss)}</div>
                    <div className="mt-1 text-tx-3">EL {risk.expectedLoss > t.falsePositiveCost ? '>' : '≤'} FP cost {formatINR(t.falsePositiveCost)}</div>
                  </div>
                  <div className="text-[10.5px] text-tx-3 md:col-span-3">Reliability weights w and corroboration λ are documented sample parameters (Settings → Module reliability) chosen to reproduce the disclosure's worked example; in production they are learned by maximum likelihood.</div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </Panel>
      </div>

      <div className="grid gap-4 xl:grid-cols-12">
        <Panel className="xl:col-span-4">
          <PanelHeader eyebrow="Mamdani fuzzy inference" title="Recommended response" actions={risk.decision && <Badge color={risk.decision.costJustified ? C.ok : C.warn}>{risk.decision.costJustified ? 'Cost-justified' : 'Below FP cost'}</Badge>} />
          <div className="p-4">
            <DecisionLadder action={risk.decision?.action ?? null} score={risk.decision?.score} />
            {risk.decision && (
              <div className="mt-4">
                <div className="eyebrow mb-1.5 text-[9.5px]">Fired rules</div>
                <ul className="space-y-1">
                  {risk.decision.firedRules.slice(0, 4).map((r) => (
                    <li key={r.rule} className="flex items-center gap-2 text-[11px]">
                      <span className="h-1 rounded-full bg-high" style={{ width: `${r.strength * 40}px` }} />
                      <span className="num font-mono text-tx-3">{r.strength.toFixed(2)}</span>
                      <span className="truncate text-tx-2">{r.rule}</span>
                    </li>
                  ))}
                </ul>
                <div className="mt-3 text-[10.5px] text-tx-3">Reference implementation; membership functions are demonstration parameters.</div>
              </div>
            )}
          </div>
        </Panel>

        <Panel className="xl:col-span-4">
          <PanelHeader eyebrow="Leave-one-out" title="Modality contribution to P*" />
          <div className="space-y-3 p-4">
            {MODALITIES.map((m) => {
              const c = risk.contributions.find((x) => x.modality === m)
              return (
                <div key={m}>
                  <div className="flex items-center justify-between text-[12px]">
                    <span className="flex items-center gap-2">
                      <ModalityIcon m={m} size={13} /> {MOD_LABEL[m]}
                    </span>
                    <span className="num font-mono text-tx-2">{c ? `+${(c.leaveOneOut * 100).toFixed(1)} pts` : 'missing'}</span>
                  </div>
                  <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-surface-3">
                    <motion.div className="h-full rounded-full" style={{ background: MOD_COLOR[m] }} initial={{ width: 0 }} animate={{ width: c ? `${Math.min(100, c.leaveOneOut * 250)}%` : 0 }} />
                  </div>
                </div>
              )
            })}
            <p className="pt-1 text-[11px] text-tx-3">Drop in P* if the modality were removed. Missing modalities are excluded, never imputed.</p>
          </div>
        </Panel>

        <Panel className="xl:col-span-4">
          <PanelHeader eyebrow="Risk evolution" title="P* and expected loss as evidence joins" />
          <div className="h-[250px] p-2">
            <ResponsiveContainer>
              <ComposedChart data={evolution} margin={{ left: -10, right: 4, top: 10 }}>
                <defs>
                  <linearGradient id="ev-el" x1="0" x2="0" y1="0" y2="1">
                    <stop offset="0" stopColor={C.high} stopOpacity={0.35} />
                    <stop offset="1" stopColor={C.high} stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="var(--line)" strokeDasharray="2 4" vertical={false} />
                <XAxis dataKey="step" tick={{ fill: 'var(--tx-3)', fontSize: 10 }} axisLine={false} tickLine={false} />
                <YAxis yAxisId="p" domain={[0, 1]} tick={{ fill: 'var(--tx-3)', fontSize: 10 }} axisLine={false} tickLine={false} />
                <YAxis yAxisId="el" orientation="right" tickFormatter={(v) => `${Math.round(v / 1000)}k`} tick={{ fill: 'var(--tx-3)', fontSize: 10 }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ background: 'var(--surface)', border: '1px solid var(--line-strong)', borderRadius: 8, fontSize: 12 }} formatter={(v, n) => (n === 'el' ? formatINR(Number(v)) : Number(v).toFixed(2))} />
                <ReferenceLine yAxisId="p" y={settings.thresholds.alertProbability} stroke="var(--tx-3)" strokeDasharray="3 3" label={{ value: 'alert', fill: 'var(--tx-3)', fontSize: 9, position: 'insideTopLeft' }} />
                <Area yAxisId="el" dataKey="el" type="monotone" stroke={C.high} fill="url(#ev-el)" strokeWidth={1.5} />
                <Line yAxisId="p" dataKey="p" type="monotone" stroke={C.critical} strokeWidth={2} dot={{ r: 3, fill: C.critical }} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </Panel>
      </div>

      </>)}
      {view === 'whatif' && (<>
      <Panel className="border-dashed !border-info/40" glow={C.info}>
        <PanelHeader
          icon={<FlaskConical size={14} />}
          eyebrow="What-if simulator · simulated policy"
          title="Explore how evidence and controls change the outcome"
          actions={
            <>
              <Badge color={C.info} dot>
                Does not alter the investigation
              </Badge>
              <Button size="xs" variant="ghost" icon={<RotateCcw size={12} />} onClick={() => setWi(null)}>
                Reset to actual
              </Button>
            </>
          }
        />
        <div className="grid gap-6 p-4 lg:grid-cols-[1.4fr_1fr]">
          <div className="grid gap-5 sm:grid-cols-2">
            {MODALITIES.map((m) => (
              <div key={m} className={cn('rounded-xl border border-line p-3', !w.on[m] && 'opacity-60')}>
                <div className="mb-2 flex items-center justify-between">
                  <span className="flex items-center gap-2 text-[12.5px] font-medium">
                    <ModalityIcon m={m} size={13} /> {MOD_LABEL[m]} p
                  </span>
                  <Switch checked={w.on[m]} onChange={(v) => set({ on: { ...w.on, [m]: v } })} label={`Include ${m}`} />
                </div>
                <div className="flex items-center gap-3">
                  <Slider value={w.p[m]} onChange={(v) => set({ p: { ...w.p, [m]: v } })} color={MOD_COLOR[m]} disabled={!w.on[m]} label={`${m} probability`} />
                  <input type="number" min={0} max={1} step={0.01} value={w.p[m]} onChange={(e) => set({ p: { ...w.p, [m]: Math.min(1, Math.max(0, +e.target.value)) } })} className="num h-7 w-16 rounded-md border border-line bg-bg-2 px-1.5 text-right font-mono text-[12px]" aria-label={`${m} probability value`} />
                </div>
              </div>
            ))}
            <div className="rounded-xl border border-line p-3">
              <div className="mb-2 text-[12.5px] font-medium">Corroboration λ</div>
              <div className="flex items-center gap-3">
                <Slider value={w.lambda} max={0.3} onChange={(v) => set({ lambda: v })} color={C.xmodal} label="lambda" />
                <span className="num w-12 text-right font-mono text-[12px]">{w.lambda.toFixed(2)}</span>
              </div>
            </div>
            <div className="rounded-xl border border-line p-3">
              <div className="mb-2 text-[12.5px] font-medium">Asset value (₹)</div>
              <input type="number" min={0} step={10000} value={w.asset} onChange={(e) => set({ asset: Math.max(0, +e.target.value) })} className="num h-8 w-full rounded-md border border-line bg-bg-2 px-2 font-mono text-[12.5px]" aria-label="Asset value" />
            </div>
            <div className="rounded-xl border border-line p-3">
              <div className="mb-2 flex justify-between text-[12.5px] font-medium">
                Control effectiveness <span className="num font-mono text-tx-3">{formatPct(w.ce)}</span>
              </div>
              <Slider value={w.ce} onChange={(v) => set({ ce: v })} color={C.ok} label="Control effectiveness" />
            </div>
            <div className="rounded-xl border border-line p-3">
              <div className="mb-2 flex justify-between text-[12.5px] font-medium">
                Asset criticality <span className="num font-mono text-tx-3">{w.crit.toFixed(2)}</span>
              </div>
              <Slider value={w.crit} onChange={(v) => set({ crit: v })} color={C.high} label="Criticality" />
            </div>
          </div>
          <div className="flex flex-col items-center justify-center rounded-xl border border-line bg-bg-2/50 p-4">
            <RiskGauge value={sim.pReported} assessed={sim.assessed} size={220} sub="Simulated P*" />
            <div className="num font-display text-[26px] font-semibold">{sim.assessed ? formatINR(sim.expectedLoss) : '—'}</div>
            <div className="text-[11px] text-tx-3">simulated expected loss</div>
            <div className="mt-3 flex flex-wrap items-center justify-center gap-2 text-[12px]">
              <span className="text-tx-3">Decision</span>
              <span className="font-semibold text-high">{sim.decision?.action ?? '—'}</span>
              {risk.assessed && sim.assessed && (
                <Tip content="Difference from the actual investigation result">
                  <span className="num rounded bg-surface-3 px-1.5 font-mono text-[11px]" style={{ color: sim.expectedLoss >= risk.expectedLoss ? C.critical : C.ok }}>
                    {sim.expectedLoss >= risk.expectedLoss ? '+' : '−'}
                    {formatINR(Math.abs(sim.expectedLoss - risk.expectedLoss))}
                  </span>
                </Tip>
              )}
            </div>
            <div className="mt-2 text-[11px] text-tx-3">
              FP cost {formatINR(w.fp)} · {sim.expectedLoss > w.fp ? 'blocking is cost-justified' : 'blocking not cost-justified'}
            </div>
          </div>
        </div>
      </Panel>
      </>)}
      <div className="flex items-center gap-1 text-[11px] text-tx-3">
        <ChevronDown size={12} /> Weights: email {settings.weights.email} · voice {settings.weights.voice} · document {settings.weights.document} · λ {settings.lambda}
      </div>
    </div>
  )
}
