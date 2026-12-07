import type { Campaign, CampaignGraph, CorrelationEdge, DetectionEvent, Entity, GraphNode } from './types'
import { hoursBetween } from '@/lib/utils'

/** w(e_i, e_j) = s(e_i, e_j) × exp(−|t_i − t_j| / τ) */
export function edgeWeight(similarity: number, dtHours: number, tauHours: number) {
  return similarity * Math.exp(-Math.abs(dtHours) / tauHours)
}

const ENTITY_LABEL: Record<Entity['type'], string> = {
  person: 'Person',
  organisation: 'Organisation',
  domain: 'Domain',
  phone: 'Phone',
  account: 'Bank account',
  ip: 'IP address',
  device: 'Device',
  email_address: 'Email address',
}
export const entityTypeLabel = (t: Entity['type']) => ENTITY_LABEL[t]

interface Match {
  similarity: number
  matching: string[]
  supporting: string[]
}

/** Shared or resembling identifiers between two events. */
export function matchEvents(a: DetectionEvent, b: DetectionEvent, entities: Map<string, Entity>): Match {
  const matching: string[] = []
  const supporting: string[] = []
  let similarity = 0
  for (const id of a.entityIds) {
    if (b.entityIds.includes(id)) {
      const ent = entities.get(id)
      // generic organisation names are weak evidence on their own
      const s = ent?.type === 'organisation' ? 0.6 : 1
      similarity = Math.max(similarity, s)
      matching.push(id)
      supporting.push(`Exact match · ${ent ? `${ENTITY_LABEL[ent.type]} ${ent.display}` : id}`)
    }
  }
  for (const id of a.entityIds) {
    const ea = entities.get(id)
    for (const jd of b.entityIds) {
      const eb = entities.get(jd)
      if (!ea || !eb) continue
      const r = ea.resembles?.entityId === eb.id ? ea.resembles : eb.resembles?.entityId === ea.id ? eb.resembles : undefined
      if (r) {
        similarity = Math.max(similarity, r.similarity)
        matching.push(ea.id, eb.id)
        supporting.push(`${r.method} · ${ea.display} ≈ ${eb.display} (s=${r.similarity.toFixed(2)})`)
      }
    }
  }
  return { similarity, matching: [...new Set(matching)], supporting }
}

/**
 * Builds the heterogeneous correlation graph for a campaign. Visibility follows the
 * campaign's correlation progress so the graph tells the discovery story in order.
 */
export function buildCampaignGraph(campaign: Campaign, allEvents: DetectionEvent[], entityList: Entity[], tauHours: number): CampaignGraph {
  const entities = new Map(entityList.map((e) => [e.id, e]))
  const events = allEvents.filter((e) => e.campaignId === campaign.id)
  const nodes: GraphNode[] = []
  const edges: CorrelationEdge[] = []

  // how many events reference each entity
  const refCount = new Map<string, number>()
  for (const ev of events) for (const id of ev.entityIds) refCount.set(id, (refCount.get(id) ?? 0) + 1)

  const resemblesLinked = new Set<string>()
  for (const ev of events)
    for (const id of ev.entityIds) {
      const r = entities.get(id)?.resembles
      if (r) resemblesLinked.add(r.entityId)
    }

  for (const ev of events) {
    nodes.push({
      id: ev.id,
      kind: 'event',
      label: ev.modality === 'email' ? 'Email' : ev.modality === 'voice' ? 'Voice call' : 'ID document',
      sublabel: ev.title,
      modality: ev.modality,
      score: ev.detection.status === 'complete' ? ev.detection.probability : null,
      timestamp: ev.timestamp,
    })
  }

  const visibleEntities = new Set<string>()
  for (const ev of events) {
    for (const id of ev.entityIds) {
      const shared = (refCount.get(id) ?? 0) > 1
      if (shared && !campaign.progress.entitiesLinked) continue
      visibleEntities.add(id)
      edges.push({
        id: `x:${ev.id}:${id}`,
        source: ev.id,
        target: id,
        kind: 'extracted',
        basis: 'measured',
        similarity: 1,
        dtHours: 0,
        weight: shared ? 0.9 : 0.5,
        matching: id,
        supporting: [`Extracted from ${ev.modality} evidence`],
      })
    }
  }
  if (campaign.progress.entitiesLinked) {
    for (const id of resemblesLinked) visibleEntities.add(id)
    for (const id of [...visibleEntities]) {
      const ent = entities.get(id)
      if (ent?.resembles && visibleEntities.has(ent.resembles.entityId)) {
        edges.push({
          id: `s:${id}:${ent.resembles.entityId}`,
          source: id,
          target: ent.resembles.entityId,
          kind: 'similarity',
          basis: 'computed',
          similarity: ent.resembles.similarity,
          dtHours: 0,
          weight: ent.resembles.similarity,
          matching: ent.resembles.method,
          supporting: [`${ent.resembles.method}: ${ent.display} resembles ${entities.get(ent.resembles.entityId)?.display}`],
        })
      }
    }
  }
  for (const id of visibleEntities) {
    const ent = entities.get(id)
    if (!ent) continue
    nodes.push({ id, kind: 'entity', label: ent.display, sublabel: ENTITY_LABEL[ent.type], entityType: ent.type, reputation: ent.reputation })
  }

  if (campaign.progress.edgesFormed) {
    for (let i = 0; i < events.length; i++)
      for (let j = i + 1; j < events.length; j++) {
        const a = events[i]
        const b = events[j]
        const m = matchEvents(a, b, entities)
        if (m.similarity <= 0) continue
        const dt = hoursBetween(a.timestamp, b.timestamp)
        const w = edgeWeight(m.similarity, dt, tauHours)
        edges.push({
          id: `c:${a.id}:${b.id}`,
          source: a.id,
          target: b.id,
          kind: a.modality === b.modality ? 'temporal' : 'identifier',
          basis: 'computed',
          similarity: m.similarity,
          dtHours: dt,
          weight: w,
          matching: m.matching.map((id) => entities.get(id)?.display ?? id).join(', '),
          supporting: m.supporting,
        })
      }
  }

  if (campaign.progress.clusterFormed) {
    nodes.push({ id: campaign.id, kind: 'campaign', label: campaign.id, sublabel: campaign.attackType })
    for (const ev of events)
      edges.push({
        id: `m:${campaign.id}:${ev.id}`,
        source: campaign.id,
        target: ev.id,
        kind: 'membership',
        basis: 'inferred',
        similarity: 1,
        dtHours: 0,
        weight: 1,
        supporting: ['Connected component matched BEC rule-layer pattern'],
      })
  }
  return { nodes, edges }
}

/** Correlation confidence = 1 − Π(1 − w) across event–event links (0 when none). */
export function correlationConfidence(graph: CampaignGraph) {
  const ws = graph.edges.filter((e) => e.kind === 'identifier' || e.kind === 'temporal').map((e) => e.weight)
  if (!ws.length) return 0
  return 1 - ws.reduce((acc, w) => acc * (1 - w * 0.6), 1)
}

/**
 * Deterministic "campaign" layout: events on an inner ring by modality,
 * shared entities between their events, private entities outward.
 */
export function campaignLayout(graph: CampaignGraph, width = 1000, height = 640) {
  const cx = width / 2
  const cy = height / 2
  const pos: Record<string, { x: number; y: number }> = {}
  const angleFor = { email: -150, voice: -30, document: 90 } as const
  const events = graph.nodes.filter((n) => n.kind === 'event')
  const R = Math.min(width, height) * 0.3
  const byMod: Record<string, GraphNode[]> = {}
  for (const e of events) (byMod[e.modality!] ??= []).push(e)
  for (const [mod, list] of Object.entries(byMod)) {
    list.forEach((n, i) => {
      const a = ((angleFor[mod as keyof typeof angleFor] + (i - (list.length - 1) / 2) * 24) * Math.PI) / 180
      pos[n.id] = { x: cx + Math.cos(a) * R * 1.15, y: cy + Math.sin(a) * R }
    })
  }
  const camp = graph.nodes.find((n) => n.kind === 'campaign')
  if (camp) pos[camp.id] = { x: cx, y: cy }
  const neighbours = new Map<string, string[]>()
  for (const e of graph.edges) {
    if (e.kind !== 'extracted') continue
    ;(neighbours.get(e.target) ?? neighbours.set(e.target, []).get(e.target)!).push(e.source)
  }
  const entities = graph.nodes.filter((n) => n.kind === 'entity')
  const placedPrivate = new Map<string, number>()
  const sharedCount = new Map<string, number>()
  for (const n of entities) {
    const evs = neighbours.get(n.id) ?? []
    if (evs.length >= 2) {
      const key = [...evs].sort().join('|')
      const k = sharedCount.get(key) ?? 0
      sharedCount.set(key, k + 1)
      const mx = evs.reduce((s, id) => s + (pos[id]?.x ?? cx), 0) / evs.length
      const my = evs.reduce((s, id) => s + (pos[id]?.y ?? cy), 0) / evs.length
      const dx = mx - cx
      const dy = my - cy
      const len = Math.hypot(dx, dy) || 1
      const t = evs.length >= 3 ? 0 : 0.55
      const spread = (k - 0.5) * 70
      const ox = evs.length >= 3 ? Math.cos((k * 2 * Math.PI) / 5 + 0.6) * 95 : (-dy / len) * spread
      const oy = evs.length >= 3 ? Math.sin((k * 2 * Math.PI) / 5 + 0.6) * 80 : (dx / len) * spread
      pos[n.id] = { x: cx + dx * t + ox, y: cy + dy * t + oy }
    } else if (evs.length === 1) {
      const ev = evs[0]
      const p = pos[ev] ?? { x: cx, y: cy }
      const k = placedPrivate.get(ev) ?? 0
      placedPrivate.set(ev, k + 1)
      const base = Math.atan2(p.y - cy, p.x - cx)
      const a = base + (k - 1) * 0.55
      pos[n.id] = { x: p.x + Math.cos(a) * 120, y: p.y + Math.sin(a) * 105 }
    }
  }
  // resemblance targets (genuine domains) sit beside their look-alike
  for (const e of graph.edges) {
    if (e.kind === 'similarity' && !pos[e.target] && pos[e.source]) {
      const p = pos[e.source]
      const a = Math.atan2(p.y - cy, p.x - cx)
      pos[e.target] = { x: p.x + Math.cos(a) * 110, y: p.y + Math.sin(a) * 90 }
    }
  }
  for (const n of graph.nodes) if (!pos[n.id]) pos[n.id] = { x: cx + 300, y: cy }
  return pos
}
