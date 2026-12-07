import { useEffect, useMemo, useRef, useState } from 'react'
import { motion } from 'motion/react'
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis, ZAxis, Cell, ReferenceDot } from 'recharts'
import { Loader2, Play, RotateCcw, Square, TrendingDown } from 'lucide-react'
import { Badge, Button, Panel, PanelHeader } from '@/components/ui/primitives'
import { Slider } from '@/components/ui/controls'
import { AnimatedNumber } from '@/components/ui/data'
import { useApp } from '@/store/app'
import { CONTROL_IDS, DEFAULT_CONTROLS, DEFAULT_SCENARIOS, effect, geneticAlgorithm, nsga2, residualLoss, type ControlId } from '@/domain/optimizer'
import type { OptimisationSolution } from '@/domain/types'
import { C, MOD_COLOR } from '@/lib/theme'
import { cn, formatINR, formatINRCompact } from '@/lib/utils'

const CTRL_COLOR: Record<ControlId, string> = { ...MOD_COLOR, training: C.teal }
const tooltip = { background: 'var(--surface)', border: '1px solid var(--line-strong)', borderRadius: 8, fontSize: 12 }

export function OptimizerView() {
  const settings = useApp((s) => s.settings)
  const [budget, setBudget] = useState(600_000)
  const [population, setPopulation] = useState(60)
  const [generations, setGenerations] = useState(80)
  const [mutation, setMutation] = useState(0.2)
  const [conv, setConv] = useState<{ gen: number; best: number; mean: number }[]>([])
  const [best, setBest] = useState<OptimisationSolution | null>(null)
  const [pareto, setPareto] = useState<OptimisationSolution[]>([])
  const [picked, setPicked] = useState<OptimisationSolution | null>(null)
  const [status, setStatus] = useState<'idle' | 'ga' | 'nsga' | 'done'>('idle')
  const stop = useRef(false)

  const current = useMemo(() => Object.fromEntries(DEFAULT_CONTROLS.map((c) => [c.id, c.current])) as Record<ControlId, number>, [])
  const currentCost = CONTROL_IDS.reduce((s, k) => s + current[k], 0)
  const baseline = useMemo(() => residualLoss(current, DEFAULT_CONTROLS, DEFAULT_SCENARIOS, settings), [current, settings])
  const zero = useMemo(() => residualLoss({ email: 0, voice: 0, document: 0, training: 0 }, DEFAULT_CONTROLS, DEFAULT_SCENARIOS, settings), [settings])

  useEffect(() => () => void (stop.current = true), [])

  const run = () => {
    stop.current = false
    setConv([])
    setBest(null)
    setPareto([])
    setPicked(null)
    setStatus('ga')
    const cfg = { budget, population, generations, mutation, seed: 2417 }
    const gen = geneticAlgorithm(cfg, DEFAULT_CONTROLS, DEFAULT_SCENARIOS, settings)
    const step = () => {
      if (stop.current) return setStatus('idle')
      const batch: { gen: number; best: number; mean: number }[] = []
      let last
      for (let i = 0; i < 2; i++) {
        const r = gen.next()
        if (r.done) break
        last = r.value
        batch.push({ gen: r.value.gen, best: r.value.best.residualLoss, mean: r.value.mean })
      }
      if (batch.length) setConv((c) => [...c, ...batch])
      if (last) setBest(last.best)
      if (last && last.gen < generations) setTimeout(step, 30)
      else {
        setStatus('nsga')
        setTimeout(() => {
          const front = nsga2({ ...cfg, population: 50, generations: 50 }, DEFAULT_CONTROLS, DEFAULT_SCENARIOS, settings)
          setPareto(front)
          setStatus('done')
        }, 60)
      }
    }
    setTimeout(step, 30)
  }

  const show = picked ?? best
  const reduction = best ? 1 - best.residualLoss / baseline : 0

  return (
    <div className="space-y-4">
      <div className="glass flex flex-wrap items-center gap-4 p-4">
        <div className="min-w-0 flex-1">
          <div className="text-[14px] font-semibold text-tx">Where should the next rupee of security spend go?</div>
          <p className="mt-0.5 text-[12.5px] text-tx-3">A genetic algorithm searches budget allocations across four controls to minimise residual expected loss; NSGA-II traces the cost–loss Pareto front.</p>
        </div>
        {status === 'ga' || status === 'nsga' ? (
            <Button variant="secondary" icon={<Square size={13} />} onClick={() => (stop.current = true)} disabled={status === 'nsga'}>
              Stop
            </Button>
          ) : (
            <Button variant="primary" icon={status === 'done' ? <RotateCcw size={14} /> : <Play size={14} />} onClick={run}>
              {status === 'done' ? 'Re-run' : 'Run optimisation'}
            </Button>
          )}
      </div>

      <div className="grid gap-4 xl:grid-cols-12">
        <Panel className="xl:col-span-4">
          <PanelHeader eyebrow="Configuration" title="Search parameters" />
          <div className="space-y-4 p-4">
            {[
              ['Annual budget', budget, setBudget, 100_000, 2_000_000, formatINR(budget)],
              ['Population', population, setPopulation, 20, 150, String(population)],
              ['Generations', generations, setGenerations, 20, 200, String(generations)],
              ['Mutation rate', mutation, setMutation, 0.02, 0.6, mutation.toFixed(2)],
            ].map(([label, v, set, min, max, txt]) => (
              <div key={label as string}>
                <div className="mb-1.5 flex justify-between text-[12px]">
                  <span className="text-tx-2">{label as string}</span>
                  <span className="num font-mono text-tx">{txt as string}</span>
                </div>
                <Slider value={v as number} min={min as number} max={max as number} step={label === 'Mutation rate' ? 0.01 : label === 'Annual budget' ? 10_000 : 1} onChange={(x) => (set as (n: number) => void)(x)} disabled={status === 'ga' || status === 'nsga'} label={label as string} />
              </div>
            ))}
            <div className="border-t border-line pt-3">
              <div className="eyebrow mb-2 text-[9.5px]">Threat scenarios (assumed annual frequency)</div>
              <ul className="space-y-1 text-[11.5px]">
                {DEFAULT_SCENARIOS.map((s) => (
                  <li key={s.id} className="flex justify-between gap-2">
                    <span className="truncate text-tx-2">{s.label}</span>
                    <span className="num shrink-0 font-mono text-tx-3">
                      {s.frequency}/yr · {formatINRCompact(s.assetValue)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </Panel>

        <div className="space-y-4 xl:col-span-8">
          <div className="grid gap-3 sm:grid-cols-3">
            <Panel className="p-4">
              <div className="eyebrow text-[9.5px]">No controls</div>
              <div className="num mt-1 font-display text-[22px] font-semibold text-tx-2">{formatINR(zero)}</div>
              <div className="text-[11px] text-tx-3">annual expected loss</div>
            </Panel>
            <Panel className="p-4">
              <div className="eyebrow text-[9.5px]">Current allocation · {formatINRCompact(currentCost)}</div>
              <div className="num mt-1 font-display text-[22px] font-semibold text-high">{formatINR(baseline)}</div>
              <div className="text-[11px] text-tx-3">residual expected loss</div>
            </Panel>
            <Panel className="p-4" glow={best ? C.ok : undefined}>
              <div className="eyebrow text-[9.5px]">GA optimum · {best ? formatINRCompact(best.cost) : '—'}</div>
              <div className="num mt-1 font-display text-[22px] font-semibold text-ok">{best ? <AnimatedNumber value={best.residualLoss} format={formatINR} duration={0.4} /> : '—'}</div>
              <div className="flex items-center gap-1 text-[11px] text-tx-3">
                {best && reduction > 0 && (
                  <>
                    <TrendingDown size={12} className="text-ok" /> {(reduction * 100).toFixed(1)}% below current
                  </>
                )}
                {!best && 'run the optimiser'}
              </div>
            </Panel>
          </div>

          <Panel>
            <PanelHeader eyebrow="Convergence" title={status === 'ga' ? `Generation ${conv.length ? conv[conv.length - 1].gen : 0} / ${generations}` : status === 'idle' && !conv.length ? 'Not yet run' : `${conv.length} generations`} actions={status === 'ga' && <Badge color={C.cyan} dot>Evolving</Badge>} />
            <div className="h-[220px] p-2">
              {conv.length ? (
                <ResponsiveContainer>
                  <LineChart data={conv} margin={{ left: 4, right: 10, top: 10 }}>
                    <CartesianGrid stroke="var(--line)" strokeDasharray="2 4" vertical={false} />
                    <XAxis dataKey="gen" tick={{ fill: 'var(--tx-3)', fontSize: 10 }} axisLine={false} tickLine={false} />
                    <YAxis tickFormatter={(v) => formatINRCompact(v)} tick={{ fill: 'var(--tx-3)', fontSize: 10 }} axisLine={false} tickLine={false} width={60} domain={['auto', 'auto']} />
                    <Tooltip contentStyle={tooltip} formatter={(v) => formatINR(Number(v))} labelFormatter={(l) => `Generation ${l}`} />
                    <Line dataKey="mean" name="Population mean" stroke={C.text3} strokeWidth={1.2} dot={false} isAnimationActive={false} />
                    <Line dataKey="best" name="Best" stroke={C.ok} strokeWidth={2.2} dot={false} isAnimationActive={false} />
                  </LineChart>
                </ResponsiveContainer>
              ) : (
                <div className="grid h-full place-items-center text-[12.5px] text-tx-3">Press “Run optimisation” to evolve allocations</div>
              )}
            </div>
          </Panel>
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-12">
        <Panel className="xl:col-span-7">
          <PanelHeader eyebrow="NSGA-II" title="Pareto front · spend vs residual loss" actions={status === 'nsga' && <Loader2 size={14} className="animate-spin text-tx-3" />} />
          <div className="h-[320px] p-2">
            {pareto.length ? (
              <ResponsiveContainer>
                <ScatterChart margin={{ left: 4, right: 16, top: 16, bottom: 8 }}>
                  <CartesianGrid stroke="var(--line)" strokeDasharray="2 4" />
                  <XAxis type="number" dataKey="cost" name="Spend" tickFormatter={(v) => formatINRCompact(v)} tick={{ fill: 'var(--tx-3)', fontSize: 10 }} axisLine={false} tickLine={false} />
                  <YAxis type="number" dataKey="residualLoss" name="Residual loss" tickFormatter={(v) => formatINRCompact(v)} tick={{ fill: 'var(--tx-3)', fontSize: 10 }} axisLine={false} tickLine={false} width={60} />
                  <ZAxis range={[70, 70]} />
                  <Tooltip contentStyle={tooltip} formatter={(v) => formatINR(Number(v))} cursor={{ strokeDasharray: '3 3' }} />
                  <Scatter data={pareto} line={{ stroke: C.cyan, strokeOpacity: 0.4 }} onClick={(p) => setPicked(p as unknown as OptimisationSolution)} className="cursor-pointer">
                    {pareto.map((p, i) => (
                      <Cell key={i} fill={picked === p ? C.cyan : C.xmodal} fillOpacity={picked === p ? 1 : 0.7} />
                    ))}
                  </Scatter>
                  <ReferenceDot x={currentCost} y={baseline} r={6} fill={C.high} stroke="none" label={{ value: 'current', fill: C.high, fontSize: 10, position: 'top' }} />
                  {best && <ReferenceDot x={best.cost} y={best.residualLoss} r={6} fill={C.ok} stroke="none" label={{ value: 'GA', fill: C.ok, fontSize: 10, position: 'bottom' }} />}
                </ScatterChart>
              </ResponsiveContainer>
            ) : (
              <div className="grid h-full place-items-center text-[12.5px] text-tx-3">{status === 'nsga' ? 'Sorting non-dominated fronts…' : 'Pareto front appears after the GA run'}</div>
            )}
          </div>
          {pareto.length > 0 && <div className="px-4 pb-3 text-[11.5px] text-tx-3">{pareto.length} non-dominated allocations · click any point to inspect it</div>}
        </Panel>

        <Panel className="xl:col-span-5">
          <PanelHeader eyebrow={picked ? 'Selected Pareto solution' : 'Recommended allocation'} title={show ? `${formatINR(show.cost)} → residual ${formatINR(show.residualLoss)}` : 'Current vs recommended'} />
          <div className="space-y-4 p-4">
            {DEFAULT_CONTROLS.map((c) => {
              const rec = show?.allocation[c.id]
              const max = Math.max(budget, currentCost)
              return (
                <div key={c.id}>
                  <div className="flex justify-between text-[12px]">
                    <span className="text-tx-2">{c.label}</span>
                    <span className="num font-mono text-tx-3">
                      {formatINRCompact(c.current)} → <span className="text-tx">{rec != null ? formatINRCompact(rec) : '—'}</span>
                    </span>
                  </div>
                  <div className="mt-1.5 space-y-1">
                    <div className="h-1.5 overflow-hidden rounded-full bg-surface-3">
                      <div className="h-full rounded-full opacity-40" style={{ width: `${(c.current / max) * 100}%`, background: CTRL_COLOR[c.id] }} />
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-surface-3">
                      <motion.div className="h-full rounded-full" animate={{ width: `${((rec ?? 0) / max) * 100}%` }} style={{ background: CTRL_COLOR[c.id] }} />
                    </div>
                  </div>
                  <div className="mt-1 text-[10.5px] text-tx-3">
                    effectiveness {(effect(c, c.current) * 100).toFixed(0)}% → {rec != null ? `${(effect(c, rec) * 100).toFixed(0)}%` : '—'} · max {(c.maxEffect * 100).toFixed(0)}%
                  </div>
                </div>
              )
            })}
            <div className={cn('flex gap-4 border-t border-line pt-3 text-[10.5px] text-tx-3')}>
              <span className="flex items-center gap-1.5">
                <span className="h-1.5 w-4 rounded-full bg-tx-3 opacity-40" /> current
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-1.5 w-4 rounded-full bg-cyan" /> recommended
              </span>
            </div>
          </div>
        </Panel>
      </div>
      <p className="text-[11.5px] text-tx-3">Optimisation runs in your browser over simulated threat scenarios. Control-effectiveness curves e(x) = max·(1 − e^(−x/k)) and scenario frequencies are demonstration assumptions, not measured values.</p>
    </div>
  )
}
