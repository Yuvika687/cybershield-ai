/* ------------------------------------------------------------------ */
/* Campaign constellation — the compact, presentation-grade view of a  */
/* unified campaign: detections and shared entities on one ring, the   */
/* campaign object at the centre. Deterministic ring layout, so nodes, */
/* labels and links never overlap. `stage` drives progressive          */
/* formation: 0 isolated alerts → 1 entities extracted → 2 shared      */
/* identifiers light up → 3 campaign formed → 4 risk quantified.       */
/* ------------------------------------------------------------------ */
import { useMemo, useState } from 'react'
import { motion } from 'motion/react'
import { AudioLines, Building2, Globe, Landmark, Mail, Phone, Server, ShieldAlert, Smartphone, User, FileText, AtSign, type LucideIcon } from 'lucide-react'
import type { CampaignGraph, EntityType, Modality } from '@/domain/types'
import { C, MOD_COLOR } from '@/lib/theme'
import { cn } from '@/lib/utils'
import { useApp } from '@/store/app'

export interface CNode {
  id: string
  kind: 'event' | 'entity'
  label: string
  sub?: string
  modality?: Modality
  entityType?: EntityType
  score?: number | null
  malicious?: boolean
  links: string[] // event ids this node connects to (entities) / [] for events
}

export interface ConstellationData {
  hub: { id: string; label: string; sub?: string }
  nodes: CNode[]
}

const MOD_ICON: Record<Modality, LucideIcon> = { email: Mail, voice: AudioLines, document: FileText }
const ENT_ICON: Record<EntityType, LucideIcon> = {
  person: User,
  organisation: Building2,
  domain: Globe,
  phone: Phone,
  account: Landmark,
  ip: Server,
  device: Smartphone,
  email_address: AtSign,
}
const ENT_COLOR: Record<EntityType, string> = {
  person: '#C4B5FD',
  organisation: '#93C5FD',
  domain: '#67E8F9',
  phone: '#FCD34D',
  account: '#FDA4AF',
  ip: '#A5B4FC',
  device: '#CBD5E1',
  email_address: '#7DD3FC',
}
const EVENT_ANGLE: Record<Modality, number> = { email: 180, voice: 0, document: 90 }

/** Build constellation data from a campaign graph, keeping the most informative entities. */
export function toConstellation(graph: CampaignGraph, maxEntities = 7): ConstellationData {
  const hub = graph.nodes.find((n) => n.kind === 'campaign')
  const events = graph.nodes.filter((n) => n.kind === 'event')
  const links = new Map<string, string[]>()
  for (const e of graph.edges) if (e.kind === 'extracted') (links.get(e.target) ?? links.set(e.target, []).get(e.target)!).push(e.source)
  const entities = graph.nodes
    .filter((n) => n.kind === 'entity' && links.has(n.id))
    .map((n) => ({ n, l: links.get(n.id)! }))
    .sort((a, b) => b.l.length - a.l.length || (b.n.reputation === 'malicious' ? 1 : 0) - (a.n.reputation === 'malicious' ? 1 : 0))
    .slice(0, maxEntities)
  return {
    hub: { id: hub?.id ?? 'campaign', label: hub?.label ?? 'Campaign', sub: hub?.sublabel },
    nodes: [
      ...events.map((e) => ({ id: e.id, kind: 'event' as const, label: e.label, sub: e.score != null ? `${Math.round(e.score * 100)}%` : 'unscored', modality: e.modality, score: e.score, links: [] })),
      ...entities.map(({ n, l }) => ({ id: n.id, kind: 'entity' as const, label: n.label.length > 22 ? n.label.slice(0, 21) + '…' : n.label, sub: n.sublabel, entityType: n.entityType, malicious: n.reputation === 'malicious', links: l })),
    ],
  }
}

interface Placed extends CNode {
  a: number
  x: number
  y: number
  r: number
}

function layout(data: ConstellationData, W: number, H: number) {
  const cx = W / 2
  const cy = H / 2
  const rx = W * 0.33
  const ry = H * 0.35
  const events = data.nodes.filter((n) => n.kind === 'event')
  const evAngle = new Map<string, number>()
  // events of the same modality fan around their anchor angle
  const byMod = new Map<Modality, CNode[]>()
  for (const e of events) (byMod.get(e.modality!) ?? byMod.set(e.modality!, []).get(e.modality!)!).push(e)
  for (const [m, list] of byMod) list.forEach((e, i) => evAngle.set(e.id, EVENT_ANGLE[m] + (i - (list.length - 1) / 2) * 24))
  const modOf = new Map(events.map((e) => [e.id, e.modality!]))
  // arcs between the three anchors: top (180→360), bottom-right (0→90), bottom-left (90→180)
  const arcs: Record<'top' | 'br' | 'bl', { from: number; to: number; items: CNode[] }> = {
    top: { from: 180, to: 360, items: [] },
    br: { from: 0, to: 90, items: [] },
    bl: { from: 90, to: 180, items: [] },
  }
  for (const n of data.nodes.filter((x) => x.kind === 'entity')) {
    const mods = new Set(n.links.map((l) => modOf.get(l)))
    const e = mods.has('email')
    const v = mods.has('voice')
    const d = mods.has('document')
    if (e && v) arcs.top.items.push(n)
    else if (v && d) arcs.br.items.push(n)
    else if (e && d) arcs.bl.items.push(n)
    else if (v) arcs.top.items.push(n)
    else if (d) arcs.br.items.push(n)
    else arcs.bl.items.push(n)
  }
  // rebalance: the top arc is twice as long, side arcs hold at most 2
  for (const k of ['br', 'bl'] as const) while (arcs[k].items.length > 2) arcs.top.items.push(arcs[k].items.pop()!)
  const placed: Placed[] = []
  for (const e of events) {
    const a = ((evAngle.get(e.id) ?? 0) * Math.PI) / 180
    placed.push({ ...e, a, x: cx + Math.cos(a) * rx, y: cy + Math.sin(a) * ry, r: 30 })
  }
  for (const arc of Object.values(arcs)) {
    const n = arc.items.length
    arc.items.forEach((it, i) => {
      const deg = arc.from + ((i + 1) / (n + 1)) * (arc.to - arc.from)
      const a = (deg * Math.PI) / 180
      placed.push({ ...it, a, x: cx + Math.cos(a) * rx, y: cy + Math.sin(a) * ry, r: 19 })
    })
  }
  return { cx, cy, placed }
}

function curve(ax: number, ay: number, bx: number, by: number, cx: number, cy: number, pull = 0.28) {
  const mx = (ax + bx) / 2
  const my = (ay + by) / 2
  const qx = mx + (cx - mx) * pull
  const qy = my + (cy - my) * pull
  return `M${ax},${ay} Q${qx},${qy} ${bx},${by}`
}

export function Constellation({
  data,
  stage = 4,
  pStar,
  riskLabel,
  className,
  width = 800,
  height = 600,
  interactive = true,
  onSelect,
  selected,
  signals = true,
}: {
  data: ConstellationData
  stage?: number
  pStar?: number | null
  riskLabel?: string
  className?: string
  width?: number
  height?: number
  interactive?: boolean
  onSelect?: (id: string) => void
  selected?: string | null
  signals?: boolean
}) {
  const [hover, setHover] = useState<string | null>(null)
  const reduce = useApp((s) => s.settings.reducedMotion)
  const { cx, cy, placed } = useMemo(() => layout(data, width, height), [data, width, height])
  const byId = useMemo(() => new Map(placed.map((p) => [p.id, p])), [placed])
  const focus = hover ?? selected ?? null
  const related = useMemo(() => {
    if (!focus) return null
    const s = new Set([focus])
    const n = byId.get(focus)
    if (n?.kind === 'entity') n.links.forEach((l) => s.add(l))
    if (n?.kind === 'event') placed.forEach((p) => p.links.includes(focus) && s.add(p.id))
    if (focus === data.hub.id) placed.forEach((p) => p.kind === 'event' && s.add(p.id))
    return s
  }, [focus, byId, placed, data.hub.id])

  const links = placed.flatMap((p) => {
    const ls = p.links.filter((l) => byId.has(l)).map((l) => byId.get(l)!)
    const near = ls.reduce<Placed | null>((b, e) => (!b || Math.hypot(e.x - p.x, e.y - p.y) < Math.hypot(b.x - p.x, b.y - p.y) ? e : b), null)
    return ls.map((e) => ({ id: `${p.id}>${e.id}`, from: p, to: e, shared: p.links.length > 1, primary: e === near }))
  })
  const events = placed.filter((p) => p.kind === 'event')
  const dim = (id: string) => (related ? (related.has(id) ? 1 : 0.18) : 1)
  const show = (min: number) => stage >= min
  const anim = !reduce
  const t = (d = 0) => (anim ? { duration: 0.7, delay: d, ease: [0.22, 1, 0.36, 1] as const } : { duration: 0 })

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className={cn('h-full w-full select-none overflow-visible', className)} role="img" aria-label="Unified campaign correlation">
      <defs>
        <radialGradient id="cst-hub" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#22D3EE" stopOpacity="0.35" />
          <stop offset="70%" stopColor="#3B82F6" stopOpacity="0.08" />
          <stop offset="100%" stopColor="#3B82F6" stopOpacity="0" />
        </radialGradient>
        <filter id="cst-glow" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="6" result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      {/* campaign boundary — forms once the events are linked */}
      <motion.ellipse
        cx={cx}
        cy={cy}
        rx={width * 0.33}
        ry={height * 0.35}
        fill="none"
        stroke="#22D3EE"
        strokeOpacity={0.22}
        strokeDasharray="3 7"
        initial={false}
        animate={{ opacity: show(3) ? 1 : 0 }}
        transition={t()}
        className={anim ? 'flow' : undefined}
      />
      <motion.ellipse cx={cx} cy={cy} rx={width * 0.2} ry={height * 0.21} fill="none" stroke="#8B5CF6" strokeOpacity={0.12} initial={false} animate={{ opacity: show(3) ? 1 : 0 }} transition={t(0.1)} />

      {/* event ↔ entity links */}
      {links.map((l, i) => {
        const d = curve(l.from.x, l.from.y, l.to.x, l.to.y, cx, cy, 0.42)
        const color = l.shared && show(2) ? C.cyan : MOD_COLOR[l.to.modality!]
        return (
          <g key={l.id} style={{ opacity: dim(l.from.id) === 1 && dim(l.to.id) === 1 ? 1 : 0.12, transition: 'opacity .25s' }}>
            <motion.path
              d={d}
              fill="none"
              stroke={color}
              strokeWidth={l.shared && show(2) ? 1.3 : 1}
              strokeOpacity={focus ? 0.75 : l.primary ? (l.shared && show(2) ? 0.5 : 0.36) : show(3) ? 0.1 : 0.2}
              initial={false}
              animate={{ pathLength: show(1) ? 1 : 0, opacity: show(1) ? 1 : 0 }}
              transition={t(show(1) && stage === 1 ? 0.25 + i * 0.04 : 0)}
            />
            {signals && anim && show(2) && l.shared && l.primary && (
              <circle r={2.2} fill={C.cyan} opacity={0.9}>
                <animateMotion dur={`${2.6 + (i % 5) * 0.45}s`} repeatCount="indefinite" path={d} keyPoints="1;0" keyTimes="0;1" calcMode="linear" />
              </circle>
            )}
          </g>
        )
      })}

      {/* spokes: events gather into the campaign object */}
      {events.map((e, i) => {
        const d = `M${e.x},${e.y} L${cx},${cy}`
        return (
          <g key={`spoke-${e.id}`} style={{ opacity: dim(e.id), transition: 'opacity .25s' }}>
            <motion.path d={d} stroke={MOD_COLOR[e.modality!]} strokeWidth={1.6} strokeOpacity={0.55} fill="none" initial={false} animate={{ pathLength: show(3) ? 1 : 0, opacity: show(3) ? 1 : 0 }} transition={t(show(3) && stage === 3 ? i * 0.12 : 0)} />
            {signals && anim && show(3) && (
              <circle r={3} fill={MOD_COLOR[e.modality!]} filter="url(#cst-glow)">
                <animateMotion dur={`${1.8 + i * 0.35}s`} repeatCount="indefinite" path={d} />
              </circle>
            )}
          </g>
        )
      })}

      {/* hub */}
      <motion.g initial={false} animate={{ opacity: show(3) ? 1 : 0, scale: show(3) ? 1 : 0.6 }} transition={t(0.15)} style={{ transformOrigin: `${cx}px ${cy}px` }}>
        <circle cx={cx} cy={cy} r={86} fill="url(#cst-hub)" />
        {anim && <circle cx={cx} cy={cy} r={50} fill="none" stroke="#22D3EE" strokeOpacity={0.5} className="ping-soft" />}
        <g
          onMouseEnter={() => interactive && setHover(data.hub.id)}
          onMouseLeave={() => interactive && setHover(null)}
          onClick={() => onSelect?.(data.hub.id)}
          style={{ cursor: interactive ? 'pointer' : undefined }}
        >
          <circle cx={cx} cy={cy} r={50} fill="var(--surface)" stroke="#22D3EE" strokeWidth={1.6} />
          <circle cx={cx} cy={cy} r={44} fill="none" stroke="#3B82F6" strokeOpacity={0.35} strokeDasharray="2 4" className={anim ? 'orbit' : undefined} />
          <ShieldAlert x={cx - 9} y={cy - 32} width={18} height={18} color="#22D3EE" strokeWidth={1.8} />
          <text x={cx} y={cy + 2} textAnchor="middle" className="fill-tx font-mono" fontSize={12.5} fontWeight={700}>
            {data.hub.label}
          </text>
          <motion.text x={cx} y={cy + 19} textAnchor="middle" fontSize={12} fontWeight={700} initial={false} animate={{ opacity: show(4) && pStar != null ? 1 : 0 }} transition={t(0.2)} fill={C.critical}>
            {pStar != null ? `${Math.round(pStar * 100)}% ${riskLabel ?? 'risk'}` : ''}
          </motion.text>
        </g>
      </motion.g>

      {/* nodes */}
      {placed.map((p, i) => {
        const isEvent = p.kind === 'event'
        const color = isEvent ? MOD_COLOR[p.modality!] : p.malicious ? C.critical : ENT_COLOR[p.entityType!]
        const Icon = isEvent ? MOD_ICON[p.modality!] : ENT_ICON[p.entityType!]
        const visible = isEvent || show(1)
        const shared = !isEvent && p.links.length > 1 && show(2)
        const cos = Math.cos(p.a)
        const sin = Math.sin(p.a)
        const anchor = cos > 0.35 ? 'start' : cos < -0.35 ? 'end' : 'middle'
        const lx = anchor === 'middle' ? p.x : p.x + Math.sign(cos) * (p.r + (isEvent ? 16 : 14))
        const ly = anchor === 'middle' ? p.y + (sin > 0 ? p.r + 18 : -p.r - 22) : p.y - 3
        const sel = selected === p.id
        return (
          <motion.g
            key={p.id}
            initial={false}
            animate={{ opacity: visible ? dim(p.id) : 0, scale: visible ? 1 : 0.4 }}
            transition={t(visible && !isEvent && stage === 1 ? 0.1 + i * 0.05 : 0)}
            style={{ transformOrigin: `${p.x}px ${p.y}px`, cursor: interactive ? 'pointer' : undefined }}
            onMouseEnter={() => interactive && setHover(p.id)}
            onMouseLeave={() => interactive && setHover(null)}
            onClick={() => onSelect?.(p.id)}
          >
            {(isEvent || shared) && <circle cx={p.x} cy={p.y} r={p.r + 10} fill={color} opacity={isEvent ? 0.1 : 0.08} />}
            {isEvent && anim && stage === 0 && <circle cx={p.x} cy={p.y} r={p.r} fill="none" stroke={color} strokeOpacity={0.6} className="ping-soft" />}
            <circle cx={p.x} cy={p.y} r={p.r} fill="var(--surface)" stroke={color} strokeWidth={sel ? 2.6 : isEvent ? 1.8 : 1.3} strokeOpacity={sel ? 1 : 0.9} />
            <circle cx={p.x} cy={p.y} r={p.r - 1} fill={color} opacity={isEvent ? 0.14 : 0.08} />
            <Icon x={p.x - (isEvent ? 11 : 8)} y={p.y - (isEvent ? 11 : 8)} width={isEvent ? 22 : 16} height={isEvent ? 22 : 16} color={color} strokeWidth={1.8} />
            <text x={lx} y={ly} textAnchor={anchor} fontSize={isEvent ? 13 : 11.5} fontWeight={isEvent ? 650 : 550} className="fill-tx">
              {p.label}
            </text>
            <text x={lx} y={ly + (isEvent ? 17 : 15)} textAnchor={anchor} fontSize={isEvent ? 13 : 10.5} fontWeight={isEvent ? 700 : 450} fill={isEvent ? color : undefined} className={isEvent ? 'font-mono' : 'fill-tx-3'}>
              {p.sub}
            </text>
          </motion.g>
        )
      })}
    </svg>
  )
}
