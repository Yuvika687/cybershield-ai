import type { Settings } from './types'
import { DEMO_LAMBDA, DEMO_WEIGHTS } from './risk'

export const DEFAULT_SETTINGS: Settings = {
  theme: 'dark',
  reducedMotion: false,
  density: 'comfortable',
  currency: 'INR',
  timezone: 'Asia/Kolkata',
  weights: { ...DEMO_WEIGHTS },
  lambda: DEMO_LAMBDA,
  tauHours: 72,
  thresholds: { alertProbability: 0.5, holdLoss: 100_000, blockLoss: 150_000, tier1Confidence: 0.75 },
  defaultFalsePositiveCost: 15_000,
  agentPolicy: { tier0Auto: true, tier1Auto: true, tier2RequiresApproval: true, verificationRequired: true },
  sidebarCollapsed: false,
  notifications: { approvals: true, highRisk: true, verification: false, sound: false },
}
