import type { DecisionAction, FuzzyDecision } from './types'

/**
 * Mamdani fuzzy inference — frontend reference implementation.
 * Inputs: fused probability P*, expected loss (₹), asset criticality [0,1].
 * Output: response level 0..100, defuzzified by centroid.
 * Membership functions are demonstration parameters, not learned/refined values.
 */
type MF = (x: number) => number
const trap = (a: number, b: number, c: number, d: number): MF => (x) => {
  if (x <= a || x >= d) return (x === a && a === b) || (x === d && c === d) ? 1 : 0
  if (x >= b && x <= c) return 1
  return x < b ? (x - a) / (b - a) : (d - x) / (d - c)
}
const tri = (a: number, b: number, c: number): MF => trap(a, b, b, c)

export const PROB = {
  low: trap(0, 0, 0.25, 0.45),
  medium: trap(0.3, 0.45, 0.6, 0.75),
  high: trap(0.6, 0.78, 1, 1),
}
/** loss in ₹ (lakh-scale breakpoints) */
export const LOSS = {
  low: trap(0, 0, 20_000, 60_000),
  medium: trap(30_000, 70_000, 110_000, 150_000),
  high: trap(110_000, 160_000, 1e12, 1e12),
}
export const CRIT = {
  low: trap(0, 0, 0.25, 0.45),
  medium: trap(0.3, 0.45, 0.6, 0.75),
  high: trap(0.6, 0.8, 1, 1),
}

const OUT: Record<DecisionAction, MF> = {
  Monitor: trap(0, 0, 10, 22),
  'Alert Investigator': tri(15, 32, 48),
  'Hold Transaction': tri(42, 57, 72),
  Block: tri(66, 79, 90),
  'Hold & Freeze': trap(84, 94, 100, 100),
}

type Level = 'low' | 'medium' | 'high'
interface Rule {
  p: Level | '*'
  l: Level | '*'
  c: Level | '*'
  out: DecisionAction
}
export const RULES: Rule[] = [
  { p: 'low', l: '*', c: '*', out: 'Monitor' },
  { p: 'medium', l: 'low', c: '*', out: 'Monitor' },
  { p: 'medium', l: 'medium', c: '*', out: 'Alert Investigator' },
  { p: 'medium', l: 'high', c: 'low', out: 'Alert Investigator' },
  { p: 'medium', l: 'high', c: 'medium', out: 'Alert Investigator' },
  { p: 'medium', l: 'high', c: 'high', out: 'Hold Transaction' },
  { p: 'high', l: 'low', c: '*', out: 'Alert Investigator' },
  { p: 'high', l: 'medium', c: 'low', out: 'Hold Transaction' },
  { p: 'high', l: 'medium', c: 'medium', out: 'Hold Transaction' },
  { p: 'high', l: 'medium', c: 'high', out: 'Block' },
  { p: 'high', l: 'high', c: 'low', out: 'Hold Transaction' },
  { p: 'high', l: 'high', c: 'medium', out: 'Hold Transaction' },
  { p: 'high', l: 'high', c: 'high', out: 'Hold & Freeze' },
]

const ruleText = (r: Rule) =>
  `IF P* is ${r.p === '*' ? 'any' : r.p}${r.l === '*' ? '' : ` AND loss is ${r.l}`}${r.c === '*' ? '' : ` AND criticality is ${r.c}`} THEN ${r.out}`

export function mamdani(pStar: number, loss: number, criticality: number, falsePositiveCost: number): FuzzyDecision {
  const deg = (sets: Record<Level, MF>, lvl: Level | '*', x: number) => (lvl === '*' ? 1 : sets[lvl](x))
  const strengths = new Map<DecisionAction, number>()
  const fired: { rule: string; strength: number }[] = []
  for (const r of RULES) {
    const s = Math.min(deg(PROB, r.p, pStar), deg(LOSS, r.l, loss), deg(CRIT, r.c, criticality))
    if (s > 0) {
      fired.push({ rule: ruleText(r), strength: s })
      strengths.set(r.out, Math.max(strengths.get(r.out) ?? 0, s))
    }
  }
  // Aggregate (max of clipped consequents) + centroid defuzzification
  let num = 0
  let den = 0
  for (let x = 0; x <= 100; x += 0.5) {
    let mu = 0
    for (const [action, s] of strengths) mu = Math.max(mu, Math.min(s, OUT[action](x)))
    num += x * mu
    den += mu
  }
  const score = den === 0 ? 0 : num / den
  // map crisp score to the output set with highest membership
  let action: DecisionAction = 'Monitor'
  let best = -1
  for (const [a, mf] of Object.entries(OUT) as [DecisionAction, MF][]) {
    const m = mf(score)
    if (m > best) {
      best = m
      action = a
    }
  }
  fired.sort((a, b) => b.strength - a.strength)
  return { action, score, firedRules: fired, costJustified: loss > falsePositiveCost, engine: 'mamdani-reference' }
}
