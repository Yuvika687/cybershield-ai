import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import {
  BrainCircuit,
  Check,
  ChevronRight,
  Crosshair,
  Download,
  Expand,
  Focus,
  GitBranch,
  ImageDown,
  Layers,
  Maximize,
  Minimize,
  Play,
  Share2,
  Route,
  Search,
  SlidersHorizontal,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import { CorrelationGraph, type GraphApi, type GraphFilters, type GraphLayout, type Selection } from '@/components/graph/CorrelationGraph'
import { CampaignTimeline } from '@/components/viz/CampaignTimeline'
import { CampaignPicker } from '@/components/campaign/CampaignPicker'
import { EdgeInspector, NodeInspector, Section } from '@/components/investigation/Inspectors'
import { Button, IconButton, KeyValue, Segmented } from '@/components/ui/primitives'
import { Slider, Tip } from '@/components/ui/controls'
import { CampaignStatusPill, ModalityIcon, OriginBadge, ScoreBar } from '@/components/ui/data'
import { useApp } from '@/store/app'
import { useCampaign, useCampaignGraph, useRisk } from '@/store/selectors'
import { entityTypeLabel } from '@/domain/graph'
import { evaluateRules } from '@/domain/rules'
import { MODALITIES, type EntityType } from '@/domain/types'
import { C, ENTITY_COLOR, MOD_COLOR, MOD_LABEL } from '@/lib/theme'
import { cn, download, formatINR, formatPct } from '@/lib/utils'

const ENTITY_TYPES: EntityType[] = ['person', 'organisation', 'domain', 'email_address', 'phone', 'account', 'ip', 'device']

export default function CorrelationGraphPage() {
  const { id } = useParams()
  const nav = useNavigate()
  const activeId = useApp((s) => s.activeCampaignId)
  const campaigns = useApp((s) => s.world.campaigns)
  const setActive = useApp((s) => s.setActiveCampaign)
  const cid = id && campaigns[id] ? id : campaigns[activeId] ? activeId : Object.keys(campaigns)[0]
  useEffect(() => {
    if (cid && cid !== activeId) setActive(cid)
  }, [cid, activeId, setActive])
  const campaign = useCampaign(cid)
  const g = useCampaignGraph(cid)
  const risk = useRisk(cid)
  if (!campaign) {
    return (
      <div className="grid h-full place-items-center p-8 text-center">
        <div>
          <Share2 size={28} className="mx-auto text-tx-3" />
          <div className="mt-3 text-[15px] font-semibold">No investigations yet</div>
          <p className="mt-1 text-[13px] text-tx-3">Create one or load a sample to see the correlation graph.</p>
          <Button className="mt-4" variant="primary" onClick={() => nav('/investigations')}>Open Investigations</Button>
        </div>
      </div>
    )
  }
  return (
    <div className="flex h-[calc(100vh-61px)] flex-col">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-line bg-surface/30 px-4 py-2.5 lg:px-6">
        <CampaignPicker value={cid} onChange={(x) => nav(`/graph/${x}`)} />
        <CampaignStatusPill s={campaign.status} />
        {campaign.origin === 'synthetic-demo' && <OriginBadge origin={campaign.origin} />}
        <div className="ml-auto flex items-center gap-2">
          <Metric label="Linked evidence" value={`${campaign.eventIds.length}`} color="var(--tx)" tip="Artefacts correlated into this campaign" />
          <Metric label="Correlation" value={campaign.eventIds.length > 1 ? formatPct(g?.confidence ?? 0) : '—'} color={C.xmodal} tip="How strongly the evidence is linked (edge weights). Not the fraud probability." />
          <Metric label="Fraud prob. P*" value={risk?.assessed ? risk.pReported.toFixed(2) : '—'} color={C.critical} tip="Noisy-OR fusion with corroboration" />
          <Link to={`/investigations/${cid}`} className="hidden sm:block">
            <Button size="sm" variant="secondary" iconRight={<ChevronRight size={13} />}>Investigation</Button>
          </Link>
        </div>
      </div>
      <div className="min-h-0 flex-1">
        <GraphView key={cid} cid={cid} />
      </div>
    </div>
  )
}

function Metric({ label, value, color, tip }: { label: string; value: string; color: string; tip: string }) {
  return (
    <Tip content={tip}>
      <div className="hidden items-baseline gap-2 rounded-lg border border-line bg-surface/60 px-2.5 py-1 lg:flex">
        <span className="text-[10.5px] text-tx-3">{label}</span>
        <span className="num font-mono text-[13px] font-semibold" style={{ color }}>{value}</span>
      </div>
    </Tip>
  )
}

export function GraphView({ cid }: { cid: string }) {
  const [search] = useSearchParams()
  const campaign = useCampaign(cid)!
  const g = useCampaignGraph(cid)
  const theme = useApp((s) => s.settings.theme)
  const tau = useApp((s) => s.settings.tauHours)
  const entities = useApp((s) => s.world.entities)
  const events = useApp((s) => s.world.events)
  const api = useRef<GraphApi>(null)
  const minimap = useRef<HTMLCanvasElement>(null)
  const shellRef = useRef<HTMLDivElement>(null)
  const [layout, setLayout] = useState<GraphLayout>('campaign')
  const [clean, setClean] = useState(true)
  const [panel, setPanel] = useState<'filters' | null>(null)
  const [full, setFull] = useState(false)
  const [sel, setSel] = useState<Selection>(() => (search.get('sel') ? { type: 'node', id: search.get('sel')! } : null))
  const [filters, setFilters] = useState<GraphFilters>({ modalities: [...MODALITIES], entityTypes: [...ENTITY_TYPES], minWeight: 0, window: null })
  const [isolate, setIsolate] = useState(false)
  const [q, setQ] = useState('')
  const [pathFrom, setPathFrom] = useState('')
  const [pathTo, setPathTo] = useState('')
  const [pathInfo, setPathInfo] = useState<string | null>(null)
  const [, force] = useState(0)
  const [forming, setForming] = useState(false)
  const formTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const replay = () => {
    const ts = [...new Set(campaign.eventIds.map((id) => events[id]?.timestamp).filter(Boolean).map((t) => new Date(t!).getTime()))].sort((a, b) => a - b)
    if (!ts.length) return
    if (formTimer.current) clearTimeout(formTimer.current)
    setForming(true)
    setSel(null)
    let k = 0
    const step = () => {
      if (k < ts.length) {
        setFilters((f) => ({ ...f, window: [ts[0] - 1, ts[k] + 1] }))
        k++
        formTimer.current = setTimeout(step, 1500)
      } else {
        setFilters((f) => ({ ...f, window: null }))
        setForming(false)
        setTimeout(() => api.current?.fit(), 80)
      }
    }
    step()
  }
  useEffect(() => () => { if (formTimer.current) clearTimeout(formTimer.current) }, [])
  // replay automatically whenever new evidence lands in the campaign
  const evCount = campaign.eventIds.length
  const prevCount = useRef(evCount)
  useEffect(() => {
    if (evCount > prevCount.current) setTimeout(() => api.current?.fit(), 300)
    prevCount.current = evCount
  }, [evCount])

  useEffect(() => {
    const h = () => setFull(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange', h)
    return () => document.removeEventListener('fullscreenchange', h)
  }, [])
  const selParam = search.get('sel')
  useEffect(() => {
    if (!selParam) return
    setSel({ type: 'node', id: selParam })
    const t = setTimeout(() => {
      api.current?.focus(selParam)
      force((x) => x + 1)
    }, 700)
    return () => clearTimeout(t)
  }, [selParam])
  useEffect(() => {
    if (isolate && sel?.type === 'node') api.current?.isolate(sel.id)
    else if (!isolate) api.current?.isolate(null)
  }, [isolate, sel])

  const nodes = g?.graph.nodes ?? []
  const edges = g?.graph.edges ?? []
  const selNode = sel?.type === 'node' ? nodes.find((n) => n.id === sel.id) : undefined
  const selEdge = sel?.type === 'edge' ? edges.find((e) => e.id === sel.id) : undefined
  const highlight = sel ? [sel.id, ...(selEdge ? [selEdge.source, selEdge.target] : [])] : []
  const found = q ? nodes.filter((n) => `${n.label} ${n.sublabel ?? ''}`.toLowerCase().includes(q.toLowerCase())).slice(0, 8) : []
  const hiddenCount = useMemo(() => {
    const cnt = new Map<string, number>()
    for (const e of edges) if (e.kind === 'extracted') cnt.set(e.target, (cnt.get(e.target) ?? 0) + 1)
    return nodes.filter((n) => n.kind === 'entity' && (cnt.get(n.id) ?? 0) === 1).length
  }, [nodes, edges])
  const rules = useMemo(() => evaluateRules(campaign, Object.values(events), entities, tau), [campaign, events, entities, tau])

  const pick = (id: string) => {
    setSel({ type: 'node', id })
    api.current?.focus(id)
  }
  const toggleFull = () => {
    if (document.fullscreenElement) document.exitFullscreen()
    else shellRef.current?.requestFullscreen?.()
  }
  const activeFilters = (filters.modalities.length < 3 ? 1 : 0) + (filters.entityTypes.length < ENTITY_TYPES.length ? 1 : 0) + (filters.minWeight > 0 ? 1 : 0) + (filters.window ? 1 : 0)

  return (
    <div ref={shellRef} className="flex h-full flex-col bg-bg">
      <div className="flex min-h-0 flex-1">
        {/* canvas */}
        <div className="relative min-w-0 flex-1 overflow-hidden">
          <div className="dot-grid absolute inset-0 opacity-60" />
          <div className="pointer-events-none absolute inset-0" style={{ background: 'radial-gradient(60% 55% at 50% 50%, rgba(34,211,238,.06), transparent 70%)' }} />
          {g && <CorrelationGraph graph={g.graph} layout={layout} filters={filters} selection={sel} onSelect={setSel} theme={theme} apiRef={api} minimapRef={minimap} clean={clean} className="absolute inset-0" />}

          {/* top toolbar */}
          <div className="absolute inset-x-3 top-3 flex flex-wrap items-start gap-2">
            <div className="relative">
              <div className="flex h-9 w-[240px] items-center gap-2 rounded-xl border border-line bg-surface/90 px-2.5 backdrop-blur">
                <Search size={14} className="text-tx-3" />
                <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find node…" className="h-full flex-1 bg-transparent text-[12.5px] text-tx outline-none placeholder:text-tx-3" aria-label="Find node" />
                {q && (
                  <button onClick={() => setQ('')} aria-label="Clear">
                    <X size={13} className="text-tx-3" />
                  </button>
                )}
              </div>
              {found.length > 0 && (
                <ul className="absolute left-0 top-10 z-20 w-[280px] rounded-xl border border-line bg-surface p-1 shadow-xl">
                  {found.map((n) => (
                    <li key={n.id}>
                      <button
                        onClick={() => {
                          if (n.kind === 'entity' && clean) {
                            const ev = edges.find((e) => e.kind === 'extracted' && e.target === n.id)?.source
                            if (ev && !api.current?.isExpanded(ev)) api.current?.toggleCollapse(ev)
                          }
                          setTimeout(() => pick(n.id), 40)
                          setQ('')
                        }}
                        className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[12px] hover:bg-surface-3"
                      >
                        {n.modality ? <ModalityIcon m={n.modality} size={13} /> : <span className="size-2 rounded-full" style={{ background: n.entityType ? ENTITY_COLOR[n.entityType] : C.xmodal }} />}
                        <span className="min-w-0 flex-1 truncate text-tx-2">{n.label}</span>
                        <span className="text-[10.5px] text-tx-3">{n.kind === 'entity' ? entityTypeLabel(n.entityType!) : n.kind}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className="flex items-center gap-1 rounded-xl border border-line bg-surface/90 p-1 backdrop-blur">
              <Segmented
                size="xs"
                value={layout}
                onChange={setLayout}
                layoutId="graph-layout"
                options={[
                  { value: 'campaign', label: 'Campaign' },
                  { value: 'force', label: 'Force' },
                  { value: 'radial', label: 'Radial' },
                  { value: 'hierarchical', label: 'Hierarchy' },
                ]}
              />
            </div>
            <Tip content={clean ? `Show all ${hiddenCount} single-source identifiers` : 'Hide identifiers that appear in only one artefact'}>
              <button
                onClick={() => {
                  const next = !clean
                  setClean(next)
                  setTimeout(() => api.current?.fit(), 60)
                }}
                className={cn('inline-flex h-9 items-center gap-2 rounded-xl border px-3 text-[12px] backdrop-blur', clean ? 'border-line bg-surface/90 text-tx-2' : 'border-cyan/40 bg-cyan/10 text-cyan')}
              >
                <Layers size={14} /> {clean ? `Clean view · ${hiddenCount} hidden` : 'All identifiers'}
              </button>
            </Tip>
            <button onClick={() => setPanel(panel ? null : 'filters')} className={cn('inline-flex h-9 items-center gap-2 rounded-xl border px-3 text-[12px] backdrop-blur', panel ? 'border-cyan/40 bg-cyan/10 text-cyan' : 'border-line bg-surface/90 text-tx-2')}>
              <SlidersHorizontal size={14} /> Filters
              {activeFilters > 0 && <span className="grid size-4 place-items-center rounded-full bg-cyan text-[10px] font-bold text-bg">{activeFilters}</span>}
            </button>
            <button onClick={replay} disabled={forming} className="inline-flex h-9 items-center gap-2 rounded-xl border border-violet/35 bg-violet/10 px-3 text-[12px] text-violet backdrop-blur hover:bg-violet/15 disabled:opacity-70">
              <Play size={13} /> {forming ? 'Forming campaign…' : 'Replay formation'}
            </button>
            <div className="ml-auto flex items-center gap-1 rounded-xl border border-line bg-surface/90 p-1 backdrop-blur">
              <IconButton label="Export graph image (PNG)" onClick={() => api.current?.exportPng(`${cid}-correlation-graph`)}>
                <ImageDown size={15} />
              </IconButton>
              <IconButton label="Export graph data (JSON)" onClick={() => download(`${cid}-graph.json`, JSON.stringify(g?.graph, null, 2))}>
                <Download size={15} />
              </IconButton>
              <IconButton label={full ? 'Exit fullscreen' : 'Fullscreen'} onClick={toggleFull}>
                {full ? <Minimize size={15} /> : <Maximize size={15} />}
              </IconButton>
            </div>
          </div>

          {/* filter drawer */}
          <AnimatePresence>
            {panel === 'filters' && (
              <motion.div initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -12 }} transition={{ duration: 0.18 }} className="absolute left-3 top-14 z-10 max-h-[calc(100%-120px)] w-[280px] overflow-y-auto rounded-2xl border border-line bg-surface/95 shadow-2xl backdrop-blur">
                <div className="flex items-center justify-between border-b border-line px-3.5 py-2.5">
                  <span className="text-[13px] font-semibold">Filters</span>
                  <button className="text-[11.5px] text-cyan hover:underline" onClick={() => { setFilters({ modalities: [...MODALITIES], entityTypes: [...ENTITY_TYPES], minWeight: 0, window: null }); api.current?.clearHighlight(); setPathInfo(null) }}>
                    Reset
                  </button>
                </div>
                <Section title="Modality">
                  <div className="flex flex-wrap gap-1.5">
                    {MODALITIES.map((m) => {
                      const on = filters.modalities.includes(m)
                      return (
                        <button key={m} aria-pressed={on} onClick={() => setFilters({ ...filters, modalities: on ? filters.modalities.filter((x) => x !== m) : [...filters.modalities, m] })} className="inline-flex h-7 items-center gap-1.5 rounded-md border px-2 text-[11.5px]" style={{ borderColor: on ? `${MOD_COLOR[m]}55` : 'var(--line)', color: on ? MOD_COLOR[m] : 'var(--tx-3)', background: on ? `${MOD_COLOR[m]}12` : 'transparent' }}>
                          <ModalityIcon m={m} size={12} className={on ? '' : 'opacity-40'} /> {MOD_LABEL[m]}
                        </button>
                      )
                    })}
                  </div>
                </Section>
                <Section title="Entity types">
                  <div className="grid grid-cols-2 gap-1">
                    {ENTITY_TYPES.map((t) => {
                      const on = filters.entityTypes.includes(t)
                      return (
                        <label key={t} className="flex cursor-pointer items-center gap-2 rounded-md px-1.5 py-1 text-[11.5px] text-tx-2 hover:bg-surface-3">
                          <input type="checkbox" className="accent-cyan" checked={on} onChange={() => setFilters({ ...filters, entityTypes: on ? filters.entityTypes.filter((x) => x !== t) : [...filters.entityTypes, t] })} />
                          <span className="size-1.5 rounded-full" style={{ background: ENTITY_COLOR[t] }} />
                          {entityTypeLabel(t)}
                        </label>
                      )
                    })}
                  </div>
                </Section>
                <Section title="Relationship strength" right={<span className="num font-mono text-[11px] text-xmodal">w ≥ {filters.minWeight.toFixed(2)}</span>}>
                  <Slider value={filters.minWeight} onChange={(v) => setFilters({ ...filters, minWeight: v })} color={C.xmodal} label="Minimum edge weight" />
                  <div className="mt-1.5 text-[10.5px] text-tx-3">w = s · exp(−|Δt| / τ), τ = {tau} h</div>
                </Section>
                <Section title="Path between nodes">
                  <div className="space-y-1.5">
                    {(
                      [
                        [pathFrom, setPathFrom, 'From'],
                        [pathTo, setPathTo, 'To'],
                      ] as const
                    ).map(([v, set, label]) => (
                      <select key={label} value={v} onChange={(e) => set(e.target.value)} className="h-8 w-full rounded-lg border border-line bg-bg-2 px-2 text-[11.5px] text-tx-2" aria-label={`Path ${label}`}>
                        <option value="">{label}…</option>
                        {nodes.map((n) => (
                          <option key={n.id} value={n.id}>
                            {n.kind === 'event' ? `● ${n.label}` : n.label}
                          </option>
                        ))}
                      </select>
                    ))}
                    <div className="flex gap-1.5">
                      <Button
                        size="xs"
                        variant="secondary"
                        icon={<Route size={12} />}
                        disabled={!pathFrom || !pathTo}
                        onClick={() => {
                          if (clean) setClean(false)
                          setTimeout(() => {
                            const n = api.current?.highlightPath(pathFrom, pathTo) ?? 0
                            setPathInfo(n ? `Connected in ${n} hop${n > 1 ? 's' : ''} (strongest-weight path)` : 'No visible path')
                          }, 60)
                        }}
                      >
                        Highlight path
                      </Button>
                      <Button size="xs" variant="ghost" onClick={() => { api.current?.clearHighlight(); setPathInfo(null) }}>
                        Clear
                      </Button>
                    </div>
                    {pathInfo && <div className="text-[11px] text-cyan">{pathInfo}</div>}
                  </div>
                </Section>
              </motion.div>
            )}
          </AnimatePresence>

          {/* view controls */}
          <div className="absolute bottom-3 left-3 flex flex-col gap-1 rounded-xl border border-line bg-surface/90 p-1 backdrop-blur">
            <IconButton label="Zoom in" onClick={() => api.current?.zoom(1.25)}>
              <ZoomIn size={15} />
            </IconButton>
            <IconButton label="Zoom out" onClick={() => api.current?.zoom(0.8)}>
              <ZoomOut size={15} />
            </IconButton>
            <IconButton label="Fit to screen" onClick={() => api.current?.fit()}>
              <Expand size={15} />
            </IconButton>
            <IconButton label="Isolate selected neighbourhood" active={isolate} disabled={sel?.type !== 'node'} onClick={() => setIsolate(!isolate)}>
              <Focus size={15} />
            </IconButton>
            <IconButton label="Expand / collapse selected event (or double-click it)" disabled={selNode?.kind !== 'event'} onClick={() => { if (selNode) { api.current?.toggleCollapse(selNode.id); force((x) => x + 1) } }}>
              <GitBranch size={15} />
            </IconButton>
            <IconButton label="Re-run layout" onClick={() => api.current?.relayout()}>
              <Crosshair size={15} />
            </IconButton>
          </div>
          <div className="pointer-events-none absolute bottom-3 left-[62px] hidden max-w-[56%] flex-wrap gap-1.5 text-[10.5px] lg:flex">
            {[
              ['Cross-modal link', C.xmodal, 'solid'],
              ['Extracted identifier', '#5d7090', 'solid'],
              ['Look-alike', C.high, 'dashed'],
            ].map(([l, c, s]) => (
              <span key={l} className="inline-flex items-center gap-1.5 rounded-md border border-line bg-surface/85 px-2 py-1 text-tx-2 backdrop-blur">
                <span className="w-4 border-t-2" style={{ borderColor: c, borderStyle: s as 'solid' }} /> {l}
              </span>
            ))}
            {clean && <span className="inline-flex items-center rounded-md border border-line bg-surface/85 px-2 py-1 text-tx-3 backdrop-blur">Double-click an event to expand its identifiers</span>}
          </div>
          <div className="absolute bottom-3 right-3 hidden overflow-hidden rounded-xl border border-line bg-surface/90 backdrop-blur md:block">
            <canvas ref={minimap} width={168} height={104} className="block cursor-pointer" aria-label="Graph mini-map — click to pan" />
          </div>
        </div>

        {/* inspector */}
        <aside className="hidden w-[350px] shrink-0 overflow-y-auto border-l border-line bg-surface/40 lg:block">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={sel?.id ?? 'none'} initial={{ opacity: 0, x: 8 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.16 }}>
              {selEdge ? (
                <EdgeInspector e={selEdge} nodes={nodes} tau={tau} onClose={() => setSel(null)} />
              ) : selNode ? (
                <NodeInspector n={selNode} cid={cid} edges={edges} nodes={nodes} onClose={() => setSel(null)} onPick={pick} entities={entities} />
              ) : (
                <CaseSummary cid={cid} rules={rules} onPickEdge={(id) => setSel({ type: 'edge', id })} />
              )}
            </motion.div>
          </AnimatePresence>
        </aside>
      </div>

      {/* synced timeline */}
      <div className="shrink-0 border-t border-line bg-surface/50 px-4 py-2.5">
        <CampaignTimeline
          items={campaign.timeline}
          window={filters.window}
          onWindow={(w) => setFilters({ ...filters, window: w })}
          highlight={highlight}
          onPick={(t) => {
            const nid = t.refIds.find((r) => nodes.some((n) => n.id === r))
            if (nid) pick(nid)
          }}
        />
      </div>
    </div>
  )
}

function CaseSummary({ cid, rules, onPickEdge }: { cid: string; rules: ReturnType<typeof evaluateRules>; onPickEdge: (id: string) => void }) {
  const campaign = useCampaign(cid)!
  const g = useCampaignGraph(cid)
  const risk = useRisk(cid)
  const nodes = g?.graph.nodes ?? []
  const links = (g?.graph.edges ?? []).filter((e) => e.kind === 'identifier' || e.kind === 'temporal').sort((a, b) => b.weight - a.weight)
  const matched = rules.filter((r) => r.matched).length
  return (
    <div>
      <div className="border-b border-line px-4 py-3.5">
        <div className="flex items-center gap-2">
          <span className="font-mono text-[12px] text-cyan">{campaign.id}</span>
          <OriginBadge origin={campaign.origin} />
        </div>
        <div className="mt-1 text-[14.5px] font-semibold leading-snug">{campaign.name}</div>
        <p className="mt-1 text-[12px] leading-relaxed text-tx-3">{campaign.summary}</p>
      </div>
      <div className="grid grid-cols-2 gap-2 border-b border-line p-3.5">
        <div className="rounded-xl border border-xmodal/25 bg-xmodal/[.05] p-2.5">
          <div className="text-[10.5px] text-xmodal">Correlation confidence</div>
          <div className="num font-display text-[22px] font-bold text-xmodal">{campaign.eventIds.length > 1 ? formatPct(g?.confidence ?? 0) : '—'}</div>
          <div className="text-[10.5px] text-tx-3">Are these events linked?</div>
        </div>
        <div className="rounded-xl border border-critical/25 bg-critical/[.05] p-2.5">
          <div className="text-[10.5px] text-critical">Fraud probability</div>
          <div className="num font-display text-[22px] font-bold text-critical">{risk?.assessed ? formatPct(risk.pReported) : '—'}</div>
          <div className="text-[10.5px] text-tx-3">Is it fraudulent?</div>
        </div>
      </div>
      <Section title={`Rule layer · ${matched}/${rules.length} matched`}>
        <ul className="space-y-2">
          {rules.map((r) => (
            <RuleRow key={r.id} r={r} />
          ))}
        </ul>
      </Section>
      <Section title="Learning layer (GNN)">
        <div className="flex gap-2.5 rounded-lg border border-dashed border-line-strong p-2.5">
          <BrainCircuit size={16} className="mt-0.5 shrink-0 text-violet" />
          <p className="text-[11.5px] leading-relaxed text-tx-3">
            Link prediction and node classification run on the backend graph service. It isn't connected in this session, so no GNN scores are shown. The edges and rule matches above are computed directly from the evidence.
          </p>
        </div>
      </Section>
      <Section title="Strongest relationships">
        <ul className="space-y-1.5">
          {links.map((e) => (
            <li key={e.id}>
              <button onClick={() => onPickEdge(e.id)} className="w-full rounded-lg border border-line px-2.5 py-2 text-left hover:border-xmodal/40">
                <div className="flex items-center justify-between gap-2 text-[11.5px]">
                  <span className="truncate text-tx-2">
                    {nodes.find((n) => n.id === e.source)?.label} ↔ {nodes.find((n) => n.id === e.target)?.label}
                  </span>
                  <span className="num shrink-0 font-mono text-xmodal">w {e.weight.toFixed(2)}</span>
                </div>
                <ScoreBar value={e.weight} color={C.xmodal} className="mt-1.5" height={3} />
                <div className="mt-1 truncate text-[10.5px] text-tx-3">via {e.matching}</div>
              </button>
            </li>
          ))}
          {!links.length && <li className="text-[11.5px] text-tx-3">Only one artefact — no cross-event links yet.</li>}
        </ul>
      </Section>
      <Section title="Transaction at risk">
        <KeyValue k="Reference" v={campaign.transaction.reference} mono />
        <KeyValue k="Exposure" v={formatINR(campaign.transaction.assetValue)} />
        <KeyValue k="Control effectiveness" v={formatPct(campaign.transaction.controlEffectiveness)} />
        <div className="mt-2.5 flex gap-3">
          <Link to="/risk/assessment" className="text-[11.5px] text-cyan hover:underline">Risk assessment →</Link>
          <Link to="/response" className="text-[11.5px] text-cyan hover:underline">AI response →</Link>
        </div>
      </Section>
      <div className="px-4 py-3 text-[11px] leading-relaxed text-tx-3">Click a node or link to inspect it. Drag nodes to rearrange, scroll to zoom, double-click an event to expand its identifiers.</div>
    </div>
  )
}

function RuleRow({ r }: { r: ReturnType<typeof evaluateRules>[number] }) {
  const [open, setOpen] = useState(r.matched && r.conditions.length > 1)
  return (
    <li className={cn('rounded-lg border px-2.5 py-2', r.matched ? 'border-ok/30 bg-ok/[.04]' : 'border-line')}>
      <button onClick={() => setOpen(!open)} className="flex w-full items-start gap-2 text-left">
        <span className={cn('mt-0.5 grid size-4 shrink-0 place-items-center rounded-full', r.matched ? 'bg-ok/20 text-ok' : 'bg-surface-3 text-tx-3')}>{r.matched ? <Check size={10} strokeWidth={3} /> : <X size={10} />}</span>
        <span className="min-w-0 flex-1">
          <span className="block text-[12px] font-medium text-tx">{r.name}</span>
          <span className="font-mono text-[10px] text-tx-3">{r.id}</span>
        </span>
      </button>
      {open && (
        <ul className="mt-1.5 space-y-1 pl-6">
          {r.conditions.map((c) => (
            <li key={c.text} className="flex gap-1.5 text-[11px] leading-snug" style={{ color: c.ok ? 'var(--tx-2)' : 'var(--tx-3)' }}>
              <span style={{ color: c.ok ? C.ok : C.text3 }}>{c.ok ? '✓' : '·'}</span> {c.text}
            </li>
          ))}
        </ul>
      )}
    </li>
  )
}

