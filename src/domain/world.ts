/* ------------------------------------------------------------------ */
/* World state + deterministic stage machine.                          */
/* The simulator, the seed data and agent runs all use these steps,    */
/* so every page reads one consistent, connected dataset.              */
/* ------------------------------------------------------------------ */
import type {
  AgentAction,
  AgentInvestigation,
  ApprovalRequest,
  Campaign,
  DetectionEvent,
  Entity,
  EvidenceArtifact,
  LedgerRecord,
  Notification,
  Settings,
  SimulationEvent,
  ThreatHypothesis,
  TimelineEvent,
  Tier,
} from './types'
import { assessCampaign, isolatedBand } from './risk'
import { buildCampaignGraph, correlationConfidence } from './graph'
import { appendRecord, makeArtifact } from './ledger'
import { sha256 } from '@/lib/sha256'
import { formatINR } from '@/lib/utils'
import type { ScenarioSpec } from './scenarios'
import { coordinatedSpec, forgerySpec, incompleteSpec, legitSpec, phishingSpec, voiceSpec } from './scenarios'

export interface World {
  campaigns: Record<string, Campaign>
  events: Record<string, DetectionEvent>
  entities: Record<string, Entity>
  artifacts: Record<string, EvidenceArtifact>
  ledger: Record<string, LedgerRecord[]>
  actions: Record<string, AgentAction>
  approvals: Record<string, ApprovalRequest>
  runs: Record<string, AgentInvestigation>
  notifications: Notification[]
}

export const emptyWorld = (): World => ({ campaigns: {}, events: {}, entities: {}, artifacts: {}, ledger: {}, actions: {}, approvals: {}, runs: {}, notifications: [] })

export interface Step extends SimulationEvent {
  durationMs: number
  /** returns false while the step must wait (e.g. pending human approval) */
  ready?: (w: World) => boolean
  /** runs when the step starts (before its duration elapses) */
  onBegin?: (w: World) => World
  apply: (w: World, s: Settings) => World
}

const addMin = (iso: string, m: number) => new Date(new Date(iso).getTime() + m * 60_000).toISOString()

/* ------------------------- immutable helpers ----------------------- */
function patchCampaign(w: World, id: string, fn: (c: Campaign) => Campaign): World {
  const c = w.campaigns[id]
  return c ? { ...w, campaigns: { ...w.campaigns, [id]: fn(c) } } : w
}
function addTimeline(w: World, id: string, t: Omit<TimelineEvent, 'id'>): World {
  return patchCampaign(w, id, (c) => ({ ...c, lastActivity: t.at > c.lastActivity ? t.at : c.lastActivity, timeline: [...c.timeline, { ...t, id: `${id}-T${c.timeline.length + 1}` }] }))
}
function notify(w: World, n: Omit<Notification, 'id' | 'read'>): World {
  return { ...w, notifications: [{ ...n, id: `N-${sha256(n.title + n.at).slice(0, 8)}`, read: false }, ...w.notifications].slice(0, 60) }
}
/** Preserve an artefact and write a hash-chained ledger record. */
export function preserve(
  w: World,
  campaignId: string,
  art: { id: string; kind: EvidenceArtifact['kind']; title: string; mime: string; content: string; size?: number; origin?: EvidenceArtifact['origin'] },
  rec: { at: string; summary: string; actor: string; actorType: LedgerRecord['actorType']; modelVersion?: string; score?: number },
): World {
  const artifact = makeArtifact({ ...art, campaignId, createdAt: rec.at, origin: art.origin ?? 'synthetic-demo' })
  const chain = w.ledger[campaignId] ?? []
  const record = appendRecord(chain, {
    campaignId,
    category: art.kind,
    artifactId: artifact.id,
    artifactHash: artifact.sha256,
    summary: rec.summary,
    actor: rec.actor,
    actorType: rec.actorType,
    modelVersion: rec.modelVersion,
    score: rec.score,
    timestamp: rec.at,
  })
  return { ...w, artifacts: { ...w.artifacts, [artifact.id]: artifact }, ledger: { ...w.ledger, [campaignId]: [...chain, record] } }
}

function mergeEntities(w: World, ents: Entity[]): World {
  const entities = { ...w.entities }
  for (const e of ents) {
    const prev = entities[e.id]
    entities[e.id] = prev
      ? { ...prev, firstSeen: prev.firstSeen < e.firstSeen ? prev.firstSeen : e.firstSeen, lastSeen: prev.lastSeen > e.lastSeen ? prev.lastSeen : e.lastSeen }
      : e
  }
  return { ...w, entities }
}

/* --------------------------- agent planning ------------------------ */
export interface PlannedAction {
  tool: string
  label: string
  tier: Tier
  reversible: boolean
  input: string
}

/** Builds an ordered plan from the permissioned tool catalogue. */
export function agentPlan(campaign: Campaign, decision: string | null, pStar: number, hasEmail: boolean): PlannedAction[] {
  const plan: PlannedAction[] = [
    { tool: 'forensics.package', label: 'Generate forensic package', tier: 0, reversible: true, input: 'Headers · spectrogram evidence · tamper heat-map · graph' },
  ]
  const level = ['Monitor', 'Alert Investigator', 'Hold Transaction', 'Block', 'Hold & Freeze'].indexOf(decision ?? 'Monitor')
  if (level >= 1) plan.push({ tool: 'case.alert', label: 'Alert investigator', tier: 0, reversible: true, input: `Notify ${campaign.assignee} · priority ${level >= 2 ? 'P1' : 'P2'}` })
  if (hasEmail && pStar >= 0.5) plan.push({ tool: 'mail.quarantine', label: 'Quarantine related messages', tier: 1, reversible: true, input: 'Message-IDs from campaign email events' })
  if (level >= 2 && campaign.transaction.amount > 0)
    plan.push({ tool: 'payment.hold', label: `Hold transaction ${campaign.transaction.reference.split(' ')[0]}`, tier: 1, reversible: true, input: `${formatINR(campaign.transaction.amount)} · pending release` })
  if (level >= 2 && campaign.transaction.beneficiaryNovel)
    plan.push({ tool: 'account.freeze', label: 'Freeze beneficiary account & block payee', tier: 2, reversible: false, input: 'Beneficiary from campaign graph' })
  plan.push({ tool: 'report.draft', label: 'Draft incident report', tier: 0, reversible: true, input: 'Campaign object · risk · actions' })
  return plan
}

export function genericHypotheses(campaign: Campaign, pStar: number): ThreatHypothesis[] {
  return [
    { id: 'h1', title: `${campaign.attackType || 'Coordinated fraud'} campaign`, confidence: pStar, supporting: [{ text: 'Fused multimodal probability' }], contradicting: [], missing: [], checks: ['Out-of-band verification'] },
    { id: 'h2', title: 'Legitimate activity', confidence: 1 - pStar, supporting: [], contradicting: [{ text: 'Detector evidence present' }], missing: [], checks: [] },
  ]
}

/* --------------------------- step builder -------------------------- */
const stage = (n: number, title: string, caption: string, phase: SimulationEvent['phase'], extra: Partial<Step> = {}): Omit<Step, 'apply'> => ({
  stage: n, title, caption, phase, durationMs: 1600, ...extra,
})

/**
 * The 18-stage investigation sequence. Stages for absent modalities are kept
 * (marked skipped) so evaluators see what evidence is missing.
 */
export function buildSteps(spec: ScenarioSpec): Step[] {
  const cid = spec.campaignId
  const byMod = (m: string) => spec.events.find((e) => e.modality === m)
  const allMod = (m: string) => spec.events.filter((e) => e.modality === m)
  const lastEventAt = spec.events.reduce((a, e) => (e.timestamp > a ? e.timestamp : a), spec.events[0].timestamp)
  const T = (min: number) => addMin(lastEventAt, min)
  const runId = `RUN-${cid}`

  const ingest = (w0: World, ev: ScenarioSpec['events'][number]) => {
    let w = w0
    if (!w.campaigns[cid]) {
      w = {
        ...w,
        campaigns: {
          ...w.campaigns,
          [cid]: {
            id: cid, ...spec.campaign, status: 'new', createdAt: ev.timestamp, lastActivity: ev.timestamp, eventIds: [], transaction: spec.transaction, timeline: [],
            progress: { entitiesLinked: false, edgesFormed: false, clusterFormed: false, riskComputed: false }, origin: spec.origin ?? 'synthetic-demo', scenarioId: spec.id,
          },
        },
      }
    }
    w = mergeEntities(w, spec.entities.filter((e) => ev.entityIds.includes(e.id) || spec.entities.some((x) => x.resembles?.entityId === e.id && ev.entityIds.includes(x.id))))
    const artifactId = `${ev.id}-A`
    const event: DetectionEvent = { ...ev, campaignId: cid, artifactId, detection: { ...ev.detection, status: 'pending', probability: null } }
    delete (event as Partial<typeof ev>).artifact
    w = { ...w, events: { ...w.events, [ev.id]: event } }
    w = patchCampaign(w, cid, (c) => ({ ...c, eventIds: [...c.eventIds, ev.id] }))
    w = preserve(w, cid, { id: artifactId, kind: ev.modality === 'email' ? 'email' : ev.modality === 'voice' ? 'audio' : 'document', ...ev.artifact, origin: spec.origin }, {
      at: ev.timestamp, summary: `Original ${ev.modality} artefact hashed before processing`, actor: 'ingest-service', actorType: 'system',
    })
    w = addTimeline(w, cid, { at: ev.timestamp, kind: ev.modality, label: ev.title, detail: ev.channel, refIds: [ev.id] })
    return w
  }
  const analyse = (w0: World, ev: ScenarioSpec['events'][number]) => {
    let w = w0
    const at = addMin(ev.timestamp, 1)
    w = { ...w, events: { ...w.events, [ev.id]: { ...w.events[ev.id], detection: { ...ev.detection, analysedAt: at } } } }
    w = preserve(w, cid, { id: `${ev.id}-OUT`, kind: 'detector-output', title: `${ev.detection.modelId} output`, mime: 'application/json', content: JSON.stringify(ev.detection) }, {
      at, summary: ev.detection.status === 'complete' ? `${ev.modality} detector scored ${ev.detection.probability?.toFixed(2)}` : `${ev.modality} detector unavailable — event left unscored`,
      actor: ev.detection.modelId, actorType: 'module', modelVersion: ev.detection.modelVersion, score: ev.detection.probability ?? undefined,
    })
    if (ev.detection.status === 'complete' && ev.detection.probability != null) {
      w = addTimeline(w, cid, { at, kind: ev.modality, label: `${ev.modality} scored ${(ev.detection.probability * 100).toFixed(0)}% — ${isolatedBand(ev.detection.probability)} alone`, refIds: [ev.id], value: ev.detection.probability })
    } else {
      w = addTimeline(w, cid, { at, kind: ev.modality, label: `${ev.modality} detector unavailable — not scored`, refIds: [ev.id] })
    }
    return w
  }

  const modalityStep = (n: number, m: 'email' | 'voice' | 'document', both: boolean, title: string, caption: string): Step => {
    const ev = byMod(m)
    if (!ev) return { ...stage(n, title, `No ${m} evidence in this scenario`, 'ingest', { modality: m, skipped: true, durationMs: 500 }), apply: (w) => w }
    return {
      ...stage(n, title, caption, both ? 'detect' : 'ingest', { modality: m, durationMs: 1900 }),
      apply: (w) => allMod(m).reduce((x, e) => (both ? analyse(ingest(x, e), e) : ingest(x, e)), w),
    }
  }

  const steps: Step[] = [
    byMod('email')
      ? { ...stage(1, 'Email enters the system', 'Suspicious message journaled and hashed', 'ingest', { modality: 'email' }), apply: (w) => allMod('email').reduce(ingest, w) }
      : { ...stage(1, 'Email enters the system', 'No email evidence in this scenario', 'ingest', { modality: 'email', skipped: true, durationMs: 500 }), apply: (w) => w },
    byMod('email')
      ? { ...stage(2, 'Email intelligence', 'Headers, authentication, intent and entities', 'detect', { modality: 'email' }), apply: (w) => allMod('email').reduce(analyse, w) }
      : { ...stage(2, 'Email intelligence', 'Skipped — no email', 'detect', { modality: 'email', skipped: true, durationMs: 400 }), apply: (w) => w },
    modalityStep(3, 'voice', true, 'Voice call analysed', 'Waveform, spectro-temporal artefacts, speaker drift'),
    modalityStep(4, 'document', true, 'Identity document screened', 'Forensic regions, OCR, MRZ, cross-field checks'),
    {
      ...stage(5, 'Signals stay isolated', 'Each module alone reports only its own band', 'detect', { durationMs: 1500 }),
      apply: (w) => {
        const bands = spec.events.filter((e) => e.detection.probability != null).map((e) => `${e.modality} ${isolatedBand(e.detection.probability!)}`)
        return addTimeline(w, cid, { at: addMin(lastEventAt, 2), kind: 'campaign', label: 'Siloed view', detail: bands.join(' · ') || 'No scored evidence', refIds: [] })
      },
    },
    {
      ...stage(6, 'Shared identifiers discovered', 'Normalised entities match across channels', 'correlate'),
      apply: (w, s) => {
        let x = patchCampaign(w, cid, (c) => ({ ...c, progress: { ...c.progress, entitiesLinked: true } }))
        const g = buildCampaignGraph(x.campaigns[cid], Object.values(x.events), Object.values(x.entities), s.tauHours)
        const shared = g.nodes.filter((n) => n.kind === 'entity' && g.edges.filter((e) => e.target === n.id && e.kind === 'extracted').length > 1)
        x = addTimeline(x, cid, { at: T(3), kind: 'correlation', label: shared.length ? `${shared.length} shared identifiers` : 'No shared identifiers', detail: shared.map((n) => n.label).join(' · '), refIds: shared.map((n) => n.id) })
        return x
      },
    },
    {
      ...stage(7, 'Weighted correlation edges', 'w = s · exp(−|Δt| / τ)', 'correlate'),
      apply: (w, s) => {
        let x = patchCampaign(w, cid, (c) => ({ ...c, progress: { ...c.progress, edgesFormed: true } }))
        const g = buildCampaignGraph(x.campaigns[cid], Object.values(x.events), Object.values(x.entities), s.tauHours)
        const links = g.edges.filter((e) => e.kind === 'identifier' || e.kind === 'temporal')
        x = preserve(x, cid, { id: `${cid}-GRAPH`, kind: 'graph-record', title: 'Correlation edge set', mime: 'application/json', content: JSON.stringify(links.map((l) => ({ s: l.source, t: l.target, w: +l.weight.toFixed(4), sim: l.similarity, dt: +l.dtHours.toFixed(2) }))) }, {
          at: T(4), summary: `${links.length} weighted correlation edges (τ=${s.tauHours} h)`, actor: 'correlation-engine', actorType: 'module', modelVersion: 'rules-1.0 + gnn-demo',
        })
        return addTimeline(x, cid, { at: T(4), kind: 'correlation', label: `${links.length} weighted edges formed`, detail: links.map((l) => `w=${l.weight.toFixed(2)}`).join(' · '), refIds: links.flatMap((l) => [l.source, l.target]) })
      },
    },
    {
      ...stage(8, 'Unified campaign formed', 'Connected component matches the BEC rule layer', 'correlate', { durationMs: 2000 }),
      apply: (w, s) => {
        const evCount = spec.events.length
        let x = patchCampaign(w, cid, (c) => ({ ...c, status: 'investigating', progress: { ...c.progress, clusterFormed: true } }))
        const conf = correlationConfidence(buildCampaignGraph(x.campaigns[cid], Object.values(x.events), Object.values(x.entities), s.tauHours))
        x = addTimeline(x, cid, { at: T(5), kind: 'campaign', label: evCount > 1 ? `${evCount} signals → 1 campaign` : 'Single-event case opened', detail: `Correlation confidence ${(conf * 100).toFixed(0)}%`, refIds: [cid], value: conf })
        return notify(x, { at: T(5), title: `${cid} ${evCount > 1 ? 'campaign formed' : 'case opened'}`, detail: spec.campaign.name, level: evCount > 1 ? 'high' : 'info', href: `/investigations/${cid}` })
      },
    },
    {
      ...stage(9, 'Evidence fusion', 'Noisy-OR with reliability weights + corroboration', 'risk'),
      apply: (w, s) => {
        let x = patchCampaign(w, cid, (c) => ({ ...c, progress: { ...c.progress, riskComputed: true } }))
        const r = assessCampaign(x.campaigns[cid], Object.values(x.events), s)
        x = preserve(x, cid, { id: `${cid}-RISK`, kind: 'risk-calc', title: 'Risk calculation', mime: 'application/json', content: JSON.stringify({ p: r.probabilities, w: r.weights, lambda: r.lambda, pc: r.pc, pStar: r.pReported, el: r.expectedLoss }) }, {
          at: T(6), summary: r.assessed ? `P* = ${r.pReported.toFixed(2)} over ${r.modalities.length} modalities` : 'Unassessed — no scored evidence', actor: 'risk-engine', actorType: 'module', modelVersion: 'noisy-or-1.0', score: r.pReported,
        })
        return addTimeline(x, cid, { at: T(6), kind: 'risk', label: r.assessed ? `Fused probability ${(r.pReported * 100).toFixed(0)}%` : 'Risk unassessed', detail: r.modalities.join(' + '), refIds: [cid], value: r.pReported })
      },
    },
    {
      ...stage(10, 'Expected financial loss', 'EL = P* × value × (1 − control effectiveness)', 'risk'),
      apply: (w, s) => {
        const r = assessCampaign(w.campaigns[cid], Object.values(w.events), s)
        let x = addTimeline(w, cid, { at: T(7), kind: 'risk', label: `Expected loss ${formatINR(r.expectedLoss)}`, detail: r.decision ? `Recommendation: ${r.decision.action}` : undefined, refIds: [cid], value: r.expectedLoss })
        if (r.decision && r.decision.action !== 'Monitor') x = notify(x, { at: T(7), title: `${formatINR(r.expectedLoss)} at risk`, detail: `${cid} · ${r.decision.action}`, level: r.severity === 'critical' ? 'critical' : 'high', href: '/risk/assessment' })
        return x
      },
    },
    {
      ...stage(11, 'Agent hypothesises', 'Ranked explanations with evidence for and against', 'agent'),
      apply: (w, s) => {
        const r = assessCampaign(w.campaigns[cid], Object.values(w.events), s)
        const hyps = spec.hypotheses.length ? spec.hypotheses : genericHypotheses(w.campaigns[cid], r.pReported)
        const run: AgentInvestigation = { id: runId, campaignId: cid, stage: 'hypothesise', status: 'running', hypotheses: hyps, actionIds: [], iteration: 1, startedAt: T(8), log: [{ at: T(8), stage: 'hypothesise', text: `${hyps.length} hypotheses ranked; top: ${hyps[0].title}` }] }
        let x: World = { ...w, runs: { ...w.runs, [runId]: run } }
        x = patchCampaign(x, cid, (c) => ({ ...c, agentRunId: runId }))
        return addTimeline(x, cid, { at: T(8), kind: 'agent', label: 'Hypotheses ranked', detail: hyps[0].title, refIds: [cid] })
      },
    },
    {
      ...stage(12, 'Agent plans response', 'Ordered actions from the permissioned catalogue', 'agent'),
      apply: (w, s) => {
        const c = w.campaigns[cid]
        const r = assessCampaign(c, Object.values(w.events), s)
        const plan = agentPlan(c, r.decision?.action ?? null, r.pReported, !!byMod('email'))
        const actions: Record<string, AgentAction> = {}
        plan.forEach((p, i) => {
          const id = `${runId}-A${i + 1}`
          actions[id] = { id, runId, campaignId: cid, ...p, stage: 'act', status: 'queued', simulated: true }
        })
        let x: World = { ...w, actions: { ...w.actions, ...actions } }
        x = { ...x, runs: { ...x.runs, [runId]: { ...x.runs[runId], stage: 'plan', actionIds: Object.keys(actions), log: [...x.runs[runId].log, { at: T(9), stage: 'plan', text: `Plan: ${plan.map((p) => `${p.tool} (T${p.tier})`).join(' → ')}` }] } } }
        return addTimeline(x, cid, { at: T(9), kind: 'agent', label: `Plan with ${plan.length} actions`, detail: plan.map((p) => p.label).join(' · '), refIds: [cid] })
      },
    },
    {
      ...stage(13, 'Permitted actions execute', 'Tier 0 automatic · Tier 1 above confidence policy', 'agent', { durationMs: 2200 }),
      apply: (w, s) => {
        const r = assessCampaign(w.campaigns[cid], Object.values(w.events), s)
        let x = w
        const run = x.runs[runId]
        let k = 0
        for (const id of run.actionIds) {
          const a = x.actions[id]
          const auto = (a.tier === 0 && s.agentPolicy.tier0Auto) || (a.tier === 1 && s.agentPolicy.tier1Auto && r.pReported >= s.thresholds.tier1Confidence)
          if (!auto) continue
          const at = T(10 + k++)
          x = { ...x, actions: { ...x.actions, [id]: { ...a, status: 'executed', startedAt: at, endedAt: addMin(at, 0.5), output: outputFor(a.tool, w.campaigns[cid]) } } }
          x = preserve(x, cid, { id: `${id}-REC`, kind: 'agent-action', title: a.label, mime: 'application/json', content: JSON.stringify({ tool: a.tool, tier: a.tier, at, simulated: true }) }, { at, summary: `T${a.tier} ${a.tool} executed (simulated)`, actor: 'cybershield-agent', actorType: 'agent' })
          x = addTimeline(x, cid, { at, kind: 'agent', label: `${a.label}`, detail: `Tier ${a.tier} · executed`, refIds: [cid] })
        }
        x = { ...x, runs: { ...x.runs, [runId]: { ...x.runs[runId], stage: 'act', log: [...x.runs[runId].log, { at: T(10), stage: 'act', text: `${k} actions executed automatically under policy` }] } } }
        return x
      },
    },
    {
      ...stage(14, 'Human approval requested', 'Tier 2 — and below-threshold Tier 1 — wait for an investigator', 'approval', { durationMs: 1800 }),
      apply: (w, s) => {
        const r = assessCampaign(w.campaigns[cid], Object.values(w.events), s)
        let x = w
        const pending = x.runs[runId].actionIds.map((id) => x.actions[id]).filter((a) => a.status === 'queued' && a.tier >= 1)
        pending.forEach((a, i) => {
          const at = T(14 + i)
          const apId = `APR-${a.id}`
          const req: ApprovalRequest = {
            id: apId, campaignId: cid, actionId: a.id, title: a.label, description: `${a.label} for ${cid}. ${a.input}.`, tier: a.tier, expectedLoss: r.expectedLoss,
            priority: r.severity === 'critical' ? 'P1' : 'P2', recommendation: r.decision?.action ?? 'Review', rationale: rationaleFor(x, cid, r.pReported),
            reversibility: a.reversible ? 'Reversible — can be released by an investigator' : 'Irreversible without bank intervention',
            impact: a.tier === 2 ? 'Beneficiary frozen; vendor payment blocked until cleared' : 'Payment paused pending review',
            policy: a.tier === 2 ? 'Tier 2 — mandatory human approval' : `Tier 1 — P* ${r.pReported.toFixed(2)} below auto-execution threshold ${s.thresholds.tier1Confidence.toFixed(2)}`,
            requestedAt: at, requestedBy: 'cybershield-agent', status: 'requested',
          }
          x = { ...x, approvals: { ...x.approvals, [apId]: req }, actions: { ...x.actions, [a.id]: { ...a, status: 'awaiting-approval', approvalId: apId } } }
          x = addTimeline(x, cid, { at, kind: 'approval', label: `Approval requested: ${a.label}`, detail: req.policy, refIds: [cid] })
          x = notify(x, { at, title: `Approval required · Tier ${a.tier}`, detail: `${a.label} — ${cid}`, level: 'critical', href: '/response' })
        })
        if (pending.length) {
          x = patchCampaign(x, cid, (c) => ({ ...c, status: 'awaiting-approval' }))
          x = { ...x, runs: { ...x.runs, [runId]: { ...x.runs[runId], status: 'awaiting-approval', log: [...x.runs[runId].log, { at: T(14), stage: 'act', text: `${pending.length} action(s) awaiting human approval` }] } } }
        }
        return x
      },
    },
    {
      ...stage(15, 'Authorised execution', 'Executes only what an investigator approved', 'approval', { durationMs: 1800 }),
      ready: (w) => !Object.values(w.approvals).some((a) => a.campaignId === cid && (a.status === 'requested' || a.status === 'more-evidence')),
      onBegin: (w) => ({ ...w, approvals: Object.fromEntries(Object.entries(w.approvals).map(([k, a]) => [k, a.campaignId === cid && a.status === 'approved' ? { ...a, status: 'executing' as const } : a])) }),
      apply: (w) => {
        let x = w
        for (const ap of Object.values(x.approvals).filter((a) => a.campaignId === cid)) {
          const a = x.actions[ap.actionId]
          if (!a) continue
          if (['approved', 'executing', 'executed', 'verified'].includes(ap.status) && !['executed', 'verified'].includes(a.status)) {
            const at = ap.decision?.at ?? T(20)
            x = { ...x, actions: { ...x.actions, [a.id]: { ...a, status: 'executed', startedAt: at, endedAt: addMin(at, 0.5), output: outputFor(a.tool, x.campaigns[cid]) } }, approvals: { ...x.approvals, [ap.id]: { ...ap, status: 'executed' } } }
            x = preserve(x, cid, { id: `${a.id}-REC`, kind: 'agent-action', title: a.label, mime: 'application/json', content: JSON.stringify({ tool: a.tool, tier: a.tier, approvedBy: ap.decision?.by, at, simulated: true }) }, { at, summary: `T${a.tier} ${a.tool} executed after approval (simulated)`, actor: 'cybershield-agent', actorType: 'agent' })
            x = addTimeline(x, cid, { at, kind: 'agent', label: `${a.label}`, detail: 'Executed after approval', refIds: [cid] })
          } else if (ap.status === 'rejected' && a.status !== 'rejected') {
            x = { ...x, actions: { ...x.actions, [a.id]: { ...a, status: 'rejected', output: 'Not executed — rejected by investigator' } } }
          }
        }
        return x
      },
    },
    {
      ...stage(16, 'Outcomes verified', 'Each executed action is independently checked', 'verify', { durationMs: 1900 }),
      apply: (w, s) => {
        let x = w
        const run = x.runs[runId]
        let k = 0
        for (const id of run.actionIds) {
          const a = x.actions[id]
          if (a.status !== 'executed') continue
          const fail = spec.failVerification?.includes(a.tool)
          const at = T(24 + k++)
          x = { ...x, actions: { ...x.actions, [id]: { ...a, status: fail ? 'failed' : 'verified', verification: { status: fail ? 'failed' : 'verified', detail: verifyDetail(a.tool, fail) } } } }
          if (a.approvalId && x.approvals[a.approvalId]) x = { ...x, approvals: { ...x.approvals, [a.approvalId]: { ...x.approvals[a.approvalId], status: fail ? 'failed' : 'verified' } } }
          x = preserve(x, cid, { id: `${id}-VER`, kind: 'verification', title: `Verify ${a.tool}`, mime: 'application/json', content: JSON.stringify({ tool: a.tool, ok: !fail, at }) }, { at, summary: `${a.tool} ${fail ? 'verification FAILED' : 'verified'}`, actor: 'verifier', actorType: 'system' })
        }
        const r = assessCampaign(x.campaigns[cid], Object.values(x.events), s)
        x = { ...x, runs: { ...x.runs, [runId]: { ...x.runs[runId], stage: 'rescore', status: 'running', log: [...x.runs[runId].log, { at: T(24), stage: 'verify', text: `${k} outcomes checked` }, { at: T(25), stage: 'rescore', text: `Re-scored: P* ${r.pReported.toFixed(2)} · residual exposure contained` }] } } }
        return addTimeline(x, cid, { at: T(24), kind: 'verification', label: `${k} actions verified`, refIds: [cid] })
      },
    },
    {
      ...stage(17, 'Evidence ledger sealed', 'Chain root over every artefact and decision', 'evidence'),
      apply: (w) => {
        const chain = w.ledger[cid] ?? []
        const root = sha256(chain.map((r) => r.recordHash).join(''))
        const x = preserve(w, cid, { id: `${cid}-SEAL-${chain.length}`, kind: 'verification', title: 'Case-file chain root', mime: 'text/plain', content: root }, { at: T(30), summary: `Chain root over ${chain.length} records`, actor: 'evidence-layer', actorType: 'system' })
        return addTimeline(x, cid, { at: T(30), kind: 'evidence', label: `Ledger sealed · ${chain.length + 1} records`, detail: `root ${root.slice(0, 12)}…`, refIds: [cid] })
      },
    },
    {
      ...stage(18, 'Investigation summary', 'Campaign closed with a verifiable record', 'summary', { durationMs: 1400 }),
      apply: (w) => {
        const acts = (w.runs[runId]?.actionIds ?? []).map((id) => w.actions[id])
        const held = acts.some((a) => a.tool === 'payment.hold' && a.status === 'verified')
        const status = spec.closedAs === 'closed' ? 'closed' : held || spec.closedAs === 'contained' ? 'contained' : 'monitoring'
        let x = patchCampaign(w, cid, (c) => ({ ...c, status }))
        x = { ...x, runs: { ...x.runs, [runId]: { ...x.runs[runId], stage: 'complete', status: 'complete' } } }
        x = addTimeline(x, cid, { at: T(31), kind: 'campaign', label: `Case ${status}`, refIds: [cid] })
        return notify(x, { at: T(31), title: `${cid} ${status}`, detail: spec.campaign.name, level: 'ok', href: `/investigations/${cid}` })
      },
    },
  ]
  return steps
}

function outputFor(tool: string, c: Campaign) {
  switch (tool) {
    case 'forensics.package': return 'Forensic package FP-' + c.id + ' (headers, spectrogram, heat-map, graph) generated'
    case 'case.alert': return `Fraud desk notified (${c.assignee})`
    case 'mail.quarantine': return 'Related messages moved to quarantine (simulated mailbox)'
    case 'payment.hold': return `Hold registered on ${c.transaction.reference.split(' ')[0]} (simulated payment API)`
    case 'account.freeze': return 'Beneficiary freeze request submitted (simulated bank API)'
    case 'report.draft': return `Incident report IR-${c.id} drafted`
    default: return 'Done'
  }
}
function verifyDetail(tool: string, fail?: boolean) {
  if (fail) return 'Post-condition not observed — escalated'
  switch (tool) {
    case 'mail.quarantine': return 'Message no longer deliverable to recipients'
    case 'payment.hold': return 'Hold status confirmed by payment interface'
    case 'account.freeze': return 'Freeze acknowledged by bank interface (simulated)'
    case 'forensics.package': return 'Package hash recorded in ledger'
    default: return 'Post-condition observed'
  }
}
function rationaleFor(w: World, cid: string, p: number) {
  const evs = Object.values(w.events).filter((e) => e.campaignId === cid)
  const lines = evs.filter((e) => e.detection.probability != null).map((e) => `${e.modality} detector ${(e.detection.probability! * 100).toFixed(0)}% — ${e.detection.indicators[0]?.label}: ${e.detection.indicators[0]?.value}`)
  return [`Fused campaign probability ${(p * 100).toFixed(0)}%`, ...lines]
}

/* ------------------------------- seed ------------------------------ */
export function runSteps(w: World, steps: Step[], s: Settings, until = steps.length): World {
  let x = w
  for (let i = 0; i < until; i++) x = steps[i].apply(x, s)
  return x
}

export function decideAll(w: World, cid: string, by: string, decision: 'approved' | 'rejected' = 'approved'): World {
  const approvals = { ...w.approvals }
  for (const a of Object.values(approvals))
    if (a.campaignId === cid && a.status === 'requested')
      approvals[a.id] = { ...a, status: decision, decision: { decision, by, at: addMin(a.requestedAt, 6), comment: decision === 'approved' ? 'Callback to vendor failed; approve.' : 'Not justified.' } }
  return { ...w, approvals }
}

/** Which scenario spec produced each seeded campaign (used to resume after approvals). */
export const SPEC_REGISTRY: Record<string, () => ScenarioSpec> = {
  'CAM-017': () => legitSpec('CAM-017', '2026-11-24T10:00:00+05:30', 'Vendor bank update — Northwind Logistics'),
  'CAM-019': () => forgerySpec('CAM-019', '2026-11-27T11:20:00+05:30', 'Synthetic identity onboarding ring'),
  'CAM-021': () => phishingSpec('CAM-021', '2026-11-30T14:05:00+05:30', 'Credential harvesting — M365 lure'),
  'CAM-022': () => voiceSpec('CAM-022', '2026-12-02T16:40:00+05:30', 'Executive voice clone — urgent wire', 600_000),
  'CAM-023': () => incompleteSpec('CAM-023', '2026-12-01T09:30:00+05:30', 'Payroll account change — partial evidence'),
  'CAM-024': () => coordinatedSpec(),
}

/** Reconstruct a spec from world state (for user-created investigations). */
export function specFromWorld(w: World, cid: string): ScenarioSpec {
  const c = w.campaigns[cid]
  const events = c.eventIds.map((id) => w.events[id]).map((e) => ({ ...e, artifact: { title: '', mime: '', content: '' } }))
  return {
    id: 'custom', campaignId: cid, title: c.name, short: '', context: '',
    campaign: { name: c.name, attackType: c.attackType, organisation: c.organisation, vendor: c.vendor, assignee: c.assignee, summary: c.summary },
    transaction: c.transaction, entities: [], events, missing: [], hypotheses: [], closedAs: 'monitoring',
  }
}

/** Background campaigns + canonical CAM-024 seeded to the approval stage. */
export function seedWorld(s: Settings): World {
  // One clearly labelled sample investigation; more samples are added on request
  // from the Investigations page. CAM-024 waits at the Tier 2 approval step.
  let w = emptyWorld()
  w = runSteps(w, buildSteps(SPEC_REGISTRY['CAM-024']()), s, 14)
  return w
}

/** Remove a campaign and everything attached to it (demo reset only). */
export function removeCampaign(w: World, cid: string): World {
  const keep = <T extends { campaignId: string | null }>(r: Record<string, T>) => Object.fromEntries(Object.entries(r).filter(([, v]) => v.campaignId !== cid))
  const campaigns = { ...w.campaigns }
  delete campaigns[cid]
  const ledger = { ...w.ledger }
  delete ledger[cid]
  const runs = Object.fromEntries(Object.entries(w.runs).filter(([, v]) => v.campaignId !== cid))
  return { ...w, campaigns, ledger, runs, events: keep(w.events), artifacts: keep(w.artifacts), actions: keep(w.actions), approvals: keep(w.approvals) }
}
