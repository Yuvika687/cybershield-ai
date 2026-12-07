import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import { toast } from 'sonner'
import { ArrowLeft, ChevronDown, FolderSearch, Globe2, LayoutList, Loader2, Plus, Share2, Sparkles, Waypoints } from 'lucide-react'
import { ThreatIntelView } from '@/components/investigation/ThreatIntelView'
import { CampaignTimeline } from '@/components/viz/CampaignTimeline'
import { Constellation, toConstellation } from '@/components/viz/Constellation'
import { Dropzone } from '@/components/ui/Dropzone'
import { Badge, Button } from '@/components/ui/primitives'
import { CampaignStatusPill, ModalityIcon, OriginBadge, SeverityPill } from '@/components/ui/data'
import { useApp } from '@/store/app'
import { useCampaign, useCampaignEvents, useCampaignGraph, useRisk } from '@/store/selectors'
import { entityTypeLabel } from '@/domain/graph'
import { intakeUpload } from '@/domain/intake'
import { MODALITIES, type DetectionEvent, type Modality } from '@/domain/types'
import type { UploadedFile } from '@/lib/upload'
import { C, ENTITY_COLOR, MOD_COLOR, MOD_LABEL, REPUTATION_COLOR, SEVERITY_COLOR } from '@/lib/theme'
import { cn, formatDateTime, formatINR, formatPct } from '@/lib/utils'
import { PageHero } from '@/components/ui/PageTabs'

type Tab = 'overview' | 'timeline' | 'intel'

export default function InvestigationDetail() {
  const { id = '' } = useParams()
  const nav = useNavigate()
  const [search, setSearch] = useSearchParams()
  const campaign = useCampaign(id)
  const running = useApp((s) => s.running[id])
  const risk = useRisk(id)
  const tab = (['overview', 'timeline', 'intel'].includes(search.get('tab') ?? '') ? search.get('tab') : 'overview') as Tab

  if (!campaign) {
    return (
      <div className="grid min-h-[50vh] place-items-center text-center">
        {running ? (
          <div className="flex items-center gap-2 text-[13px] text-tx-2">
            <Loader2 size={16} className="animate-spin text-cyan" /> Re-correlating evidence…
          </div>
        ) : (
          <div>
            <div className="text-[14px] text-tx-2">Investigation {id} was not found</div>
            <Button className="mt-3" onClick={() => nav('/investigations')}>
              Back to investigations
            </Button>
          </div>
        )}
      </div>
    )
  }

  const setTab = (t: Tab) => setSearch(t === 'overview' ? {} : { tab: t }, { replace: true })

  return (
    <div className="space-y-5">
      <button onClick={() => nav('/investigations')} className="-mb-2 inline-flex items-center gap-1.5 text-[12.5px] text-tx-3 transition-colors hover:text-tx">
        <ArrowLeft size={14} /> All investigations
      </button>
      <PageHero
        icon={FolderSearch}
        accent={risk?.assessed ? SEVERITY_COLOR[risk.severity] : '#22d3ee'}
        eyebrow={`Investigation · ${campaign.id}`}
        title={campaign.name}
        sub={campaign.summary}
        meta={
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-[12.5px] text-cyan">{campaign.id}</span>
            <CampaignStatusPill s={campaign.status} />
            {risk?.assessed && <SeverityPill s={risk.severity} />}
            <OriginBadge origin={campaign.origin} />
            {running && (
              <span className="inline-flex items-center gap-1.5 text-[11.5px] text-cyan">
                <Loader2 size={12} className="animate-spin" /> correlating
              </span>
            )}
          </div>
        }
        right={
          <>
            <Link to={`/graph/${campaign.id}`}>
              <Button variant="primary" icon={<Share2 size={14} />}>
                Correlation graph
              </Button>
            </Link>
            <Link to="/response">
              <Button variant="secondary" icon={<Sparkles size={14} />}>
                AI response
              </Button>
            </Link>
          </>
        }
      />

      <div className="flex gap-1 border-b border-line">
        {(
          [
            ['overview', 'Overview', LayoutList],
            ['timeline', 'Timeline', Waypoints],
            ['intel', 'Threat intelligence', Globe2],
          ] as const
        ).map(([k, l, I]) => (
          <button key={k} onClick={() => setTab(k)} className={cn('relative -mb-px inline-flex h-10 items-center gap-2 px-3 text-[13px] font-medium', tab === k ? 'text-tx' : 'text-tx-3 hover:text-tx-2')}>
            <I size={15} className={tab === k ? 'text-cyan' : undefined} /> {l}
            {tab === k && <motion.span layoutId="inv-detail-tab" className="absolute inset-x-2 -bottom-px h-[2px] rounded-full bg-cyan" />}
          </button>
        ))}
      </div>

      {tab === 'overview' && <Overview cid={campaign.id} />}
      {tab === 'timeline' && (
        <div className="glass p-5">
          <CampaignTimeline items={campaign.timeline} />
          <ol className="mt-5 space-y-2">
            {[...campaign.timeline]
              .sort((a, b) => (a.at < b.at ? -1 : 1))
              .map((t) => (
                <li key={t.id} className="flex items-start gap-4 border-b border-line pb-2 text-[12.5px] last:border-0">
                  <span className="w-[120px] shrink-0 font-mono text-[11px] text-tx-3">{formatDateTime(t.at)}</span>
                  <span className="min-w-0 flex-1 text-tx">{t.label}</span>
                  {t.detail && <span className="hidden max-w-[40%] truncate text-tx-3 md:block">{t.detail}</span>}
                </li>
              ))}
          </ol>
        </div>
      )}
      {tab === 'intel' && <ThreatIntelView campaignId={campaign.id} />}
    </div>
  )
}

function Overview({ cid }: { cid: string }) {
  const campaign = useCampaign(cid)!
  const events = useCampaignEvents(cid)
  const risk = useRisk(cid)
  const g = useCampaignGraph(cid)
  const entities = useApp((s) => s.world.entities)
  const data = useMemo(() => (g && g.graph.nodes.some((n) => n.kind === 'event') ? toConstellation(g.graph, 7) : null), [g])
  const related = useMemo(() => {
    const count = new Map<string, number>()
    for (const e of events) for (const id of e.entityIds) count.set(id, (count.get(id) ?? 0) + 1)
    return [...count.entries()]
      .map(([id, n]) => ({ e: entities[id], n }))
      .filter((x) => x.e)
      .sort((a, b) => b.n - a.n || (a.e.reputation === 'malicious' ? -1 : 1))
  }, [events, entities])

  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
      <div className="space-y-5">
        <section>
          <div className="mb-2.5 flex items-center justify-between">
            <h2 className="text-[14px] font-semibold">Evidence</h2>
            <span className="text-[11.5px] text-tx-3">
              {events.length} artefact{events.length === 1 ? '' : 's'}
            </span>
          </div>
          <div className="space-y-2.5">
            {MODALITIES.map((m) => (
              <Lane key={m} cid={cid} m={m} events={events.filter((e) => e.modality === m)} />
            ))}
          </div>
        </section>

        <section>
          <div className="mb-2.5 flex items-center justify-between">
            <h2 className="text-[14px] font-semibold">Related entities</h2>
            <Link to={`/graph/${cid}`} className="text-[12px] text-cyan hover:underline">
              See connections →
            </Link>
          </div>
          <div className="glass divide-y divide-line overflow-hidden">
            {related.slice(0, 10).map(({ e, n }) => (
              <Link key={e.id} to={`/graph/${cid}?sel=${encodeURIComponent(e.id)}`} className="grid grid-cols-[14px_1fr_110px_80px_80px] items-center gap-3 px-4 py-2.5 text-[12.5px] hover:bg-surface-2">
                <span className="size-2 rounded-full" style={{ background: ENTITY_COLOR[e.type] }} />
                <span className="truncate font-mono text-tx">{e.display}</span>
                <span className="truncate text-tx-3">{entityTypeLabel(e.type)}</span>
                <span className="capitalize" style={{ color: REPUTATION_COLOR[e.reputation] }}>
                  {e.reputation}
                </span>
                <span className="text-right text-tx-3">{n > 1 ? <span className="text-xmodal">shared ×{n}</span> : 'single'}</span>
              </Link>
            ))}
            {!related.length && <div className="px-4 py-6 text-center text-[12.5px] text-tx-3">Entities appear here once evidence is added.</div>}
          </div>
        </section>
      </div>

      <aside className="space-y-4">
        <div className="glass p-5">
          <div className="flex items-center justify-between">
            <span className="text-[13px] font-semibold">Financial risk</span>
            <Link to="/risk/assessment" className="text-[11.5px] text-cyan hover:underline">
              Details →
            </Link>
          </div>
          {risk?.assessed ? (
            <>
              <div className="mt-3 flex items-end justify-between">
                <div>
                  <div className="text-[11px] text-tx-3">Fraud probability</div>
                  <div className="num font-display text-[30px] font-bold leading-none" style={{ color: SEVERITY_COLOR[risk.severity] }}>
                    {formatPct(risk.pReported)}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-[11px] text-tx-3">Expected loss</div>
                  <div className="num font-display text-[20px] font-bold">{formatINR(risk.expectedLoss)}</div>
                </div>
              </div>
              <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-surface-3">
                <motion.div className="h-full rounded-full" style={{ background: SEVERITY_COLOR[risk.severity] }} initial={{ width: 0 }} animate={{ width: `${risk.pReported * 100}%` }} transition={{ duration: 0.8 }} />
              </div>
              <div className="mt-3 flex items-center justify-between text-[12px]">
                <span className="text-tx-3">Exposure {formatINR(campaign.transaction.assetValue)}</span>
                {risk.decision && <Badge color={C.high}>{risk.decision.action}</Badge>}
              </div>
            </>
          ) : (
            <p className="mt-2 text-[12.5px] text-tx-3">{risk?.reason ?? 'Not assessed yet — needs at least one scored artefact.'}</p>
          )}
        </div>

        <Link to={`/graph/${cid}`} className="glass group block overflow-hidden">
          <div className="flex items-center justify-between px-5 pt-4">
            <span className="text-[13px] font-semibold">Correlation</span>
            <span className="text-[11.5px] text-tx-3 group-hover:text-cyan">{campaign.eventIds.length > 1 ? `confidence ${formatPct(g?.confidence ?? 0)}` : 'needs 2+ artefacts'} →</span>
          </div>
          <div className="aspect-[4/3] px-2">{data ? <Constellation data={data} stage={risk?.assessed ? 4 : 3} pStar={risk?.assessed ? risk.pReported : undefined} riskLabel="fraud" interactive={false} /> : <div className="grid h-full place-items-center text-[12px] text-tx-3">No evidence yet</div>}</div>
        </Link>

        <div className="glass p-5 text-[12.5px]">
          <div className="mb-2 text-[13px] font-semibold">Transaction</div>
          {[
            ['Reference', campaign.transaction.reference],
            ['Vendor', campaign.vendor],
            ['Beneficiary', campaign.transaction.beneficiaryNovel ? 'New / recently changed' : 'Known'],
            ['Control effectiveness', formatPct(campaign.transaction.controlEffectiveness)],
          ].map(([k, v]) => (
            <div key={k} className="flex justify-between gap-3 py-1">
              <span className="text-tx-3">{k}</span>
              <span className="truncate text-right text-tx-2">{v}</span>
            </div>
          ))}
        </div>
      </aside>
    </div>
  )
}

function Lane({ cid, m, events }: { cid: string; m: Modality; events: DetectionEvent[] }) {
  const [adding, setAdding] = useState(false)
  const [busy, setBusy] = useState(false)
  const addEvidence = useApp((s) => s.addEvidence)
  const add = async (u: UploadedFile | null) => {
    if (!u) return
    setBusy(true)
    const { event, entities } = await intakeUpload(cid, m, u, { suffix: `${events.length + 1}-${Date.now().toString(36).slice(-4)}` })
    addEvidence(cid, event, entities)
    setBusy(false)
    setAdding(false)
    toast.success(`${MOD_LABEL[m]} evidence added — correlation re-running`)
  }
  return (
    <div className="glass overflow-hidden">
      <div className="flex items-center gap-3 px-4 py-3">
        <ModalityIcon m={m} boxed size={14} />
        <span className="text-[13px] font-semibold">{MOD_LABEL[m]}</span>
        {!events.length && <span className="text-[12px] text-tx-3">No {MOD_LABEL[m].toLowerCase()} evidence</span>}
        <button onClick={() => setAdding(!adding)} className="ml-auto inline-flex h-7 items-center gap-1 rounded-lg border border-line px-2.5 text-[11.5px] text-tx-2 hover:border-line-strong hover:text-tx">
          {busy ? <Loader2 size={12} className="animate-spin" /> : <Plus size={12} />} Add
        </button>
      </div>
      <AnimatePresence initial={false}>
        {adding && (
          <motion.div initial={{ height: 0 }} animate={{ height: 'auto' }} exit={{ height: 0 }} className="overflow-hidden border-t border-line">
            <div className="p-3">
              <Dropzone m={m} value={null} onChange={add} hint="Hashed in your browser. Scored only if the model backend is connected." />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      {events.map((e) => (
        <EventRow key={e.id} e={e} cid={cid} />
      ))}
    </div>
  )
}

function EventRow({ e, cid }: { e: DetectionEvent; cid: string }) {
  const [open, setOpen] = useState(false)
  const p = e.detection.probability
  const color = MOD_COLOR[e.modality]
  return (
    <div className="border-t border-line">
      <button onClick={() => setOpen(!open)} className="grid w-full grid-cols-[1fr_auto_auto] items-center gap-4 px-4 py-3 text-left hover:bg-surface-2/60">
        <span className="min-w-0">
          <span className="block truncate text-[13px] text-tx">{e.title}</span>
          <span className="font-mono text-[10.5px] text-tx-3">
            {formatDateTime(e.timestamp)} · {e.channel}
          </span>
        </span>
        <span className="flex w-[150px] items-center gap-2">
          <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-3">
            <span className="block h-full rounded-full" style={{ width: `${(p ?? 0) * 100}%`, background: color }} />
          </span>
          <span className="num w-10 text-right font-mono text-[12.5px] font-semibold" style={{ color: p != null ? color : C.text3 }}>
            {p != null ? `${Math.round(p * 100)}%` : '—'}
          </span>
        </span>
        <ChevronDown size={14} className={cn('text-tx-3 transition-transform', open && 'rotate-180')} />
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
            <div className="grid gap-3 px-4 pb-4 md:grid-cols-[1fr_auto]">
              <ul className="space-y-1">
                {e.detection.indicators.slice(0, 5).map((i) => (
                  <li key={i.label} className="flex justify-between gap-4 text-[12px]">
                    <span className="text-tx-3">{i.label}</span>
                    <span className="truncate text-right" style={{ color: i.severity === 'critical' ? C.critical : i.severity === 'high' ? C.high : 'var(--tx-2)' }}>
                      {i.value}
                    </span>
                  </li>
                ))}
                {p == null && <li className="text-[12px] text-tx-3">Unscored: {e.detection.status === 'failed' ? 'the model backend returned an error' : 'no model backend connected'}.</li>}
              </ul>
              <div className="flex flex-col items-start gap-1.5 text-[12px] md:items-end">
                <OriginBadge origin={e.detection.origin} />
                <Link to={`/graph/${cid}?sel=${encodeURIComponent(e.id)}`} className="text-cyan hover:underline">
                  Show in graph
                </Link>
                <Link to={`/evidence?c=${cid}`} className="text-cyan hover:underline">
                  Open in vault
                </Link>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
