/* ------------------------------------------------------------------ */
/* CyberShield AI — core domain model                                  */
/* Every page reads these records from one shared world state.        */
/* ------------------------------------------------------------------ */

export type Modality = 'email' | 'voice' | 'document'
export const MODALITIES: Modality[] = ['email', 'voice', 'document']

export type EntityType = 'person' | 'organisation' | 'domain' | 'phone' | 'account' | 'ip' | 'device' | 'email_address'
export type Reputation = 'malicious' | 'suspicious' | 'unknown' | 'trusted'
export type Severity = 'critical' | 'high' | 'medium' | 'low' | 'unassessed'
export type CampaignStatus = 'new' | 'monitoring' | 'investigating' | 'awaiting-approval' | 'contained' | 'closed'
/** Where a value came from — never blur these in the UI. */
export type DataOrigin = 'synthetic-demo' | 'backend' | 'user-upload'

export interface User {
  id: string
  name: string
  email: string
  role: 'Administrator' | 'Investigator' | 'Risk Manager' | 'Auditor'
  initials: string
}

export interface Workspace {
  id: string
  name: string
  organisation: string
  mode: 'demo' | 'live'
}

export interface Entity {
  id: string
  type: EntityType
  value: string
  /** masked representation for sensitive identifiers */
  display: string
  label?: string
  reputation: Reputation
  blacklisted: boolean
  source: string
  firstSeen: string
  lastSeen: string
  /** e.g. look-alike domain → genuine domain */
  resembles?: { entityId: string; similarity: number; method: string }
  notes?: string
}

export interface Indicator {
  label: string
  value: string
  severity?: 'critical' | 'high' | 'warn' | 'ok' | 'info'
}

export interface Attribution {
  feature: string
  value: number
}

export interface DetectionResult {
  modality: Modality
  /** calibrated probability, or null when no model output exists */
  probability: number | null
  status: 'pending' | 'complete' | 'unavailable' | 'failed'
  modelId: string
  modelVersion: string
  origin: DataOrigin
  indicators: Indicator[]
  attributions: Attribution[]
  analysedAt?: string
}

export interface AudioRegion {
  id: string
  start: number
  end: number
  label: string
  anomaly: string
  attribution: number
  evidence: string
  band: [number, number]
}

export interface VoiceAnalysis {
  callerId: string
  claimedSpeaker: string
  channel: string
  durationSec: number
  sampleRate: number
  speakerSimilarity: number
  embeddingDrift: number
  spectroAnomaly: number
  pitchJitter: number
  phaseInconsistency: number
  regions: AudioRegion[]
  transcript: { t: number; text: string }[]
  seed: number
}

export interface EmailHop {
  by: string
  from: string
  ip: string
  at: string
  tls: boolean
  flag?: string
}

export interface EmailHighlight {
  phrase: string
  category: 'urgency' | 'payment-diversion' | 'impersonation' | 'credential' | 'reply-chain'
  note: string
  attribution: number
}

export interface EmailAnalysis {
  subject: string
  from: string
  displayName: string
  to: string
  replyTo: string
  returnPath: string
  date: string
  claimedDomain: string
  senderDomain: string
  domainAgeDays: number | null
  domainSimilarity: number
  auth: { spf: AuthResult; dkim: AuthResult; dmarc: AuthResult }
  hops: EmailHop[]
  body: string
  highlights: EmailHighlight[]
  intent: string
  attachments: { name: string; size: number; mime: string; note?: string }[]
}
export type AuthResult = 'pass' | 'fail' | 'softfail' | 'none' | 'neutral'

export interface DocRegion {
  id: string
  x: number
  y: number
  w: number
  h: number
  kind: 'tamper' | 'font' | 'layout' | 'ela' | 'field' | 'face' | 'metadata'
  label: string
  score: number
  detail: string
}

export interface DocField {
  key: string
  label: string
  value: string
  masked?: boolean
  status: 'ok' | 'mismatch' | 'unverifiable'
  note?: string
}

export interface DocumentAnalysis {
  docType: string
  issuer: string
  holder: string
  fields: DocField[]
  mrz: [string, string]
  mrzValid: boolean | null
  crossFieldConsistency: number
  faceSimilarity: number | null
  regions: DocRegion[]
  metadata: Indicator[]
}

export interface DetectionEvent {
  id: string
  campaignId: string | null
  modality: Modality
  title: string
  timestamp: string
  channel: string
  entityIds: string[]
  artifactId: string
  detection: DetectionResult
  voice?: VoiceAnalysis
  email?: EmailAnalysis
  document?: DocumentAnalysis
}

export type ArtifactKind =
  | 'email'
  | 'audio'
  | 'document'
  | 'detector-output'
  | 'graph-record'
  | 'risk-calc'
  | 'agent-action'
  | 'human-decision'
  | 'verification'

export interface EvidenceArtifact {
  id: string
  campaignId: string
  kind: ArtifactKind
  title: string
  mime: string
  size: number
  /** canonical content the hash is computed over (synthetic in demo mode) */
  content: string
  sha256: string
  /** SHA-256 of the original uploaded bytes (Web Crypto), when the artefact is a user upload */
  fileSha256?: string
  createdAt: string
  origin: DataOrigin
}

export interface LedgerRecord {
  seq: number
  id: string
  campaignId: string
  category: ArtifactKind
  artifactId: string
  artifactHash: string
  summary: string
  actor: string
  actorType: 'module' | 'agent' | 'human' | 'system'
  modelVersion?: string
  score?: number
  timestamp: string
  prevHash: string
  recordHash: string
  access: { at: string; who: string; action: string }[]
  exports: { at: string; who: string; format: string }[]
}

export type EdgeKind = 'extracted' | 'identifier' | 'similarity' | 'temporal' | 'membership'
export type EdgeBasis = 'measured' | 'computed' | 'inferred'

export interface CorrelationEdge {
  id: string
  source: string
  target: string
  kind: EdgeKind
  basis: EdgeBasis
  similarity: number
  dtHours: number
  weight: number
  matching?: string
  supporting: string[]
}

export type GraphNodeKind = 'event' | 'entity' | 'campaign'
export interface GraphNode {
  id: string
  kind: GraphNodeKind
  label: string
  sublabel?: string
  modality?: Modality
  entityType?: EntityType
  score?: number | null
  timestamp?: string
  reputation?: Reputation
  isNew?: boolean
}
export interface CampaignGraph {
  nodes: GraphNode[]
  edges: CorrelationEdge[]
}

export interface TimelineEvent {
  id: string
  at: string
  kind: 'email' | 'voice' | 'document' | 'correlation' | 'campaign' | 'risk' | 'agent' | 'approval' | 'verification' | 'evidence'
  label: string
  detail?: string
  refIds: string[]
  value?: number
}

export interface TransactionContext {
  reference: string
  amount: number
  assetValue: number
  controlEffectiveness: number
  criticality: number
  falsePositiveCost: number
  beneficiaryNovel: boolean
  vendorHistory: string
}

export interface CorrelationProgress {
  entitiesLinked: boolean
  edgesFormed: boolean
  clusterFormed: boolean
  riskComputed: boolean
}

export interface Campaign {
  id: string
  name: string
  attackType: string
  organisation: string
  vendor: string
  status: CampaignStatus
  assignee: string
  createdAt: string
  lastActivity: string
  eventIds: string[]
  transaction: TransactionContext
  timeline: TimelineEvent[]
  progress: CorrelationProgress
  origin: DataOrigin
  summary: string
  scenarioId?: string
  agentRunId?: string
}

export type AgentStage = 'hypothesise' | 'plan' | 'act' | 'verify' | 'rescore'
export const AGENT_STAGES: AgentStage[] = ['hypothesise', 'plan', 'act', 'verify', 'rescore']

export interface ThreatHypothesis {
  id: string
  title: string
  confidence: number
  supporting: { text: string; ref?: string }[]
  contradicting: { text: string; ref?: string }[]
  missing: string[]
  checks: string[]
}

export type ActionStatus =
  | 'queued'
  | 'running'
  | 'awaiting-approval'
  | 'approved'
  | 'executing'
  | 'executed'
  | 'verified'
  | 'failed'
  | 'rejected'
  | 'skipped'

export type Tier = 0 | 1 | 2

export interface AgentAction {
  id: string
  runId: string
  campaignId: string
  tool: string
  label: string
  tier: Tier
  stage: AgentStage
  status: ActionStatus
  reversible: boolean
  startedAt?: string
  endedAt?: string
  input: string
  output?: string
  verification?: { status: 'verified' | 'failed' | 'pending'; detail: string }
  approvalId?: string
  simulated: boolean
}

export interface AgentInvestigation {
  id: string
  campaignId: string
  stage: AgentStage | 'idle' | 'complete'
  status: 'idle' | 'running' | 'paused' | 'awaiting-approval' | 'complete'
  hypotheses: ThreatHypothesis[]
  actionIds: string[]
  iteration: number
  startedAt: string
  log: { at: string; stage: AgentStage; text: string }[]
}

export type ApprovalStatus = 'requested' | 'approved' | 'rejected' | 'more-evidence' | 'executing' | 'executed' | 'verified' | 'failed'

export interface ApprovalDecision {
  decision: 'approved' | 'rejected' | 'modified' | 'more-evidence'
  by: string
  at: string
  comment: string
  modification?: string
}

export interface ApprovalRequest {
  id: string
  campaignId: string
  actionId: string
  title: string
  description: string
  tier: Tier
  expectedLoss: number
  priority: 'P1' | 'P2' | 'P3'
  recommendation: string
  rationale: string[]
  reversibility: string
  impact: string
  policy: string
  requestedAt: string
  requestedBy: string
  status: ApprovalStatus
  decision?: ApprovalDecision
}

export interface Notification {
  id: string
  at: string
  title: string
  detail: string
  level: 'critical' | 'high' | 'info' | 'ok'
  href?: string
  read: boolean
}

export interface RiskAssessment {
  assessed: boolean
  reason?: string
  probabilities: Partial<Record<Modality, number>>
  modalities: Modality[]
  weights: Record<Modality, number>
  lambda: number
  pc: number
  pStar: number
  /** reported at two-decimal precision, as in the disclosure's worked example */
  pReported: number
  exposure: number
  controlEffectiveness: number
  expectedLoss: number
  severity: Severity
  decision: FuzzyDecision | null
  contributions: { modality: Modality; leaveOneOut: number }[]
}

export interface FuzzyDecision {
  action: DecisionAction
  score: number
  firedRules: { rule: string; strength: number }[]
  costJustified: boolean
  engine: 'mamdani-reference'
}
export type DecisionAction = 'Monitor' | 'Alert Investigator' | 'Hold Transaction' | 'Block' | 'Hold & Freeze'

export interface ThreatIndicatorView extends Entity {
  campaignIds: string[]
  eventIds: string[]
}

export interface OptimisationControl {
  id: 'email' | 'voice' | 'document' | 'training'
  label: string
  current: number
  min: number
  max: number
  maxEffect: number
  halfSaturation: number
}

export interface OptimisationSolution {
  allocation: Record<OptimisationControl['id'], number>
  cost: number
  residualLoss: number
  rank?: number
}

export interface OptimisationRun {
  id: string
  budget: number
  generations: number
  convergence: { gen: number; best: number; mean: number }[]
  best: OptimisationSolution
  pareto: OptimisationSolution[]
  baselineLoss: number
  computedAt: string
  origin: 'browser-ga'
}

export interface ModelEvaluation {
  module: string
  metric: string
  value: number | null
  status: 'evaluated' | 'not-evaluated'
  dataset?: string
}

export interface SimulationEvent {
  stage: number
  title: string
  caption: string
  phase: 'ingest' | 'detect' | 'correlate' | 'risk' | 'agent' | 'approval' | 'verify' | 'evidence' | 'summary'
  modality?: Modality
  skipped?: boolean
}

export interface Settings {
  theme: 'dark' | 'light'
  reducedMotion: boolean
  density: 'comfortable' | 'compact'
  currency: 'INR'
  timezone: string
  weights: Record<Modality, number>
  lambda: number
  tauHours: number
  thresholds: {
    alertProbability: number
    holdLoss: number
    blockLoss: number
    tier1Confidence: number
  }
  defaultFalsePositiveCost: number
  agentPolicy: {
    tier0Auto: boolean
    tier1Auto: boolean
    tier2RequiresApproval: true
    verificationRequired: boolean
  }
  sidebarCollapsed: boolean
  notifications: { approvals: boolean; highRisk: boolean; verification: boolean; sound: boolean }
}
