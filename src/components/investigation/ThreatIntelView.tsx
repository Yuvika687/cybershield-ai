import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { motion } from 'motion/react'
import { Ban, Search, ShieldAlert } from 'lucide-react'
import { Badge, EmptyState, KeyValue, Panel, PanelHeader, Segmented } from '@/components/ui/primitives'
import { ModalityIcon } from '@/components/ui/data'
import { useApp } from '@/store/app'
import { entityTypeLabel } from '@/domain/graph'
import type { Entity, Reputation } from '@/domain/types'
import { C, ENTITY_COLOR, REPUTATION_COLOR } from '@/lib/theme'
import { cn, formatDateTime } from '@/lib/utils'

export function ThreatIntelView({ campaignId }: { campaignId?: string }) {
  const [params, setParams] = useSearchParams()
  const world = useApp((s) => s.world)
  const [rep, setRep] = useState<Reputation | 'all'>('all')
  const q = params.get('q') ?? ''
  const setQ = (v: string) => {
    const next = new URLSearchParams(params)
    if (v) next.set('q', v)
    else next.delete('q')
    setParams(next, { replace: true })
  }
  const scope = campaignId ? new Set(world.campaigns[campaignId]?.eventIds.flatMap((id) => world.events[id]?.entityIds ?? [])) : null

  const index = useMemo(() => {
    const evByEnt = new Map<string, string[]>()
    for (const e of Object.values(world.events)) for (const id of e.entityIds) evByEnt.set(id, [...(evByEnt.get(id) ?? []), e.id])
    return evByEnt
  }, [world.events])

  const list = useMemo(
    () =>
      Object.values(world.entities)
        .filter((e) => (!scope || scope.has(e.id)) && (rep === 'all' || e.reputation === rep) && `${e.display} ${e.value} ${e.label ?? ''} ${e.type}`.toLowerCase().includes(q.toLowerCase()))
        .sort((a, b) => (index.get(b.id)?.length ?? 0) - (index.get(a.id)?.length ?? 0)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [world.entities, rep, q, index, campaignId],
  )
  const [selId, setSelId] = useState<string | null>(null)
  const sel = (selId && world.entities[selId]) || list[0]

  return (
    <div className="space-y-4">
      <div className="glass flex flex-wrap items-center gap-3 p-3">
        <div className="flex h-8 min-w-[260px] flex-1 items-center gap-2 rounded-lg border border-line bg-bg-2 px-2.5">
          <Search size={14} className="text-tx-3" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Domain, phone, IP, account, person…" className="h-full flex-1 bg-transparent text-[12.5px] outline-none placeholder:text-tx-3" aria-label="Search entities" />
        </div>
        <Segmented size="xs" value={rep} onChange={setRep} options={[{ value: 'all', label: 'All' }, { value: 'malicious', label: 'Malicious' }, { value: 'suspicious', label: 'Suspicious' }, { value: 'unknown', label: 'Unknown' }, { value: 'trusted', label: 'Trusted' }]} />
      </div>

      <div className="grid gap-4 xl:grid-cols-12">
        <Panel className="xl:col-span-4">
          <PanelHeader eyebrow="Results" title={`${list.length} entities`} />
          <ul className="max-h-[640px] divide-y divide-line overflow-y-auto">
            {list.map((e) => (
              <li key={e.id}>
                <button onClick={() => setSelId(e.id)} className={cn('flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-surface-2', sel?.id === e.id && 'bg-surface-2')}>
                  <span className="size-2 shrink-0 rounded-full" style={{ background: ENTITY_COLOR[e.type] }} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-mono text-[12px] text-tx">{e.display}</span>
                    <span className="block text-[10.5px] text-tx-3">
                      {entityTypeLabel(e.type)} · {index.get(e.id)?.length ?? 0} events
                    </span>
                  </span>
                  <Badge color={REPUTATION_COLOR[e.reputation]} className="capitalize">
                    {e.reputation}
                  </Badge>
                </button>
              </li>
            ))}
            {!list.length && (
              <li>
                <EmptyState icon={<Search size={18} />} title="No entities match" />
              </li>
            )}
          </ul>
        </Panel>
        <div className="space-y-4 xl:col-span-8">{sel ? <Detail e={sel} eventIds={index.get(sel.id) ?? []} onPick={setSelId} /> : null}</div>
      </div>
      <p className="text-[11.5px] text-tx-3">Reputation and blacklist values come from the sample threat feed. Connect a threat-intelligence provider in Settings → Integrations for live enrichment.</p>
    </div>
  )
}

function Detail({ e, eventIds, onPick }: { e: Entity; eventIds: string[]; onPick: (id: string) => void }) {
  const world = useApp((s) => s.world)
  const events = eventIds.map((id) => world.events[id]).filter(Boolean)
  const campaigns = [...new Set(events.map((x) => x.campaignId).filter(Boolean))] as string[]
  const related = useMemo(() => {
    const m = new Map<string, number>()
    for (const ev of events) for (const id of ev.entityIds) if (id !== e.id) m.set(id, (m.get(id) ?? 0) + 1)
    return [...m.entries()].map(([id, n]) => ({ ent: world.entities[id], n })).filter((x) => x.ent).sort((a, b) => b.n - a.n).slice(0, 12)
  }, [events, e.id, world.entities])
  const resembles = e.resembles ? world.entities[e.resembles.entityId] : undefined
  const color = REPUTATION_COLOR[e.reputation]

  // radial relationship map
  const W = 520, H = 300, cx = W / 2, cy = H / 2
  const nodes = related.map((r, i) => {
    const a = (i / Math.max(1, related.length)) * Math.PI * 2 - Math.PI / 2
    const rr = 115 - Math.min(r.n, 3) * 12
    return { ...r, x: cx + Math.cos(a) * rr * 1.7, y: cy + Math.sin(a) * rr }
  })

  return (
    <>
      <Panel glow={color}>
        <PanelHeader eyebrow={entityTypeLabel(e.type)} title={<span className="font-mono">{e.display}</span>} actions={<>{e.blacklisted && <Badge color={C.critical}><Ban size={10} /> Blacklisted</Badge>}<Badge color={color} dot className="capitalize">{e.reputation}</Badge></>} />
        <div className="grid gap-4 p-4 md:grid-cols-2">
          <div>
            {e.label && <KeyValue k="Role" v={e.label} />}
            <KeyValue k="Source" v={e.source} />
            <KeyValue k="First seen" v={formatDateTime(e.firstSeen)} />
            <KeyValue k="Last seen" v={formatDateTime(e.lastSeen)} />
            <KeyValue k="Campaigns" v={campaigns.length ? campaigns.join(', ') : '—'} mono />
          </div>
          <div>
            {resembles && (
              <div className="rounded-xl border border-high/40 bg-high/[.05] p-3">
                <div className="flex items-center gap-1.5 text-[12px] font-semibold text-high">
                  <ShieldAlert size={13} /> Look-alike of a trusted entity
                </div>
                <div className="mt-1.5 font-mono text-[12.5px]">
                  <span className="text-critical">{e.display}</span> ≈ <span className="text-ok">{resembles.display}</span>
                </div>
                <div className="mt-1 text-[11px] text-tx-3">
                  similarity {e.resembles!.similarity.toFixed(2)} · {e.resembles!.method}
                </div>
              </div>
            )}
            {e.notes && <p className="mt-2 text-[12px] leading-relaxed text-tx-2">{e.notes}</p>}
          </div>
        </div>
      </Panel>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel>
          <PanelHeader eyebrow="Relationships" title={`Co-occurs with ${related.length} entities`} />
          {related.length ? (
            <svg viewBox={`0 0 ${W} ${H}`} className="w-full">
              {nodes.map((n, i) => (
                <motion.line key={n.ent.id} x1={cx} y1={cy} x2={n.x} y2={n.y} stroke={C.xmodal} strokeOpacity={0.25 + Math.min(n.n, 3) * 0.2} strokeWidth={n.n} initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ delay: i * 0.04 }} />
              ))}
              {nodes.map((n, i) => (
                <motion.g key={n.ent.id + 'n'} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.2 + i * 0.04 }} className="cursor-pointer" onClick={() => onPick(n.ent.id)}>
                  <circle cx={n.x} cy={n.y} r={7} fill={ENTITY_COLOR[n.ent.type]} stroke={n.ent.reputation === 'malicious' ? C.critical : 'transparent'} strokeWidth={2} />
                  <text x={n.x} y={n.y + 19} textAnchor="middle" fontSize={10} fill="var(--tx-2)" fontFamily="JetBrains Mono Variable, monospace">
                    {n.ent.display.length > 18 ? n.ent.display.slice(0, 17) + '…' : n.ent.display}
                  </text>
                </motion.g>
              ))}
              <circle cx={cx} cy={cy} r={13} fill={ENTITY_COLOR[e.type]} stroke={color} strokeWidth={3} />
            </svg>
          ) : (
            <div className="p-6 text-[12px] text-tx-3">No co-occurring entities.</div>
          )}
        </Panel>
        <Panel>
          <PanelHeader eyebrow="Sightings" title={`${events.length} evidence events`} />
          <ul className="divide-y divide-line">
            {events.map((ev) => (
              <li key={ev.id}>
                <Link to={`/detect/${ev.modality}?event=${encodeURIComponent(ev.id)}`} className="flex items-center gap-3 px-4 py-2.5 hover:bg-surface-2">
                  <ModalityIcon m={ev.modality} size={13} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[12px] text-tx">{ev.title}</span>
                    <span className="block font-mono text-[10.5px] text-tx-3">
                      {ev.campaignId} · {formatDateTime(ev.timestamp)}
                    </span>
                  </span>
                  <span className="num font-mono text-[11px] text-tx-3">{ev.detection.probability != null ? ev.detection.probability.toFixed(2) : '—'}</span>
                </Link>
              </li>
            ))}
          </ul>
          {campaigns[0] && (
            <div className="border-t border-line px-4 py-2.5">
              <Link to={`/graph/${campaigns[0]}?sel=${encodeURIComponent(e.id)}`} className="text-[11.5px] text-cyan hover:underline">
                Show in correlation graph →
              </Link>
            </div>
          )}
        </Panel>
      </div>
    </>
  )
}
