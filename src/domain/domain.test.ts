import { describe, expect, it } from 'vitest'
import { corroborate, expectedLoss, fuse, noisyOr, DEMO_WEIGHTS, DEMO_LAMBDA } from './risk'
import { mamdani } from './fuzzy'
import { DEFAULT_SETTINGS } from './defaults'
import { buildSteps, runSteps, seedWorld, emptyWorld } from './world'
import { coordinatedSpec, incompleteSpec, legitSpec } from './scenarios'
import { assessCampaign } from './risk'
import { buildCampaignGraph, edgeWeight } from './graph'
import { sha256 } from '@/lib/sha256'
import { createHash } from 'node:crypto'
import { verifyChain, GENESIS } from './ledger'
import { mrzCheckDigit, validateMrzLine2 } from './mrz'
import { charDiff, parseEmail } from './email-parse'
import { geneticAlgorithm, nsga2, DEFAULT_CONTROLS, DEFAULT_SCENARIOS, residualLoss } from './optimizer'

const S = DEFAULT_SETTINGS

describe('risk fusion (canonical CAM-024)', () => {
  const probs = { email: 0.7, voice: 0.65, document: 0.6 }
  it('reproduces P* ≈ 0.86 with documented demo weights', () => {
    const pc = noisyOr(probs, DEMO_WEIGHTS)
    const p = corroborate(pc, 3, DEMO_LAMBDA)
    expect(p).toBeCloseTo(0.86, 2)
  })
  it('expected loss = ₹1,93,500', () => {
    const r = fuse({ probabilities: probs, assetValue: 250_000, controlEffectiveness: 0.1, criticality: 0.6, falsePositiveCost: 15_000 }, S)
    expect(r.pReported).toBe(0.86)
    expect(Math.round(r.expectedLoss)).toBe(193_500)
    expect(expectedLoss(0.86, 250_000, 0.1)).toBeCloseTo(193_500, 6)
  })
  it('recommends Hold Transaction via Mamdani', () => {
    const r = fuse({ probabilities: probs, assetValue: 250_000, controlEffectiveness: 0.1, criticality: 0.6, falsePositiveCost: 15_000 }, S)
    expect(r.decision?.action).toBe('Hold Transaction')
    expect(r.decision?.costJustified).toBe(true)
  })
  it('high criticality escalates to Hold & Freeze', () => {
    expect(mamdani(0.9, 400_000, 0.95, 10_000).action).toBe('Hold & Freeze')
  })
  it('missing modalities are excluded, none → unassessed', () => {
    const r = fuse({ probabilities: {}, assetValue: 1e5, controlEffectiveness: 0, criticality: 0.5, falsePositiveCost: 1 }, S)
    expect(r.assessed).toBe(false)
    expect(r.severity).toBe('unassessed')
    const two = fuse({ probabilities: { email: 0.7 }, assetValue: 1e5, controlEffectiveness: 0, criticality: 0.5, falsePositiveCost: 1 }, S)
    expect(two.modalities).toEqual(['email'])
    expect(two.pStar).toBeCloseTo(0.7 * 0.63, 6)
  })
  it('caps P* at 1', () => {
    expect(corroborate(0.99, 3, 0.5)).toBe(1)
  })
})

describe('correlation graph', () => {
  it('edge weight decays with time', () => {
    expect(edgeWeight(1, 0, 72)).toBe(1)
    expect(edgeWeight(1, 72, 72)).toBeCloseTo(Math.exp(-1), 9)
  })
  it('CAM-024 forms one campaign linking all three modalities', () => {
    const w = seedWorld(S)
    const c = w.campaigns['CAM-024']
    const g = buildCampaignGraph(c, Object.values(w.events), Object.values(w.entities), S.tauHours)
    const links = g.edges.filter((e) => e.kind === 'identifier')
    expect(links.length).toBe(3)
    expect(g.nodes.some((n) => n.kind === 'campaign')).toBe(true)
    const r = assessCampaign(c, Object.values(w.events), S)
    expect(Math.round(r.expectedLoss)).toBe(193_500)
  })
})

describe('agent guardrails', () => {
  it('Tier 2 never executes before approval; simulation waits', () => {
    const steps = buildSteps(coordinatedSpec())
    let w = runSteps(emptyWorld(), steps, S, 14)
    const t2 = Object.values(w.actions).filter((a) => a.tier === 2)
    expect(t2.length).toBe(1)
    expect(t2[0].status).toBe('awaiting-approval')
    expect(steps[14].ready!(w)).toBe(false)
    // Tier 1 hold executed automatically (P* 0.86 ≥ 0.75)
    expect(Object.values(w.actions).find((a) => a.tool === 'payment.hold')?.status).toBe('executed')
    // reject → not executed
    const ap = Object.values(w.approvals)[0]
    w = { ...w, approvals: { ...w.approvals, [ap.id]: { ...ap, status: 'rejected', decision: { decision: 'rejected', by: 't', at: ap.requestedAt, comment: '' } } } }
    expect(steps[14].ready!(w)).toBe(true)
    w = runSteps(w, steps.slice(14), S)
    expect(w.actions[ap.actionId].status).toBe('rejected')
    expect(Object.values(w.actions).filter((a) => a.tier === 2 && (a.status === 'executed' || a.status === 'verified')).length).toBe(0)
  })
  it('benign scenario only monitors', () => {
    const w = runSteps(emptyWorld(), buildSteps(legitSpec()), S)
    const r = assessCampaign(w.campaigns['SIM-104'], Object.values(w.events), S)
    expect(r.decision?.action).toBe('Monitor')
    expect(Object.values(w.approvals).length).toBe(0)
  })
  it('user uploads without a backend stay unscored and labelled as uploads', () => {
    const base = legitSpec('INV-001')
    const spec = {
      ...base,
      origin: 'user-upload' as const,
      events: base.events.map((e) => ({ ...e, detection: { ...e.detection, probability: null, status: 'unavailable' as const, origin: 'user-upload' as const } })),
    }
    const w = runSteps(emptyWorld(), buildSteps(spec), S)
    const c = w.campaigns['INV-001']
    expect(c.origin).toBe('user-upload')
    expect(Object.values(w.artifacts).filter((a) => a.campaignId === 'INV-001' && (a.kind === 'email' || a.kind === 'document')).every((a) => a.origin === 'user-upload')).toBe(true)
    const r = assessCampaign(c, Object.values(w.events), S)
    expect(r.assessed).toBe(false)
    expect(Object.values(w.approvals).filter((a) => a.campaignId === 'INV-001').length).toBe(0)
  })
  it('unavailable detector is not treated as evidence', () => {
    const w = runSteps(emptyWorld(), buildSteps(incompleteSpec()), S)
    const r = assessCampaign(w.campaigns['SIM-105'], Object.values(w.events), S)
    expect(r.modalities).toEqual(['email', 'document'])
  })
})

describe('evidence ledger', () => {
  it('pure SHA-256 matches node crypto', () => {
    for (const s of ['', 'abc', 'CyberShield AI', 'x'.repeat(1000)]) expect(sha256(s)).toBe(createHash('sha256').update(s).digest('hex'))
  })
  it('chain verifies and detects tampering', async () => {
    const w = seedWorld(S)
    const chain = w.ledger['CAM-024']
    expect(chain[0].prevHash).toBe(GENESIS)
    const arts = new Map(Object.entries(w.artifacts))
    const ok = await verifyChain(chain, arts)
    expect(ok.every((r) => r.artifactOk && r.recordOk && r.linkOk)).toBe(true)
    const tampered = new Map(arts)
    const first = arts.get(chain[0].artifactId)!
    tampered.set(first.id, { ...first, content: first.content.replace('4417', '4418') })
    const bad = await verifyChain(chain, tampered)
    expect(bad[0].artifactOk).toBe(false)
  })
})

describe('forensic utilities', () => {
  it('MRZ check digits (ICAO 9303 example)', () => {
    expect(mrzCheckDigit('L898902C3')).toBe(6)
    expect(mrzCheckDigit('740812')).toBe(2)
    const spec = coordinatedSpec()
    const checks = validateMrzLine2(spec.events[2].document!.mrz[1])!
    expect(checks.find((c) => c.field === 'Document number')!.ok).toBe(false)
    expect(checks.find((c) => c.field === 'Date of birth')!.ok).toBe(true)
  })
  it('domain diff + email header parsing', () => {
    const d = charDiff('atlassupplies.com', 'atlas-suppl1es.com')
    expect(d.distance).toBe(2)
    const raw = coordinatedSpec().events[0].artifact.content
    const p = parseEmail(raw)
    expect(p.auth).toEqual({ spf: 'pass', dkim: 'pass', dmarc: 'none' })
    expect(p.hops.length).toBe(3)
    expect(p.ips).toContain('203.0.113.45')
  })
})

describe('optimiser', () => {
  it('GA reduces residual loss within budget', () => {
    const base = residualLoss({ email: 150_000, voice: 50_000, document: 100_000, training: 100_000 }, DEFAULT_CONTROLS, DEFAULT_SCENARIOS, S)
    let last
    for (const g of geneticAlgorithm({ budget: 400_000, population: 30, generations: 25, mutation: 0.2, seed: 1 }, DEFAULT_CONTROLS, DEFAULT_SCENARIOS, S)) last = g
    expect(last!.best.cost).toBeLessThanOrEqual(400_000 + 1000)
    expect(last!.best.residualLoss).toBeLessThan(base)
  })
  it('NSGA-II returns a non-dominated front', () => {
    const f = nsga2({ budget: 600_000, population: 30, generations: 20, mutation: 0.2, seed: 3 }, DEFAULT_CONTROLS, DEFAULT_SCENARIOS, S)
    for (let i = 1; i < f.length; i++) expect(f[i].residualLoss).toBeLessThanOrEqual(f[i - 1].residualLoss)
  })
})
