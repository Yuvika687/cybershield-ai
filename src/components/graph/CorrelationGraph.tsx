/* ------------------------------------------------------------------ */
/* Cross-Modal Correlation Graph — the platform's signature view.      */
/* Cytoscape renders nodes/edges; a synced canvas overlay draws the    */
/* campaign hull and the signals travelling along weighted edges.      */
/* Positions are stable: new evidence animates in, nothing reshuffles. */
/* ------------------------------------------------------------------ */
import { useEffect, useImperativeHandle, useRef, type Ref } from 'react'
import cytoscape, { type Core, type ElementDefinition, type NodeSingular } from 'cytoscape'
import type { CampaignGraph, EntityType, GraphNode, Modality } from '@/domain/types'
import { buildStylesheet, ENTITY_SHAPE, iconUri, nodeColor, PALETTE } from './graphStyle'
import { C, MOD_COLOR, prefersReducedMotion } from '@/lib/theme'
import { cn } from '@/lib/utils'

export type GraphLayout = 'campaign' | 'force' | 'radial' | 'hierarchical'
export interface GraphFilters {
  modalities: Modality[]
  entityTypes: EntityType[]
  minWeight: number
  /** inclusive time window for event nodes (ms epoch) */
  window: [number, number] | null
}
export type Selection = { type: 'node' | 'edge'; id: string } | null

export interface GraphApi {
  fit: () => void
  zoom: (factor: number) => void
  exportPng: (name?: string) => void
  focus: (id: string) => void
  isolate: (id: string | null) => void
  highlightPath: (from: string, to: string) => number
  clearHighlight: () => void
  toggleCollapse: (id: string) => void
  expandAll: (on: boolean) => void
  isExpanded: (id: string) => boolean
  relayout: () => void
  core: () => Core | null
}

interface Props {
  graph: CampaignGraph
  layout?: GraphLayout
  filters?: GraphFilters
  selection?: Selection
  onSelect?: (s: Selection) => void
  theme?: 'dark' | 'light'
  compact?: boolean
  signals?: boolean
  hull?: boolean
  interactive?: boolean
  apiRef?: Ref<GraphApi | null>
  onViewport?: () => void
  className?: string
  minimapRef?: React.RefObject<HTMLCanvasElement | null>
  /** hide identifiers that belong to a single event until that event is expanded */
  clean?: boolean
}

const W = 1000
const H = 640

function sizeFor(n: GraphNode, shared: boolean) {
  if (n.kind === 'campaign') return 66
  if (n.kind === 'event') return 42 + (n.score ?? 0.3) * 22
  return shared ? 30 : 24
}

function toElements(graph: CampaignGraph): ElementDefinition[] {
  const extractedCount = new Map<string, number>()
  for (const e of graph.edges) if (e.kind === 'extracted') extractedCount.set(e.target, (extractedCount.get(e.target) ?? 0) + 1)
  const nodeById = new Map(graph.nodes.map((n) => [n.id, n]))
  const els: ElementDefinition[] = graph.nodes.map((n) => {
    const shared = (extractedCount.get(n.id) ?? 0) > 1
    const color = n.kind === 'entity' && n.reputation === 'malicious' ? C.critical : nodeColor(n)
    const iconKind = n.kind === 'event' ? n.modality! : n.kind === 'campaign' ? 'campaign' : n.entityType!
    const label =
      n.kind === 'event' ? `${n.label}${n.score != null ? ` · ${Math.round(n.score * 100)}%` : ' · unscored'}` : n.kind === 'campaign' ? n.label : n.label
    return {
      group: 'nodes',
      data: {
        id: n.id,
        kind: n.kind,
        modality: n.modality,
        entityType: n.entityType,
        reputation: n.reputation,
        label,
        color,
        icon: iconUri(iconKind, color),
        size: sizeFor(n, shared),
        shape: n.kind === 'entity' ? ENTITY_SHAPE[n.entityType!] : n.kind === 'campaign' ? 'ellipse' : 'round-rectangle',
        shared,
        ghost: n.kind === 'entity' && n.reputation === 'trusted' && n.entityType === 'domain',
        ts: n.timestamp ? new Date(n.timestamp).getTime() : null,
        score: n.score,
      },
    }
  })
  for (const e of graph.edges) {
    const src = nodeById.get(e.source)
    const shared = e.kind === 'extracted' && (extractedCount.get(e.target) ?? 0) > 1
    const width = e.kind === 'identifier' || e.kind === 'temporal' ? 1.5 + e.weight * 5 : e.kind === 'similarity' ? 1.6 : 1
    els.push({
      group: 'edges',
      data: {
        id: e.id,
        source: e.source,
        target: e.target,
        kind: e.kind,
        weight: e.weight,
        width,
        selWidth: width + 1.5,
        wlabel: `w ${e.weight.toFixed(2)}`,
        shared,
        color: src?.modality ? MOD_COLOR[src.modality] : nodeById.get(e.target)?.modality ? MOD_COLOR[nodeById.get(e.target)!.modality!] : C.xmodal,
      },
    })
  }
  return els
}


/**
 * Deterministic campaign layout: event nodes on an outer triangle by modality,
 * shared identifiers evenly spaced on an inner ring (ordered by the events they
 * join), private identifiers fanned outward from their event.
 */
export function campaignLayout(graph: CampaignGraph, width = W, height = H) {
  const cx = width / 2
  const cy = height / 2
  const rx = width * 0.33
  const ry = height * 0.36
  const pos: Record<string, { x: number; y: number }> = {}
  const anchor = { email: 180, voice: 0, document: 90 } as const
  const events = graph.nodes.filter((n) => n.kind === 'event')
  const byMod: Record<string, GraphNode[]> = {}
  for (const e of events) (byMod[e.modality!] ??= []).push(e)
  const evAngle: Record<string, number> = {}
  for (const [mod, list] of Object.entries(byMod))
    list.forEach((n, i) => {
      const deg = anchor[mod as keyof typeof anchor] + (i - (list.length - 1) / 2) * 22
      evAngle[n.id] = (deg * Math.PI) / 180
      pos[n.id] = { x: cx + Math.cos(evAngle[n.id]) * rx, y: cy + Math.sin(evAngle[n.id]) * ry }
    })
  const camp = graph.nodes.find((n) => n.kind === 'campaign')
  if (camp) pos[camp.id] = { x: cx, y: cy }
  const nb = new Map<string, string[]>()
  for (const e of graph.edges) if (e.kind === 'extracted') (nb.get(e.target) ?? nb.set(e.target, []).get(e.target)!).push(e.source)
  const modOf = new Map(events.map((e) => [e.id, e.modality!]))
  const entities = graph.nodes.filter((n) => n.kind === 'entity')
  const shared = entities.filter((n) => (nb.get(n.id)?.length ?? 0) >= 2)
  // shared identifiers sit on the ring between the modalities they join
  const arcs: Record<'top' | 'br' | 'bl', { from: number; to: number; items: GraphNode[] }> = { top: { from: 180, to: 360, items: [] }, br: { from: 0, to: 90, items: [] }, bl: { from: 90, to: 180, items: [] } }
  for (const n of shared) {
    const mods = new Set(nb.get(n.id)!.map((id) => modOf.get(id)))
    if (mods.has('email') && mods.has('voice')) arcs.top.items.push(n)
    else if (mods.has('voice') && mods.has('document')) arcs.br.items.push(n)
    else if (mods.has('email') && mods.has('document')) arcs.bl.items.push(n)
    else arcs.top.items.push(n)
  }
  for (const k of ['br', 'bl'] as const) while (arcs[k].items.length > 2) arcs.top.items.push(arcs[k].items.pop()!)
  for (const arc of Object.values(arcs))
    arc.items.forEach((n, i) => {
      const a = ((arc.from + ((i + 1) / (arc.items.length + 1)) * (arc.to - arc.from)) * Math.PI) / 180
      pos[n.id] = { x: cx + Math.cos(a) * rx, y: cy + Math.sin(a) * ry }
    })
  // private identifiers fan outward from their single event
  const fan = new Map<string, number>()
  const privCount = new Map<string, number>()
  for (const n of entities) if ((nb.get(n.id)?.length ?? 0) === 1) privCount.set(nb.get(n.id)![0], (privCount.get(nb.get(n.id)![0]) ?? 0) + 1)
  for (const n of entities) {
    const evs = nb.get(n.id) ?? []
    if (evs.length !== 1) continue
    const ev = evs[0]
    const k = fan.get(ev) ?? 0
    fan.set(ev, k + 1)
    const total = privCount.get(ev) ?? 1
    const a = (evAngle[ev] ?? 0) + (k - (total - 1) / 2) * 0.5
    const p = pos[ev] ?? { x: cx, y: cy }
    pos[n.id] = { x: p.x + Math.cos(a) * 150, y: p.y + Math.sin(a) * 120 }
  }
  for (const e of graph.edges) {
    if (e.kind === 'similarity' && !pos[e.target] && pos[e.source]) {
      const p = pos[e.source]
      const a = Math.atan2(p.y - cy, p.x - cx)
      pos[e.target] = { x: p.x + Math.cos(a) * 130, y: p.y + Math.sin(a) * 110 }
    }
  }
  let extra = 0
  for (const n of graph.nodes) if (!pos[n.id]) pos[n.id] = { x: cx + rx + 160, y: cy - 200 + extra++ * 70 }
  return pos
}

function runLayout(cy: Core, layout: GraphLayout, graph: CampaignGraph, animate: boolean) {
  const reduce = prefersReducedMotion()
  const anim = animate && !reduce
  if (layout === 'campaign') {
    const pos = campaignLayout(graph, W, H)
    cy.layout({ name: 'preset', positions: (n: NodeSingular) => pos[n.id()] ?? { x: W / 2, y: H / 2 }, animate: anim, animationDuration: 650, animationEasing: 'ease-out-cubic', fit: true, padding: 40 } as cytoscape.LayoutOptions).run()
  } else if (layout === 'force') {
    cy.layout({ name: 'cose', animate: anim ? 'end' : false, animationDuration: 650, nodeRepulsion: () => 9000, idealEdgeLength: () => 90, gravity: 0.6, numIter: 1500, fit: true, padding: 40, randomize: false } as cytoscape.LayoutOptions).run()
  } else if (layout === 'radial') {
    cy.layout({
      name: 'concentric',
      concentric: (n: NodeSingular) => (n.data('kind') === 'campaign' ? 3 : n.data('kind') === 'event' ? 2 : n.data('shared') ? 1.5 : 1),
      levelWidth: () => 0.5,
      minNodeSpacing: 26,
      animate: anim,
      animationDuration: 650,
      fit: true,
      padding: 40,
    } as cytoscape.LayoutOptions).run()
  } else {
    const roots = cy.nodes('[kind = "campaign"]')
    cy.layout({ name: 'breadthfirst', directed: false, roots: roots.length ? roots : cy.nodes('[kind = "event"]'), spacingFactor: 1.05, animate: anim, animationDuration: 650, fit: true, padding: 40 } as cytoscape.LayoutOptions).run()
  }
}

/** Convex hull (monotone chain) */
function hull(pts: { x: number; y: number }[]) {
  if (pts.length < 3) return pts
  const p = [...pts].sort((a, b) => a.x - b.x || a.y - b.y)
  const cross = (o: { x: number; y: number }, a: { x: number; y: number }, b: { x: number; y: number }) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x)
  const lo: typeof p = []
  for (const q of p) {
    while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop()
    lo.push(q)
  }
  const up: typeof p = []
  for (let i = p.length - 1; i >= 0; i--) {
    const q = p[i]
    while (up.length >= 2 && cross(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop()
    up.push(q)
  }
  return [...lo.slice(0, -1), ...up.slice(0, -1)]
}

export function CorrelationGraph({ graph, layout = 'campaign', filters, selection, onSelect, theme = 'dark', compact, signals = true, hull: showHull = true, interactive = true, apiRef, onViewport, className, minimapRef, clean = false }: Props) {
  const containerRef = useRef<HTMLDivElement>(null)
  const overlayRef = useRef<HTMLCanvasElement>(null)
  const cyRef = useRef<Core | null>(null)
  const graphRef = useRef(graph)
  const layoutRef = useRef(layout)
  const collapsed = useRef(new Set<string>())
  const expanded = useRef(new Set<string>())
  const cleanRef = useRef(clean)
  cleanRef.current = clean
  const isolated = useRef<string | null>(null)
  const onSelectRef = useRef(onSelect)
  const onViewportRef = useRef(onViewport)
  onSelectRef.current = onSelect
  onViewportRef.current = onViewport
  graphRef.current = graph

  /* ------------------------------ mount ------------------------------ */
  useEffect(() => {
    if (!containerRef.current) return
    const cy = cytoscape({
      container: containerRef.current,
      elements: toElements(graph),
      style: buildStylesheet(PALETTE[theme], !!compact),
      layout: { name: 'preset' },
      minZoom: 0.25,
      maxZoom: 3,
      boxSelectionEnabled: false,
      autoungrabify: !interactive,
      userPanningEnabled: interactive,
      userZoomingEnabled: interactive,
      pixelRatio: 'auto',
    })
    cyRef.current = cy
    runLayout(cy, layout, graph, false)
    cy.fit(undefined, compact ? 18 : 40)

    cy.on('tap', 'node', (e) => onSelectRef.current?.({ type: 'node', id: e.target.id() }))
    cy.on('tap', 'edge', (e) => onSelectRef.current?.({ type: 'edge', id: e.target.id() }))
    cy.on('tap', (e) => {
      if (e.target === cy) onSelectRef.current?.(null)
    })
    cy.on('dbltap', 'node', (e) => toggleCollapse(e.target.id()))
    if (interactive) {
      cy.on('mouseover', 'node', (e) => {
        if (isolated.current) return
        const n = e.target as NodeSingular
        const hood = n.closedNeighborhood()
        cy.elements().not(hood).addClass('faded')
        hood.addClass('hl')
        containerRef.current!.style.cursor = 'pointer'
      })
      cy.on('mouseout', 'node', () => {
        if (isolated.current) return
        cy.elements().removeClass('faded hl')
        containerRef.current!.style.cursor = ''
      })
    }
    cy.on('viewport render', () => onViewportRef.current?.())
    const ro = new ResizeObserver(() => {
      cy.resize()
      resizeOverlay()
    })
    ro.observe(containerRef.current)
    return () => {
      ro.disconnect()
      cy.destroy()
      cyRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  /* ------------------------- theme / compact ------------------------- */
  useEffect(() => {
    cyRef.current?.style(buildStylesheet(PALETTE[theme], !!compact))
  }, [theme, compact])

  /* ------------------------- incremental diff ------------------------ */
  useEffect(() => {
    const cy = cyRef.current
    if (!cy) return
    const els = toElements(graph)
    const nextIds = new Set(els.map((e) => e.data.id as string))
    const removed = cy.elements().filter((e) => !nextIds.has(e.id()))
    removed.remove()
    const added: ElementDefinition[] = []
    for (const el of els) {
      const existing = cy.getElementById(el.data.id as string)
      if (existing.nonempty()) existing.data(el.data)
      else added.push(el)
    }
    if (!added.length) return
    const reduce = prefersReducedMotion()
    const target = layoutRef.current === 'campaign' ? campaignLayout(graph, W, H) : null
    const addedNodes = added.filter((a) => a.group === 'nodes')
    const addedEdges = added.filter((a) => a.group === 'edges')
    // place new nodes: start at a connected existing node (signal origin), animate outward
    for (const n of addedNodes) {
      const id = n.data.id as string
      const end = target?.[id] ?? { x: W / 2 + (Math.random() - 0.5) * 200, y: H / 2 + (Math.random() - 0.5) * 160 }
      const anchorEdge = graph.edges.find((e) => (e.target === id && cy.getElementById(e.source).nonempty()) || (e.source === id && cy.getElementById(e.target).nonempty()))
      const anchorId = anchorEdge ? (anchorEdge.target === id ? anchorEdge.source : anchorEdge.target) : null
      const start = anchorId ? cy.getElementById(anchorId).position() : end
      n.position = reduce ? end : { ...start }
      n.style = reduce ? undefined : { opacity: 0 }
      cy.add(n)
      if (!reduce) {
        cy.getElementById(id).animate({ position: end, style: { opacity: 1 } }, { duration: 700, easing: 'ease-out-cubic' })
      }
    }
    for (const e of addedEdges) {
      cy.add({ ...e, style: reduce ? undefined : { opacity: 0 } })
      if (!reduce) {
        const el = cy.getElementById(e.data.id as string)
        el.animate({ style: { opacity: e.data.kind === 'membership' ? 0.35 : 0.85 } }, { duration: 650, easing: 'ease-in-out-sine', complete: () => el.removeStyle('opacity') })
      }
    }
    if (layoutRef.current !== 'campaign') runLayout(cy, layoutRef.current, graph, true)
    else if (addedNodes.length) {
      setTimeout(() => cyRef.current?.animate({ fit: { eles: cy.elements(':visible'), padding: compact ? 18 : 40 } }, { duration: reduce ? 0 : 600, easing: 'ease-in-out-cubic' }), 120)
    }
    applyFilters()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [graph])

  /* ------------------------------ layout ----------------------------- */
  useEffect(() => {
    if (layoutRef.current === layout) return
    layoutRef.current = layout
    const cy = cyRef.current
    if (cy) runLayout(cy, layout, graphRef.current, true)
  }, [layout])

  /* ----------------------------- filters ----------------------------- */
  function applyFilters() {
    const cy = cyRef.current
    if (!cy) return
    cy.batch(() => {
      cy.elements().removeClass('hidden')
      if (filters) {
        cy.nodes('[kind = "event"]').forEach((n) => {
          const m = n.data('modality') as Modality
          const ts = n.data('ts') as number | null
          const outOfWindow = filters.window && ts != null && (ts < filters.window[0] || ts > filters.window[1])
          if (!filters.modalities.includes(m) || outOfWindow) n.addClass('hidden')
        })
        cy.nodes('[kind = "entity"]').forEach((n) => {
          if (!filters.entityTypes.includes(n.data('entityType'))) n.addClass('hidden')
        })
        cy.edges().forEach((e) => {
          const k = e.data('kind')
          if ((k === 'identifier' || k === 'temporal' || k === 'similarity') && e.data('weight') < filters.minWeight) e.addClass('hidden')
        })
        // entities left without any visible event become hidden
        cy.nodes('[kind = "entity"]').forEach((n) => {
          const visibleEvent = n.neighborhood('node[kind = "event"]').filter((x) => !x.hasClass('hidden'))
          const viaSimilarity = n.connectedEdges('[kind = "similarity"]').connectedNodes().filter((x) => x.id() !== n.id() && x.neighborhood('node[kind = "event"]').some((y) => !(y as cytoscape.NodeSingular).hasClass('hidden')))
          if (visibleEvent.empty() && viaSimilarity.empty()) n.addClass('hidden')
        })
      }
      cy.nodes('[kind = "event"]').forEach((n) => {
        const id = n.id()
        const isCollapsed = cleanRef.current ? !expanded.current.has(id) : collapsed.current.has(id)
        n.toggleClass('collapsed', isCollapsed && !cleanRef.current)
        n.toggleClass('expandable', cleanRef.current && isCollapsed)
        if (!isCollapsed) return
        n.neighborhood('node[kind = "entity"]').forEach((x) => {
          if (x.neighborhood('node[kind = "event"]').length <= 1 && !x.selected()) x.addClass('hidden')
        })
      })
      cy.edges().forEach((e) => {
        if (e.source().hasClass('hidden') || e.target().hasClass('hidden')) e.addClass('hidden')
      })
    })
  }
  useEffect(applyFilters, [filters])

  /* ---------------------------- selection ---------------------------- */
  useEffect(() => {
    const cy = cyRef.current
    if (!cy) return
    cy.elements().unselect()
    if (selection) cy.getElementById(selection.id).select()
  }, [selection, graph])

  function toggleCollapse(id: string) {
    const cy = cyRef.current
    if (!cy || cy.getElementById(id).data('kind') !== 'event') return
    const set = cleanRef.current ? expanded.current : collapsed.current
    if (set.has(id)) set.delete(id)
    else set.add(id)
    applyFilters()
  }
  function expandAll(on: boolean) {
    const cy = cyRef.current
    if (!cy) return
    expanded.current = on ? new Set(cy.nodes('[kind = "event"]').map((n) => n.id())) : new Set()
    collapsed.current = new Set()
    applyFilters()
    setTimeout(() => cyRef.current?.animate({ fit: { eles: cyRef.current.elements(':visible'), padding: 50 } }, { duration: 450 }), 30)
  }
  useEffect(() => {
    applyFilters()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clean])

  /* ------------------------------ api -------------------------------- */
  useImperativeHandle(
    apiRef,
    (): GraphApi => ({
      fit: () => cyRef.current?.animate({ fit: { eles: cyRef.current.elements(':visible'), padding: 40 } }, { duration: 450, easing: 'ease-in-out-cubic' }),
      zoom: (f) => {
        const cy = cyRef.current
        if (!cy) return
        cy.animate({ zoom: { level: cy.zoom() * f, renderedPosition: { x: cy.width() / 2, y: cy.height() / 2 } } }, { duration: 220 })
      },
      exportPng: (name = 'correlation-graph') => {
        const cy = cyRef.current
        if (!cy) return
        const uri = cy.png({ full: true, scale: 2, bg: theme === 'dark' ? '#0A0F1A' : '#F4F7FB' })
        const a = document.createElement('a')
        a.href = uri
        a.download = `${name}.png`
        a.click()
      },
      focus: (id) => {
        const cy = cyRef.current
        const n = cy?.getElementById(id)
        if (!cy || !n || n.empty()) return
        cy.animate({ center: { eles: n }, zoom: Math.max(cy.zoom(), 1.4) }, { duration: 500, easing: 'ease-in-out-cubic' })
        n.select()
      },
      isolate: (id) => {
        const cy = cyRef.current
        if (!cy) return
        isolated.current = id
        cy.elements().removeClass('faded hl path')
        if (!id) return
        const n = cy.getElementById(id)
        const keep = n.closedNeighborhood().union(n.closedNeighborhood().closedNeighborhood('node[kind = "event"]'))
        cy.elements().not(keep).addClass('faded')
        keep.addClass('hl')
        cy.animate({ fit: { eles: keep, padding: 60 } }, { duration: 500 })
      },
      highlightPath: (from, to) => {
        const cy = cyRef.current
        if (!cy) return 0
        cy.elements().removeClass('path faded')
        const res = cy.elements(':visible').aStar({ root: cy.getElementById(from), goal: cy.getElementById(to), weight: (e) => 1.05 - (e.data('weight') ?? 0.5) })
        if (!res.found) return 0
        cy.elements().not(res.path).addClass('faded')
        res.path.addClass('path')
        isolated.current = 'path'
        return res.path.edges().length
      },
      clearHighlight: () => {
        isolated.current = null
        cyRef.current?.elements().removeClass('path faded hl')
      },
      toggleCollapse,
      expandAll,
      isExpanded: (id) => (cleanRef.current ? expanded.current.has(id) : !collapsed.current.has(id)),
      relayout: () => cyRef.current && runLayout(cyRef.current, layoutRef.current, graphRef.current, true),
      core: () => cyRef.current,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [theme],
  )

  /* -------------------- overlay: hull + travelling signals -------------------- */
  function resizeOverlay() {
    const c = overlayRef.current
    const box = containerRef.current
    if (!c || !box) return
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    c.width = box.clientWidth * dpr
    c.height = box.clientHeight * dpr
    c.style.width = `${box.clientWidth}px`
    c.style.height = `${box.clientHeight}px`
  }
  useEffect(() => {
    resizeOverlay()
    let raf = 0
    const t0 = performance.now()
    const draw = (now: number) => {
      raf = requestAnimationFrame(draw)
      const cy = cyRef.current
      const c = overlayRef.current
      if (!cy || !c) return
      const ctx = c.getContext('2d')!
      const dpr = c.width / Math.max(1, c.clientWidth)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, c.clientWidth, c.clientHeight)
      const t = (now - t0) / 1000
      const reduce = prefersReducedMotion()

      // campaign hull around event nodes + campaign node
      const camp = cy.nodes('[kind = "campaign"]')
      // a cluster needs at least two correlated events — never draw one around a lone artefact
      if (showHull && camp.nonempty() && cy.nodes('[kind = "event"]').filter((n) => n.visible()).length >= 2) {
        const pts: { x: number; y: number }[] = []
        cy.nodes('[kind = "event"], [kind = "campaign"]')
          .filter((n) => n.visible())
          .forEach((n) => {
            const p = n.renderedPosition()
            const r = (n.renderedWidth() / 2) * 1.0 + 26 * cy.zoom()
            for (let k = 0; k < 10; k++) pts.push({ x: p.x + Math.cos((k / 10) * Math.PI * 2) * r, y: p.y + Math.sin((k / 10) * Math.PI * 2) * r })
          })
        const h = hull(pts)
        if (h.length > 2) {
          ctx.beginPath()
          // smooth closed curve through hull midpoints
          for (let i = 0; i < h.length; i++) {
            const a = h[i]
            const b = h[(i + 1) % h.length]
            const m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
            if (i === 0) ctx.moveTo(m.x, m.y)
            const n2 = h[(i + 2) % h.length]
            const m2 = { x: (b.x + n2.x) / 2, y: (b.y + n2.y) / 2 }
            ctx.quadraticCurveTo(b.x, b.y, m2.x, m2.y)
          }
          ctx.closePath()
          const cp = camp.first().renderedPosition()
          const g = ctx.createRadialGradient(cp.x, cp.y, 0, cp.x, cp.y, 320 * cy.zoom())
          g.addColorStop(0, 'rgba(34,211,238,0.085)')
          g.addColorStop(1, 'rgba(34,211,238,0.015)')
          ctx.fillStyle = g
          ctx.fill()
          ctx.setLineDash([4, 6])
          ctx.lineDashOffset = reduce ? 0 : -t * 8
          ctx.strokeStyle = 'rgba(34,211,238,0.38)'
          ctx.lineWidth = 1
          ctx.stroke()
          ctx.setLineDash([])
        }
      }

      if (!signals || reduce) return
      // signals: particles travel along weighted correlation edges and shared-entity links
      cy.edges(':visible').forEach((e) => {
        const kind = e.data('kind')
        const isLink = kind === 'identifier' || kind === 'temporal'
        const isShared = kind === 'extracted' && e.data('shared')
        const isMember = kind === 'membership'
        if (!isLink && !isShared && !isMember) return
        if (e.hasClass('faded')) return
        const a = e.source().renderedPosition()
        const b = e.target().renderedPosition()
        const w = e.data('weight') as number
        const color = isLink ? (kind === 'temporal' ? C.blue : C.xmodal) : isMember ? C.xmodal : (e.data('color') as string)
        const count = isLink ? 2 : 1
        const speed = isLink ? 0.18 + w * 0.25 : isMember ? 0.12 : 0.22
        const seed = (e.id().length * 37) % 100 / 100
        for (let k = 0; k < count; k++) {
          let f = (t * speed + seed + k / count) % 1
          if (isMember) f = 1 - f // campaign gathers evidence inward
          const x = a.x + (b.x - a.x) * f
          const y = a.y + (b.y - a.y) * f
          const r = (isLink ? 2.4 : 1.7) * Math.min(1.4, Math.max(0.7, cy.zoom()))
          const glow = ctx.createRadialGradient(x, y, 0, x, y, r * 4)
          glow.addColorStop(0, color + 'cc')
          glow.addColorStop(1, color + '00')
          ctx.fillStyle = glow
          ctx.beginPath()
          ctx.arc(x, y, r * 4, 0, Math.PI * 2)
          ctx.fill()
          ctx.fillStyle = '#ffffff'
          ctx.globalAlpha = 0.85
          ctx.beginPath()
          ctx.arc(x, y, r * 0.6, 0, Math.PI * 2)
          ctx.fill()
          ctx.globalAlpha = 1
        }
      })
    }
    raf = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(raf)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signals, showHull, compact])

  /* ------------------------------ minimap ---------------------------- */
  useEffect(() => {
    if (!minimapRef) return
    let raf = 0
    const draw = () => {
      raf = requestAnimationFrame(draw)
      const cy = cyRef.current
      const c = minimapRef.current
      if (!cy || !c) return
      const ctx = c.getContext('2d')!
      const w = c.width
      const h = c.height
      ctx.clearRect(0, 0, w, h)
      const bb = cy.elements(':visible').boundingBox()
      if (!isFinite(bb.w) || bb.w === 0) return
      const pad = 8
      const s = Math.min((w - pad * 2) / bb.w, (h - pad * 2) / bb.h)
      const ox = (w - bb.w * s) / 2 - bb.x1 * s
      const oy = (h - bb.h * s) / 2 - bb.y1 * s
      ctx.strokeStyle = 'rgba(125,166,255,0.18)'
      ctx.lineWidth = 1
      cy.edges(':visible').forEach((e) => {
        const a = e.source().position()
        const b = e.target().position()
        ctx.beginPath()
        ctx.moveTo(a.x * s + ox, a.y * s + oy)
        ctx.lineTo(b.x * s + ox, b.y * s + oy)
        ctx.stroke()
      })
      cy.nodes(':visible').forEach((n) => {
        const p = n.position()
        ctx.fillStyle = n.data('color')
        ctx.beginPath()
        ctx.arc(p.x * s + ox, p.y * s + oy, n.data('kind') === 'entity' ? 1.6 : 3, 0, Math.PI * 2)
        ctx.fill()
      })
      const ext = cy.extent()
      ctx.strokeStyle = C.cyan
      ctx.lineWidth = 1.2
      ctx.strokeRect(ext.x1 * s + ox, ext.y1 * s + oy, ext.w * s, ext.h * s)
      ctx.fillStyle = 'rgba(34,211,238,0.06)'
      ctx.fillRect(ext.x1 * s + ox, ext.y1 * s + oy, ext.w * s, ext.h * s)
      ;(c as HTMLCanvasElement & { _map?: { s: number; ox: number; oy: number } })._map = { s, ox, oy }
    }
    raf = requestAnimationFrame(draw)
    const c = minimapRef.current
    const click = (ev: MouseEvent) => {
      const cy = cyRef.current
      const m = (c as HTMLCanvasElement & { _map?: { s: number; ox: number; oy: number } })._map
      if (!cy || !m || !c) return
      const r = c.getBoundingClientRect()
      const mx = ((ev.clientX - r.left) * (c.width / r.width) - m.ox) / m.s
      const my = ((ev.clientY - r.top) * (c.height / r.height) - m.oy) / m.s
      cy.animate({ pan: { x: cy.width() / 2 - mx * cy.zoom(), y: cy.height() / 2 - my * cy.zoom() } }, { duration: 300 })
    }
    c?.addEventListener('click', click)
    return () => {
      cancelAnimationFrame(raf)
      c?.removeEventListener('click', click)
    }
  }, [minimapRef])

  return (
    <div className={cn('relative', className)}>
      <canvas ref={overlayRef} className="pointer-events-none absolute inset-0" aria-hidden />
      <div className="absolute inset-0">
        <div ref={containerRef} className="h-full w-full" aria-label="Cross-modal correlation graph" role="img" />
      </div>
    </div>
  )
}
