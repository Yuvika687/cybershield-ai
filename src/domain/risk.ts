import type { Campaign, DetectionEvent, Modality, RiskAssessment, Settings, Severity } from './types'
import { MODALITIES } from './types'
import { mamdani } from './fuzzy'
import { clamp } from '@/lib/utils'

/** Demonstration parameters chosen to reproduce the disclosure's illustrative P* ≈ 0.86. */
export const DEMO_WEIGHTS: Record<Modality, number> = { email: 0.63, voice: 0.6, document: 0.6 }
export const DEMO_LAMBDA = 0.05

/** P_c = 1 − Π(1 − w_k·p_k) over available modalities only (missing evidence is excluded, never imputed). */
export function noisyOr(probs: Partial<Record<Modality, number>>, weights: Record<Modality, number>) {
  let prod = 1
  for (const m of MODALITIES) {
    const p = probs[m]
    if (p == null) continue
    prod *= 1 - clamp(weights[m]) * clamp(p)
  }
  return 1 - prod
}

/** P* = min(1, P_c · (1 + λ(m − 1))) */
export function corroborate(pc: number, m: number, lambda: number) {
  if (m === 0) return 0
  return Math.min(1, pc * (1 + lambda * (m - 1)))
}

/** EL = P* × Asset Value × (1 − Control Effectiveness) */
export function expectedLoss(pStar: number, assetValue: number, controlEffectiveness: number) {
  return pStar * Math.max(0, assetValue) * (1 - clamp(controlEffectiveness))
}

export const round2 = (x: number) => Math.round(x * 100) / 100

export function severityOf(pStar: number, loss: number, settings: Pick<Settings, 'thresholds'>): Severity {
  if (pStar >= 0.8 && loss >= settings.thresholds.blockLoss) return 'critical'
  if (pStar >= 0.7 || loss >= settings.thresholds.holdLoss) return 'high'
  if (pStar >= 0.4) return 'medium'
  return 'low'
}

export interface FusionInput {
  probabilities: Partial<Record<Modality, number>>
  assetValue: number
  controlEffectiveness: number
  criticality: number
  falsePositiveCost: number
}

export function fuse(input: FusionInput, settings: Pick<Settings, 'weights' | 'lambda' | 'thresholds'>): RiskAssessment {
  const modalities = MODALITIES.filter((m) => input.probabilities[m] != null)
  const base = {
    probabilities: input.probabilities,
    modalities,
    weights: settings.weights,
    lambda: settings.lambda,
    exposure: input.assetValue,
    controlEffectiveness: input.controlEffectiveness,
  }
  if (modalities.length === 0) {
    return { ...base, assessed: false, reason: 'No scored evidence — campaign is unassessed', pc: 0, pStar: 0, pReported: 0, expectedLoss: 0, severity: 'unassessed', decision: null, contributions: [] }
  }
  const pc = noisyOr(input.probabilities, settings.weights)
  const pStar = corroborate(pc, modalities.length, settings.lambda)
  const pReported = round2(pStar)
  const el = expectedLoss(pReported, input.assetValue, input.controlEffectiveness)
  const contributions = modalities.map((m) => {
    const rest = { ...input.probabilities }
    delete rest[m]
    const restM = modalities.length - 1
    const without = restM === 0 ? 0 : corroborate(noisyOr(rest, settings.weights), restM, settings.lambda)
    return { modality: m, leaveOneOut: pStar - without }
  })
  return {
    ...base,
    assessed: true,
    pc,
    pStar,
    pReported,
    expectedLoss: el,
    severity: severityOf(pReported, el, settings),
    decision: mamdani(pReported, el, input.criticality, input.falsePositiveCost),
    contributions,
  }
}

/** Risk for a campaign derived from the scored events currently attached to it. */
export function assessCampaign(campaign: Campaign, events: DetectionEvent[], settings: Settings): RiskAssessment {
  const probabilities: Partial<Record<Modality, number>> = {}
  for (const e of events) {
    if (e.campaignId !== campaign.id || e.detection.status !== 'complete' || e.detection.probability == null) continue
    probabilities[e.modality] = Math.max(probabilities[e.modality] ?? 0, e.detection.probability)
  }
  const r = fuse(
    {
      probabilities,
      assetValue: campaign.transaction.assetValue,
      controlEffectiveness: campaign.transaction.controlEffectiveness,
      criticality: campaign.transaction.criticality,
      falsePositiveCost: campaign.transaction.falsePositiveCost,
    },
    settings,
  )
  if (!campaign.progress.riskComputed && r.assessed) {
    return { ...r, assessed: false, reason: 'Awaiting evidence fusion', severity: 'unassessed', decision: null }
  }
  return r
}

/** Single-module alert band as a siloed tool would report it. */
export function isolatedBand(p: number): 'Low' | 'Medium' | 'High' {
  if (p >= 0.8) return 'High'
  if (p >= 0.5) return 'Medium'
  return 'Low'
}
