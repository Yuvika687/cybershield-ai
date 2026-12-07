import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import { toast } from 'sonner'
import { ArrowUpRight, ChevronDown, FlaskConical, Globe2, Loader2, Network, Plus, Search, Share2 } from 'lucide-react'
import { ThreatIntelView } from '@/components/investigation/ThreatIntelView'
import { CampaignStatusPill, ModalityDots } from '@/components/ui/data'
import { Button } from '@/components/ui/primitives'
import { useAllRisk, useCampaigns } from '@/store/selectors'
import { useApp } from '@/store/app'
import { buildCampaignGraph, correlationConfidence } from '@/domain/graph'
import { SPEC_REGISTRY } from '@/domain/world'
import type { CampaignStatus, Modality } from '@/domain/types'
import { C, SEVERITY_COLOR } from '@/lib/theme'
import { cn, formatDateTime, formatINR } from '@/lib/utils'
import { PageHero } from '@/components/ui/PageTabs'

type Sort = 'loss' | 'prob' | 'recent'
const STATUS: (CampaignStatus | 'all')[] = ['all', 'awaiting-approval', 'investigating', 'monitoring', 'contained', 'closed']
const STATUS_LABEL: Record<string, string> = { all: 'All', 'awaiting-approval': 'Awaiting approval', investigating: 'Investigating', monitoring: 'Monitoring', contained: 'Contained', closed: 'Closed', new: 'New' }

const SAMPLES: { id: string; label: string; sub: string; mods: Modality[] }[] = [
  { id: 'CAM-024', label: 'Coordinated vendor BEC', sub: 'Email + cloned voice + forged ID', mods: ['email', 'voice', 'document'] },
  { id: 'CAM-022', label: 'Executive voice clone', sub: 'Voice only, high exposure', mods: ['voice'] },
  { id: 'CAM-021', label: 'Credential phishing', sub: 'Single email lure', mods: ['email'] },
  { id: 'CAM-019', label: 'Synthetic identity', sub: 'Forged document with generated face', mods: ['document'] },
  { id: 'CAM-023', label: 'Payroll diversion', sub: 'Partial evidence, one modality unscored', mods: ['email', 'voice', 'document'] },
  { id: 'CAM-017', label: 'Legitimate vendor change', sub: 'Correlated but low risk', mods: ['email', 'document'] },
]

function SampleMenu() {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const loadSample = useApp((s) => s.loadSample)
  const existing = useApp((s) => s.world.campaigns)
  const nav = useNavigate()
  useEffect(() => {
    if (!open) return
    const h = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false)
    document.addEventListener('mousedown', h)
    return () => document.removeEventListener('mousedown', h)
  }, [open])
  return (
    <div className="relative" ref={ref}>
      <Button variant="secondary" icon={<FlaskConical size={14} />} iconRight={<ChevronDown size={13} />} onClick={() => setOpen(!open)}>
        Try sample
      </Button>
      <AnimatePresence>
        {open && (
          <motion.ul initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} className="absolute right-0 top-11 z-30 w-[320px] rounded-2xl border border-line-strong bg-surface p-1.5 shadow-2xl">
            <li className="px-2.5 pb-1.5 pt-1 text-[11px] text-tx-3">Samples use synthetic, clearly labelled data.</li>
            {SAMPLES.filter((s) => SPEC_REGISTRY[s.id]).map((s) => (
              <li key={s.id}>
                <button
                  onClick={() => {
                    setOpen(false)
                    loadSample(s.id)
                    toast.success(`${s.id} loaded — evidence is being correlated`)
                    nav(`/graph/${s.id}`)
                  }}
                  className="flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left hover:bg-surface-3"
                >
                  <ModalityDots present={s.mods} />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[12.5px] text-tx">{s.label}</span>
                    <span className="block text-[11px] text-tx-3">{s.sub}</span>
                  </span>
                  {existing[s.id] && <span className="text-[10.5px] text-tx-3">reload</span>}
                </button>
              </li>
            ))}
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  )
}

export default function Investigations() {
  const [params, setParams] = useSearchParams()
  const view = params.get('view') === 'intel' ? 'intel' : 'list'
  const nav = useNavigate()
  const campaigns = useCampaigns()
  const risk = useAllRisk()
  const world = useApp((s) => s.world)
  const running = useApp((s) => s.running)
  const tau = useApp((s) => s.settings.tauHours)
  const [q, setQ] = useState('')
  const [status, setStatus] = useState<CampaignStatus | 'all'>('all')
  const [sort, setSort] = useState<Sort>('recent')

  const conf = useMemo(() => {
    const evs = Object.values(world.events)
    const ents = Object.values(world.entities)
    return Object.fromEntries(campaigns.map((c) => [c.id, correlationConfidence(buildCampaignGraph(c, evs, ents, tau))]))
  }, [campaigns, world.events, world.entities, tau])

  const rows = campaigns
    .filter((c) => status === 'all' || c.status === status)
    .filter((c) => {
      if (!q) return true
      const hay = [c.id, c.name, c.attackType, c.vendor, ...c.eventIds.flatMap((id) => world.events[id]?.entityIds.map((e) => world.entities[e]?.display ?? '') ?? [])].join(' ').toLowerCase()
      return hay.includes(q.toLowerCase())
    })
    .sort((a, b) => (sort === 'loss' ? (risk[b.id]?.expectedLoss ?? 0) - (risk[a.id]?.expectedLoss ?? 0) : sort === 'prob' ? (risk[b.id]?.pStar ?? 0) - (risk[a.id]?.pStar ?? 0) : a.lastActivity < b.lastActivity ? 1 : -1))

  return (
    <div className="space-y-5">
      <PageHero
        icon={Network}
        accent="#7aa2ff"
        eyebrow="Unified Campaign Objects"
        title="Investigations"
        sub="Each investigation groups related voice, email and document evidence into one case, with its risk and response."
        meta={<span className="inline-flex items-center gap-2 rounded-full border border-line bg-white/[.03] px-2.5 py-0.5 font-mono text-[11.5px] text-tx-2">{campaigns.length} case{campaigns.length === 1 ? '' : 's'} in workspace</span>}
        right={
          <>
            <SampleMenu />
            <Button variant="primary" icon={<Plus size={14} />} onClick={() => nav('/investigations/new')}>
              Create investigation
            </Button>
          </>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <div className="mr-2 flex rounded-xl border border-line bg-surface/50 p-0.5">
          {(
            [
              ['list', 'Cases', Network],
              ['intel', 'Threat intelligence', Globe2],
            ] as const
          ).map(([k, l, I]) => (
            <button key={k} onClick={() => setParams(k === 'intel' ? { view: 'intel' } : {}, { replace: true })} className={cn('relative inline-flex h-8 items-center gap-1.5 rounded-[10px] px-3 text-[12.5px]', view === k ? 'text-tx' : 'text-tx-3 hover:text-tx-2')}>
              {view === k && <motion.span layoutId="inv-view" className="absolute inset-0 rounded-[10px] bg-surface-3" />}
              <I size={14} className="relative" />
              <span className="relative">{l}</span>
            </button>
          ))}
        </div>
        {view === 'list' && (
          <>
            <div className="flex h-9 min-w-[240px] flex-1 items-center gap-2 rounded-xl border border-line bg-surface/50 px-3">
              <Search size={14} className="text-tx-3" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by case, vendor, phone, account, domain…" className="h-full flex-1 bg-transparent text-[13px] text-tx outline-none placeholder:text-tx-3" aria-label="Search investigations" />
            </div>
            <select value={status} onChange={(e) => setStatus(e.target.value as CampaignStatus | 'all')} className="h-9 rounded-xl border border-line bg-surface px-2.5 text-[12.5px] text-tx-2" aria-label="Status filter">
              {STATUS.map((s) => (
                <option key={s} value={s}>
                  {s === 'all' ? 'All statuses' : STATUS_LABEL[s]}
                </option>
              ))}
            </select>
            <select value={sort} onChange={(e) => setSort(e.target.value as Sort)} className="h-9 rounded-xl border border-line bg-surface px-2.5 text-[12.5px] text-tx-2" aria-label="Sort">
              <option value="recent">Recent activity</option>
              <option value="loss">Expected loss</option>
              <option value="prob">Fraud probability</option>
            </select>
          </>
        )}
      </div>

      {view === 'intel' ? (
        <ThreatIntelView />
      ) : (
        <div className="glass overflow-x-auto">
          <table className="w-full min-w-[880px] text-[13px]">
            <thead>
              <tr className="border-b border-line text-left text-[11px] text-tx-3">
                <th className="py-3 pl-5 pr-3 font-medium">Investigation</th>
                <th className="px-3 font-medium">Evidence</th>
                <th className="px-3 font-medium">Status</th>
                <th className="px-3 font-medium">Correlation</th>
                <th className="px-3 font-medium">Fraud prob.</th>
                <th className="px-3 text-right font-medium">Expected loss</th>
                <th className="px-3 font-medium">Last activity</th>
                <th className="w-[90px] pr-5" />
              </tr>
            </thead>
            <tbody>
              {rows.map((c, i) => {
                const r = risk[c.id]
                const mods = [...new Set(c.eventIds.map((id) => world.events[id]?.modality).filter(Boolean))] as Modality[]
                const sev = r?.severity ?? 'unassessed'
                return (
                  <motion.tr key={c.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: i * 0.03 }} onClick={() => nav(`/investigations/${c.id}`)} className="group cursor-pointer border-b border-line last:border-0 hover:bg-surface-2/60">
                    <td className="py-3.5 pl-5 pr-3">
                      <div className="flex items-center gap-3">
                        <span className="h-8 w-[3px] shrink-0 rounded-full" style={{ background: SEVERITY_COLOR[sev] }} />
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-[11.5px] text-cyan">{c.id}</span>
                            {c.origin === 'synthetic-demo' && <span className="rounded bg-violet/15 px-1.5 text-[10px] text-violet">Sample</span>}
                            {running[c.id] && <Loader2 size={12} className="animate-spin text-cyan" />}
                          </div>
                          <div className="max-w-[300px] truncate font-medium text-tx">{c.name}</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-3">
                      <div className="flex items-center gap-2">
                        <ModalityDots present={mods} />
                        <span className="text-[12px] text-tx-3">{c.eventIds.length}</span>
                      </div>
                    </td>
                    <td className="px-3">
                      <CampaignStatusPill s={c.status} />
                    </td>
                    <td className="px-3 font-mono text-[12.5px] text-xmodal">{c.eventIds.length > 1 ? `${Math.round((conf[c.id] ?? 0) * 100)}%` : '—'}</td>
                    <td className="px-3 font-mono text-[12.5px] font-semibold" style={{ color: r?.assessed ? SEVERITY_COLOR[sev] : C.text3 }}>
                      {r?.assessed ? r.pReported.toFixed(2) : '—'}
                    </td>
                    <td className="num px-3 text-right font-mono" style={{ color: r?.assessed ? 'var(--tx)' : C.text3 }}>
                      {r?.assessed ? formatINR(r.expectedLoss) : '—'}
                    </td>
                    <td className="whitespace-nowrap px-3 text-[12px] text-tx-3">{formatDateTime(c.lastActivity)}</td>
                    <td className="pr-5">
                      <div className="flex justify-end gap-1 opacity-60 transition-opacity group-hover:opacity-100">
                        <Link to={`/graph/${c.id}`} onClick={(e) => e.stopPropagation()} title="Correlation graph" className="grid size-8 place-items-center rounded-lg text-tx-2 hover:bg-surface-3 hover:text-cyan">
                          <Share2 size={15} />
                        </Link>
                        <span className="grid size-8 place-items-center text-tx-3">
                          <ArrowUpRight size={15} />
                        </span>
                      </div>
                    </td>
                  </motion.tr>
                )
              })}
            </tbody>
          </table>
          {rows.length === 0 && (
            <div className="px-6 py-14 text-center">
              <Network size={26} className="mx-auto text-tx-3" />
              <div className="mt-3 text-[14px] font-medium">{campaigns.length ? 'No investigations match' : 'No investigations yet'}</div>
              <p className="mt-1 text-[12.5px] text-tx-3">{campaigns.length ? 'Clear the search or status filter.' : 'Create one from your own evidence, or try a sample.'}</p>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
