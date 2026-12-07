/* ------------------------------------------------------------------ */
/* Security investment optimiser — Genetic Algorithm + NSGA-II.         */
/* Runs in the browser over simulated campaigns. Control-effect curves */
/* are demonstration assumptions and are labelled as such in the UI.   */
/* ------------------------------------------------------------------ */
import type { Modality, OptimisationControl, OptimisationSolution, Settings } from './types'
import { corroborate, noisyOr } from './risk'
import { rng } from '@/lib/utils'

export type ControlId = OptimisationControl['id']
export const CONTROL_IDS: ControlId[] = ['email', 'voice', 'document', 'training']

export const DEFAULT_CONTROLS: OptimisationControl[] = [
  { id: 'email', label: 'Email gateway hardening', current: 150_000, min: 0, max: 800_000, maxEffect: 0.55, halfSaturation: 220_000 },
  { id: 'voice', label: 'Voice liveness detection', current: 50_000, min: 0, max: 800_000, maxEffect: 0.6, halfSaturation: 260_000 },
  { id: 'document', label: 'Document verification', current: 100_000, min: 0, max: 800_000, maxEffect: 0.5, halfSaturation: 180_000 },
  { id: 'training', label: 'Staff cybersecurity training', current: 100_000, min: 0, max: 600_000, maxEffect: 0.3, halfSaturation: 150_000 },
]

export interface OptScenario {
  id: string
  label: string
  /** expected occurrences per year (assumption) */
  frequency: number
  probabilities: Partial<Record<Modality, number>>
  assetValue: number
  baseControl: number
}

export const DEFAULT_SCENARIOS: OptScenario[] = [
  { id: 'coordinated', label: 'Coordinated vendor BEC', frequency: 4, probabilities: { email: 0.7, voice: 0.65, document: 0.6 }, assetValue: 250_000, baseControl: 0.1 },
  { id: 'voice', label: 'Executive voice clone', frequency: 3, probabilities: { voice: 0.78 }, assetValue: 800_000, baseControl: 0.15 },
  { id: 'phishing', label: 'Credential phishing', frequency: 24, probabilities: { email: 0.82 }, assetValue: 50_000, baseControl: 0.3 },
  { id: 'forgery', label: 'Synthetic identity', frequency: 6, probabilities: { document: 0.74 }, assetValue: 120_000, baseControl: 0.2 },
  { id: 'payroll', label: 'Payroll diversion', frequency: 5, probabilities: { email: 0.66, document: 0.57 }, assetValue: 400_000, baseControl: 0.15 },
]

/** Diminishing-returns effectiveness: e(x) = maxEffect · (1 − exp(−x / k)) */
export const effect = (c: OptimisationControl, spend: number) => c.maxEffect * (1 - Math.exp(-Math.max(0, spend) / c.halfSaturation))

export function residualLoss(alloc: Record<ControlId, number>, controls: OptimisationControl[], scenarios: OptScenario[], s: Pick<Settings, 'weights' | 'lambda'>) {
  const byId = Object.fromEntries(controls.map((c) => [c.id, c])) as Record<ControlId, OptimisationControl>
  let total = 0
  for (const sc of scenarios) {
    const mods = Object.keys(sc.probabilities) as Modality[]
    let remaining = 1 - sc.baseControl
    for (const m of mods) remaining *= 1 - effect(byId[m], alloc[m])
    remaining *= 1 - effect(byId.training, alloc.training)
    const pStar = corroborate(noisyOr(sc.probabilities, s.weights), mods.length, s.lambda)
    total += sc.frequency * pStar * sc.assetValue * remaining
  }
  return total
}

const cost = (a: Record<ControlId, number>) => CONTROL_IDS.reduce((s, k) => s + a[k], 0)

function repair(a: Record<ControlId, number>, controls: OptimisationControl[], budget: number) {
  const out = { ...a }
  for (const c of controls) out[c.id] = Math.min(c.max, Math.max(c.min, out[c.id]))
  const total = cost(out)
  if (total > budget) {
    const flexible = controls.reduce((s, c) => s + (out[c.id] - c.min), 0)
    const excess = total - budget
    for (const c of controls) out[c.id] -= flexible > 0 ? ((out[c.id] - c.min) / flexible) * excess : 0
  }
  for (const k of CONTROL_IDS) out[k] = Math.round(out[k] / 1000) * 1000
  return out
}

export interface GAConfig {
  budget: number
  population: number
  generations: number
  mutation: number
  seed: number
}

export interface GAProgress {
  gen: number
  best: OptimisationSolution
  mean: number
  population: OptimisationSolution[]
}

/** Single-objective GA: minimise residual expected loss subject to budget. Generator yields every generation. */
export function* geneticAlgorithm(cfg: GAConfig, controls: OptimisationControl[], scenarios: OptScenario[], s: Pick<Settings, 'weights' | 'lambda'>): Generator<GAProgress> {
  const rand = rng(cfg.seed)
  const evalSol = (a: Record<ControlId, number>): OptimisationSolution => ({ allocation: a, cost: cost(a), residualLoss: residualLoss(a, controls, scenarios, s) })
  const randomAlloc = () => {
    const w = CONTROL_IDS.map(() => rand())
    const sum = w.reduce((x, y) => x + y, 0)
    const share = cfg.budget * (0.6 + 0.4 * rand())
    return repair(Object.fromEntries(CONTROL_IDS.map((k, i) => [k, (w[i] / sum) * share])) as Record<ControlId, number>, controls, cfg.budget)
  }
  let pop = Array.from({ length: cfg.population }, () => evalSol(randomAlloc()))
  pop.push(evalSol(repair(Object.fromEntries(controls.map((c) => [c.id, c.current])) as Record<ControlId, number>, controls, cfg.budget)))
  for (let gen = 0; gen <= cfg.generations; gen++) {
    pop.sort((a, b) => a.residualLoss - b.residualLoss)
    const mean = pop.reduce((x, p) => x + p.residualLoss, 0) / pop.length
    yield { gen, best: pop[0], mean, population: pop }
    const elite = pop.slice(0, Math.max(2, Math.floor(cfg.population * 0.1)))
    const tournament = () => {
      const a = pop[Math.floor(rand() * pop.length)]
      const b = pop[Math.floor(rand() * pop.length)]
      return a.residualLoss < b.residualLoss ? a : b
    }
    const next = [...elite]
    while (next.length < cfg.population) {
      const p1 = tournament(), p2 = tournament()
      const t = rand()
      const child = Object.fromEntries(CONTROL_IDS.map((k) => {
        let v = t * p1.allocation[k] + (1 - t) * p2.allocation[k]
        if (rand() < cfg.mutation) v += (rand() - 0.5) * cfg.budget * 0.25
        return [k, v]
      })) as Record<ControlId, number>
      next.push(evalSol(repair(child, controls, cfg.budget)))
    }
    pop = next
  }
}

/* ------------------------------ NSGA-II ----------------------------- */
function dominates(a: OptimisationSolution, b: OptimisationSolution) {
  return a.cost <= b.cost && a.residualLoss <= b.residualLoss && (a.cost < b.cost || a.residualLoss < b.residualLoss)
}

export function nonDominatedSort(pop: OptimisationSolution[]) {
  const fronts: number[][] = [[]]
  const S: number[][] = pop.map(() => [])
  const n = pop.map(() => 0)
  const rank = pop.map(() => 0)
  for (let p = 0; p < pop.length; p++) {
    for (let q = 0; q < pop.length; q++) {
      if (dominates(pop[p], pop[q])) S[p].push(q)
      else if (dominates(pop[q], pop[p])) n[p]++
    }
    if (n[p] === 0) fronts[0].push(p)
  }
  let i = 0
  while (fronts[i].length) {
    const next: number[] = []
    for (const p of fronts[i]) for (const q of S[p]) if (--n[q] === 0) { rank[q] = i + 1; next.push(q) }
    fronts.push(next)
    i++
  }
  return { fronts: fronts.filter((f) => f.length), rank }
}

function crowding(front: OptimisationSolution[]) {
  const d = front.map(() => 0)
  for (const key of ['cost', 'residualLoss'] as const) {
    const idx = front.map((_, i) => i).sort((a, b) => front[a][key] - front[b][key])
    const span = front[idx[idx.length - 1]][key] - front[idx[0]][key] || 1
    d[idx[0]] = d[idx[idx.length - 1]] = Infinity
    for (let k = 1; k < idx.length - 1; k++) d[idx[k]] += (front[idx[k + 1]][key] - front[idx[k - 1]][key]) / span
  }
  return d
}

/** Multi-objective (cost vs residual loss) NSGA-II; returns the first Pareto front. */
export function nsga2(cfg: GAConfig, controls: OptimisationControl[], scenarios: OptScenario[], s: Pick<Settings, 'weights' | 'lambda'>): OptimisationSolution[] {
  const rand = rng(cfg.seed + 7)
  const evalSol = (a: Record<ControlId, number>): OptimisationSolution => ({ allocation: a, cost: cost(a), residualLoss: residualLoss(a, controls, scenarios, s) })
  const randomAlloc = () => {
    const share = cfg.budget * rand()
    const w = CONTROL_IDS.map(() => rand())
    const sum = w.reduce((x, y) => x + y, 0)
    return repair(Object.fromEntries(CONTROL_IDS.map((k, i) => [k, (w[i] / sum) * share])) as Record<ControlId, number>, controls, cfg.budget)
  }
  let pop = Array.from({ length: cfg.population }, () => evalSol(randomAlloc()))
  for (let g = 0; g < cfg.generations; g++) {
    const kids: OptimisationSolution[] = []
    while (kids.length < cfg.population) {
      const a = pop[Math.floor(rand() * pop.length)], b = pop[Math.floor(rand() * pop.length)]
      const t = rand()
      kids.push(evalSol(repair(Object.fromEntries(CONTROL_IDS.map((k) => [k, t * a.allocation[k] + (1 - t) * b.allocation[k] + (rand() < cfg.mutation ? (rand() - 0.5) * cfg.budget * 0.3 : 0)])) as Record<ControlId, number>, controls, cfg.budget)))
    }
    const all = [...pop, ...kids]
    const { fronts } = nonDominatedSort(all)
    const next: OptimisationSolution[] = []
    for (const f of fronts) {
      const sols = f.map((i) => all[i])
      if (next.length + sols.length <= cfg.population) next.push(...sols)
      else {
        const d = crowding(sols)
        next.push(...sols.map((x, i) => ({ x, d: d[i] })).sort((p, q) => q.d - p.d).slice(0, cfg.population - next.length).map((z) => z.x))
        break
      }
    }
    pop = next
  }
  const { fronts } = nonDominatedSort(pop)
  return fronts[0].map((i) => ({ ...pop[i], rank: 0 })).sort((a, b) => a.cost - b.cost)
}
