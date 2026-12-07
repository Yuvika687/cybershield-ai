import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ChevronLeft, ChevronRight, GitBranch, Waypoints, X } from 'lucide-react'
import { Badge, Button, IconButton, KeyValue } from '@/components/ui/primitives'
import { HashText, ModalityIcon, OriginBadge, ScoreBar } from '@/components/ui/data'
import { useApp } from '@/store/app'
import { entityTypeLabel } from '@/domain/graph'
import type { CorrelationEdge, GraphNode } from '@/domain/types'
import { C, ENTITY_COLOR, MOD_COLOR, MOD_LABEL, REPUTATION_COLOR } from '@/lib/theme'
import { formatDateTime, formatDuration, formatPct } from '@/lib/utils'

export function Section({ title, children, right }: { title: string; children: ReactNode; right?: ReactNode }) {
  return (
    <div className="border-b border-line px-3.5 py-3">
      <div className="mb-2 flex items-center justify-between">
        <span className="eyebrow text-[9.5px]">{title}</span>
        {right}
      </div>
      {children}
    </div>
  )
}


export function InspectorHead({ eyebrow, title, color, onClose, icon }: { eyebrow: string; title: string; color: string; onClose: () => void; icon?: ReactNode }) {
  return (
    <div className="flex items-start gap-3 border-b border-line px-4 py-3.5">
      <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg" style={{ background: `${color}18`, color, boxShadow: `inset 0 0 0 1px ${color}40` }}>
        {icon}
      </span>
      <div className="min-w-0 flex-1">
        <div className="eyebrow" style={{ color }}>
          {eyebrow}
        </div>
        <div className="mt-0.5 break-words text-[14px] font-semibold leading-snug">{title}</div>
      </div>
      <IconButton label="Close inspector" onClick={onClose}>
        <X size={14} />
      </IconButton>
    </div>
  )
}

export function NodeInspector({ n, cid, edges, nodes, onClose, onPick, entities }: { n: GraphNode; cid: string; edges: CorrelationEdge[]; nodes: GraphNode[]; onClose: () => void; onPick: (id: string) => void; entities: ReturnType<typeof useApp.getState>['world']['entities'] }) {
  const world = useApp((s) => s.world)
  const related = edges.filter((e) => e.source === n.id || e.target === n.id).map((e) => ({ e, other: nodes.find((x) => x.id === (e.source === n.id ? e.target : e.source))! })).filter((x) => x.other)
  if (n.kind === 'event') {
    const ev = world.events[n.id]
    const color = MOD_COLOR[n.modality!]
    const art = world.artifacts[ev.artifactId]
    return (
      <div>
        <InspectorHead eyebrow={`${MOD_LABEL[n.modality!]} evidence`} title={ev.title} color={color} onClose={onClose} icon={<ModalityIcon m={n.modality!} size={15} />} />
        <div className="grid grid-cols-2 gap-2 border-b border-line p-3.5">
          <div className="rounded-lg border border-line bg-bg-2/50 p-2.5">
            <div className="eyebrow text-[9px]">Detector score</div>
            <div className="num font-display text-[22px] font-semibold" style={{ color }}>
              {ev.detection.probability != null ? formatPct(ev.detection.probability) : '—'}
            </div>
            <div className="text-[10.5px] text-tx-3">{ev.detection.status === 'complete' ? 'Module output' : ev.detection.status}</div>
          </div>
          <div className="rounded-lg border border-line bg-bg-2/50 p-2.5">
            <div className="eyebrow text-[9px]">Model</div>
            <div className="mt-1 truncate font-mono text-[11px] text-tx-2">{ev.detection.modelId}</div>
            <div className="font-mono text-[10.5px] text-tx-3">{ev.detection.modelVersion}</div>
          </div>
        </div>
        <Section title="Context">
          <KeyValue k="Timestamp" v={formatDateTime(ev.timestamp)} />
          <KeyValue k="Channel" v={ev.channel} />
          <KeyValue k="Origin" v={<OriginBadge origin={ev.detection.origin} />} />
          {art && <KeyValue k="Artefact SHA-256" v={<HashText hash={art.sha256} />} />}
        </Section>
        <Section title="Indicators">
          <ul className="space-y-1.5">
            {ev.detection.indicators.map((i) => (
              <li key={i.label} className="flex items-start justify-between gap-3 text-[11.5px]">
                <span className="text-tx-3">{i.label}</span>
                <span className="text-right" style={{ color: i.severity === 'critical' ? C.critical : i.severity === 'high' ? C.high : i.severity === 'warn' ? C.warn : 'var(--tx-2)' }}>
                  {i.value}
                </span>
              </li>
            ))}
          </ul>
        </Section>
        {ev.detection.attributions.length > 0 && (
          <Section title="Feature attribution">
            <ul className="space-y-1.5">
              {ev.detection.attributions.map((a) => (
                <li key={a.feature} className="grid grid-cols-[1fr_90px_38px] items-center gap-2 text-[10.5px]">
                  <span className="truncate font-mono text-tx-3">{a.feature}</span>
                  <div className="relative h-1.5 rounded-full bg-surface-3">
                    <div className="absolute inset-y-0 left-1/2 w-px bg-line-strong" />
                    <div className="absolute inset-y-0 rounded-full" style={{ left: a.value >= 0 ? '50%' : `${50 + a.value * 200}%`, width: `${Math.abs(a.value) * 200}%`, background: a.value >= 0 ? C.critical : C.ok }} />
                  </div>
                  <span className="num text-right font-mono" style={{ color: a.value >= 0 ? C.critical : C.ok }}>
                    {a.value > 0 ? '+' : ''}
                    {a.value.toFixed(2)}
                  </span>
                </li>
              ))}
            </ul>
          </Section>
        )}
        <Section title={`Linked entities · ${related.filter((r) => r.other.kind === 'entity').length}`}>
          <div className="flex flex-wrap gap-1.5">
            {related
              .filter((r) => r.other.kind === 'entity')
              .map((r) => (
                <button key={r.other.id} onClick={() => onPick(r.other.id)} className="inline-flex h-6 items-center gap-1.5 rounded-md border border-line px-2 text-[11px] text-tx-2 hover:border-cyan/40">
                  <span className="size-1.5 rounded-full" style={{ background: ENTITY_COLOR[r.other.entityType!] }} />
                  {r.other.label}
                </button>
              ))}
          </div>
        </Section>
        <div className="p-3.5">
          <Link to={`/detect/${n.modality}`}>
            <Button size="sm" variant="secondary" className="w-full" iconRight={<ChevronRight size={13} />}>
              Open original analysis
            </Button>
          </Link>
        </div>
      </div>
    )
  }
  if (n.kind === 'campaign') {
    return (
      <div>
        <InspectorHead eyebrow="Unified campaign" title={`${n.label} · ${n.sublabel}`} color={C.xmodal} onClose={onClose} icon={<Waypoints size={15} />} />
        <Section title="Member events">
          <ul className="space-y-1">
            {related.map((r) => (
              <li key={r.other.id}>
                <button onClick={() => onPick(r.other.id)} className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[12px] hover:bg-surface-3">
                  {r.other.modality && <ModalityIcon m={r.other.modality} size={13} />}
                  <span className="flex-1 truncate text-tx-2">{r.other.sublabel}</span>
                  <span className="num font-mono text-[11px] text-tx-3">{r.other.score != null ? formatPct(r.other.score) : '—'}</span>
                </button>
              </li>
            ))}
          </ul>
        </Section>
        <Section title="Rule layer">
          <p className="text-[11.5px] leading-relaxed text-tx-3">Connected component matched: look-alike vendor email → executive-claim call within 72 h → document naming the same beneficiary account.</p>
        </Section>
        <div className="p-3.5">
          <Link to={`/evidence?c=${cid}`} className="text-[11.5px] text-cyan hover:underline">
            View campaign ledger →
          </Link>
        </div>
      </div>
    )
  }
  const ent = entities[n.id]
  return (
    <div>
      <InspectorHead eyebrow={entityTypeLabel(n.entityType!)} title={n.label} color={ent ? REPUTATION_COLOR[ent.reputation] : C.text2} onClose={onClose} icon={<span className="size-2.5 rounded-full" style={{ background: ENTITY_COLOR[n.entityType!] }} />} />
      {ent && (
        <Section title="Intelligence">
          <KeyValue k="Reputation" v={<Badge color={REPUTATION_COLOR[ent.reputation]} dot className="capitalize">{ent.reputation}</Badge>} />
          <KeyValue k="Blacklisted" v={ent.blacklisted ? <span className="text-critical">Yes · demo feed</span> : 'No'} />
          <KeyValue k="Role" v={ent.label ?? '—'} />
          <KeyValue k="Source" v={ent.source} />
          <KeyValue k="First seen" v={formatDateTime(ent.firstSeen)} />
          <KeyValue k="Last seen" v={formatDateTime(ent.lastSeen)} />
          {ent.resembles && <KeyValue k="Resembles" v={`${entities[ent.resembles.entityId]?.display} (s ${ent.resembles.similarity.toFixed(2)})`} />}
          {ent.notes && <p className="mt-2 text-[11.5px] leading-relaxed text-tx-3">{ent.notes}</p>}
        </Section>
      )}
      <Section title={`Appears in · ${related.filter((r) => r.other.kind === 'event').length} events`}>
        <ul className="space-y-1">
          {related.map((r) => (
            <li key={r.e.id}>
              <button onClick={() => onPick(r.other.id)} className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[12px] hover:bg-surface-3">
                {r.other.modality ? <ModalityIcon m={r.other.modality} size={13} /> : <ChevronLeft size={13} className="text-tx-3" />}
                <span className="flex-1 truncate text-tx-2">{r.other.sublabel ?? r.other.label}</span>
                <span className="text-[10.5px] text-tx-3">{r.e.kind}</span>
              </button>
            </li>
          ))}
        </ul>
      </Section>
      <div className="p-3.5">
        <Link to={`/investigations/${cid}?tab=intel&q=${encodeURIComponent(n.label)}`} className="text-[11.5px] text-cyan hover:underline">
          Threat intelligence →
        </Link>
      </div>
    </div>
  )
}

export function EdgeInspector({ e, nodes, tau, onClose }: { e: CorrelationEdge; nodes: GraphNode[]; tau: number; onClose: () => void }) {
  const a = nodes.find((n) => n.id === e.source)
  const b = nodes.find((n) => n.id === e.target)
  const decay = Math.exp(-Math.abs(e.dtHours) / tau)
  const KIND: Record<CorrelationEdge['kind'], string> = {
    identifier: 'Cross-modal identifier match',
    temporal: 'Same-channel temporal link',
    similarity: 'Look-alike similarity',
    extracted: 'Entity extracted from evidence',
    membership: 'Campaign membership (inferred)',
  }
  const weighted = e.kind === 'identifier' || e.kind === 'temporal'
  return (
    <div>
      <InspectorHead eyebrow={KIND[e.kind]} title={`${a?.label ?? e.source} ↔ ${b?.label ?? e.target}`} color={e.kind === 'similarity' ? C.high : C.xmodal} onClose={onClose} icon={<GitBranch size={15} />} />
      <div className="border-b border-line p-3.5">
        <div className="eyebrow text-[9px]">Relationship weight</div>
        <div className="num mt-1 font-display text-[30px] font-semibold text-xmodal">{e.weight.toFixed(3)}</div>
        <ScoreBar value={e.weight} color={C.xmodal} className="mt-1" />
        <div className="mt-1 text-[10.5px] text-tx-3">Basis: {e.basis}</div>
      </div>
      {weighted && (
        <Section title="Calculation">
          <div className="rounded-lg border border-line bg-bg-2/70 p-3 font-mono text-[11.5px] leading-[1.9] text-tx-2">
            <div className="text-tx-3">w = s × exp(−|Δt| / τ)</div>
            <div>
              s = <span className="text-tx">{e.similarity.toFixed(2)}</span> <span className="text-tx-3">identifier similarity</span>
            </div>
            <div>
              |Δt| = <span className="text-tx">{e.dtHours.toFixed(2)} h</span> <span className="text-tx-3">({formatDuration(e.dtHours)})</span>
            </div>
            <div>
              τ = <span className="text-tx">{tau} h</span> <span className="text-tx-3">campaign constant</span>
            </div>
            <div>
              decay = <span className="text-tx">{decay.toFixed(3)}</span>
            </div>
            <div className="mt-1 border-t border-line pt-1 text-xmodal">
              w = {e.similarity.toFixed(2)} × {decay.toFixed(3)} = {(e.similarity * decay).toFixed(3)}
            </div>
          </div>
        </Section>
      )}
      <Section title="Why these are linked">
        {e.matching && <div className="mb-2 text-[12px] text-tx-2">Shared: {e.matching}</div>}
        <ul className="space-y-1.5">
          {e.supporting.map((s) => (
            <li key={s} className="flex gap-2 text-[11.5px] text-tx-3">
              <span className="mt-1.5 size-1 shrink-0 rounded-full bg-xmodal" /> {s}
            </li>
          ))}
        </ul>
      </Section>
      {weighted && (
        <div className="px-4 py-3 text-[11px] leading-relaxed text-tx-3">
          Edge weight measures linkage strength between evidence — it feeds correlation confidence, <span className="text-tx-2">not</span> the fraud probability.
        </div>
      )}
    </div>
  )
}
