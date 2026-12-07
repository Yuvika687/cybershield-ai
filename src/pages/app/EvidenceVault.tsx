import { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import { toast } from 'sonner'
import { AlertTriangle, ArrowRight, AudioLines, Bot, Check, Cpu, Download, FileJson, FileText, Fingerprint, Gauge, History, Library, Link2, Loader2, Mail, Network, Search, ShieldCheck, Sheet, Unlink, UserCheck } from 'lucide-react'
import { Button, Segmented } from '@/components/ui/primitives'
import { VoicePlayer } from '@/components/detect/VoicePlayer'
import { synthSpeech } from '@/components/voice/audio'
import { parseEmail } from '@/domain/email-parse'
import { HashText, OriginBadge } from '@/components/ui/data'
import { CampaignPicker } from '@/components/campaign/CampaignPicker'
import { SpecimenDoc } from '@/components/document/SpecimenDoc'
import { useApp } from '@/store/app'
import { useLedger } from '@/store/selectors'
import { verifyChain, type VerificationResult } from '@/domain/ledger'
import { webCryptoSha256 } from '@/lib/sha256'
import type { ApprovalRequest, ArtifactKind, LedgerRecord } from '@/domain/types'
import { C, MOD_COLOR } from '@/lib/theme'
import { cn, download, formatBytes, formatDateTime, toCSV, truncHash } from '@/lib/utils'
import { PageHero } from '@/components/ui/PageTabs'

const KIND_COLOR: Record<ArtifactKind, string> = {
  email: MOD_COLOR.email,
  audio: MOD_COLOR.voice,
  document: MOD_COLOR.document,
  'detector-output': C.info,
  'graph-record': C.xmodal,
  'risk-calc': C.high,
  'agent-action': C.agent,
  'human-decision': C.cyan,
  verification: C.ok,
}

export default function EvidenceVault() {
  const [params] = useSearchParams()
  const active = useApp((s) => s.activeCampaignId)
  const setActive = useApp((s) => s.setActiveCampaign)
  const world = useApp((s) => s.world)
  const user = useApp((s) => s.user)
  const logLedger = useApp((s) => s.logLedger)
  const cid = params.get('c') ?? params.get('campaign') ?? active
  useEffect(() => {
    const pc = params.get('c') ?? params.get('campaign')
    if (pc && pc !== active) setActive(pc)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const chain = useLedger(cid)
  const [selId, setSelId] = useState<string | null>(params.get('r'))
  const [view, setView] = useState<'library' | 'chain' | 'audit'>('library')
  const [q, setQ] = useState('')
  const [group, setGroup] = useState<'all' | 'evidence' | 'models' | 'actions'>('all')
  const LIB = ['email', 'audio', 'document', 'detector-output']
  const sel = chain.find((r) => r.id === selId) ?? (view === 'library' ? chain.find((r) => LIB.includes(r.category)) : undefined) ?? chain[chain.length - 1]
  const [results, setResults] = useState<Record<string, VerificationResult>>({})
  const [verifying, setVerifying] = useState<number | null>(null)
  const stripRef = useRef<HTMLDivElement>(null)
  const art = sel ? world.artifacts[sel.artifactId] : undefined
  const campaign = world.campaigns[cid]

  useEffect(() => {
    setResults({})
  }, [cid])
  useEffect(() => {
    if (sel) logLedger(cid, sel.id, 'access', 'viewed in evidence vault')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sel?.id])

  const runVerify = async () => {
    const map = new Map(Object.entries(world.artifacts))
    const res = await verifyChain(chain, map)
    setResults({})
    for (let i = 0; i < res.length; i++) {
      setVerifying(i)
      setResults((r) => ({ ...r, [res[i].recordId]: res[i] }))
      stripRef.current?.querySelector(`[data-rec="${res[i].recordId}"]`)?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' })
      await new Promise((r) => setTimeout(r, 70))
    }
    setVerifying(null)
    const ok = res.every((x) => x.artifactOk && x.recordOk && x.linkOk)
    toast[ok ? 'success' : 'error'](ok ? `All ${res.length} records verified with Web Crypto SHA-256` : 'Integrity failure detected')
  }

  const verified = Object.values(results)
  const allOk = verified.length === chain.length && verified.every((x) => x.artifactOk && x.recordOk && x.linkOk)

  const exportCase = (fmt: 'json' | 'csv' | 'html') => {
    if (!campaign) return
    const stamp = new Date().toISOString()
    if (fmt === 'json') {
      download(
        `${cid}-case-file.json`,
        JSON.stringify(
          {
            caseFile: cid,
            exportedAt: stamp,
            exportedBy: user?.name,
            notice: 'Synthetic demonstration data. Browser memory is not immutable forensic storage.',
            campaign: { id: campaign.id, name: campaign.name, attackType: campaign.attackType, status: campaign.status, transaction: campaign.transaction },
            chainRoot: chain[chain.length - 1]?.recordHash,
            ledger: chain.map(({ access, exports, ...r }) => ({ ...r, accessCount: access.length, exportCount: exports.length })),
            artifacts: chain.map((r) => world.artifacts[r.artifactId]).filter(Boolean).map((a) => ({ id: a.id, kind: a.kind, title: a.title, mime: a.mime, size: a.size, sha256: a.sha256, origin: a.origin })),
            verification: verified.length ? verified : 'not run before export',
          },
          null,
          2,
        ),
      )
    } else if (fmt === 'csv') {
      download(`${cid}-ledger.csv`, toCSV(chain.map((r) => ({ seq: r.seq, id: r.id, category: r.category, summary: r.summary, actor: r.actor, actorType: r.actorType, modelVersion: r.modelVersion ?? '', score: r.score ?? '', timestamp: r.timestamp, artifactHash: r.artifactHash, prevHash: r.prevHash, recordHash: r.recordHash }))), 'text/csv')
    } else {
      const rows = chain.map((r) => `<tr><td>${r.seq}</td><td>${esc(r.category)}</td><td>${esc(r.summary)}</td><td>${esc(r.actor)}</td><td>${esc(formatDateTime(r.timestamp))}</td><td class="m">${r.artifactHash}</td><td class="m">${r.recordHash}</td></tr>`).join('')
      download(
        `${cid}-forensic-report.html`,
        `<!doctype html><meta charset="utf-8"><title>${cid} forensic report</title><style>body{font:13px system-ui;margin:40px;color:#111}h1{font-size:20px}table{border-collapse:collapse;width:100%}td,th{border:1px solid #ccc;padding:6px;vertical-align:top;text-align:left}.m{font:10px monospace;word-break:break-all}.n{background:#fff4d6;padding:10px;border:1px solid #e5c56a}</style><h1>Forensic case report — ${esc(campaign.name)} (${cid})</h1><p class="n">Synthetic demonstration data generated by CyberShield AI demo mode. Not evidence.</p><p>Exported ${esc(stamp)} by ${esc(user?.name ?? '')}. Chain root: <span class="m">${chain[chain.length - 1]?.recordHash}</span>. Verification: ${verified.length ? (allOk ? 'all records verified' : 'FAILURES PRESENT') : 'not run'}.</p><table><tr><th>#</th><th>Category</th><th>Summary</th><th>Actor</th><th>Time</th><th>Artefact SHA-256</th><th>Record hash</th></tr>${rows}</table>`,
        'text/html',
      )
    }
    if (sel) logLedger(cid, sel.id, 'export', fmt.toUpperCase() + ' case file')
    toast.success(`Exported ${fmt.toUpperCase()} — export logged in ledger`)
  }

  const GROUPS = {
    all: { l: 'All', f: () => true },
    evidence: { l: 'Evidence', f: (r: LedgerRecord) => ['email', 'audio', 'document'].includes(r.category) },
    models: { l: 'Model outputs', f: (r: LedgerRecord) => ['detector-output', 'graph-record', 'risk-calc'].includes(r.category) },
    actions: { l: 'Agent & decisions', f: (r: LedgerRecord) => ['agent-action', 'human-decision', 'verification'].includes(r.category) },
  } as const
  const list = chain.filter((r) => GROUPS[group].f(r) && (!q || `${r.summary} ${world.artifacts[r.artifactId]?.title ?? ''} ${r.category} ${r.actor}`.toLowerCase().includes(q.toLowerCase())))
  const res = sel ? results[sel.id] : undefined
  const recOk = res ? res.artifactOk && res.recordOk && res.linkOk : null
  const ev = sel ? Object.values(world.events).find((e) => e.artifactId === sel.artifactId && e.campaignId === cid) : undefined

  return (
    <div className="space-y-5">
      <PageHero
        icon={Fingerprint}
        accent="#34d3a0"
        eyebrow="Chain of custody · SHA-256 · append-only"
        title="Evidence Vault"
        sub="Every artefact, score, action and decision, hashed and chained. Change one byte and verification catches it."
        meta={<span className="inline-flex items-center gap-2 rounded-full border border-ok/25 bg-ok/[.06] px-2.5 py-0.5 font-mono text-[11.5px] text-ok">{chain.length} records in chain</span>}
        right={
          <>
          <CampaignPicker />
          <Button variant="primary" icon={verifying != null ? <Loader2 size={14} className="animate-spin" /> : <ShieldCheck size={14} />} onClick={runVerify} disabled={verifying != null || !chain.length}>
            {verifying != null ? `Verifying ${verifying + 1}/${chain.length}` : 'Verify integrity'}
          </Button>
          </>
        }
      />

      {/* integrity banner */}
      <AnimatePresence>
        {verified.length > 0 && (
          <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className={cn('flex items-center gap-3 rounded-2xl border px-4 py-3', verifying != null ? 'border-cyan/30 bg-cyan/[.05]' : allOk ? 'border-ok/35 bg-ok/[.06]' : 'border-critical/40 bg-critical/[.06]')}>
            {verifying != null ? <Loader2 size={16} className="animate-spin text-cyan" /> : allOk ? <ShieldCheck size={16} className="text-ok" /> : <AlertTriangle size={16} className="text-critical" />}
            <span className="text-[13px] text-tx">{verifying != null ? 'Recomputing SHA-256 for every record…' : allOk ? `All ${chain.length} records verified. Hashes recomputed and every link intact.` : 'Integrity failure detected'}</span>
            <div className="ml-auto h-1.5 w-40 overflow-hidden rounded-full bg-surface-3">
              <motion.div className="h-full rounded-full" style={{ background: allOk || verifying != null ? C.ok : C.critical }} animate={{ width: `${(verified.length / Math.max(1, chain.length)) * 100}%` }} />
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="flex flex-wrap items-center gap-2">
        <div className="flex rounded-xl border border-line bg-surface/40 p-1">
          {(
            [
              ['library', 'Library', Library],
              ['chain', 'Chain of custody', Link2],
              ['audit', 'Audit history', History],
            ] as const
          ).map(([k, l, I]) => (
            <button key={k} onClick={() => setView(k)} className={cn('relative inline-flex h-8 items-center gap-2 rounded-lg px-3 text-[12.5px] font-medium', view === k ? 'text-tx' : 'text-tx-3 hover:text-tx-2')}>
              {view === k && <motion.span layoutId="vault-tab" className="absolute inset-0 rounded-lg bg-surface-3" />}
              <I size={14} className={cn('relative', view === k && 'text-cyan')} /> <span className="relative">{l}</span>
            </button>
          ))}
        </div>
        <div className="ml-auto flex items-center gap-1.5">
          <Button size="sm" variant="ghost" icon={<FileJson size={13} />} onClick={() => exportCase('json')}>JSON</Button>
          <Button size="sm" variant="ghost" icon={<Sheet size={13} />} onClick={() => exportCase('csv')}>CSV</Button>
          <Button size="sm" variant="ghost" icon={<FileText size={13} />} onClick={() => exportCase('html')}>Report</Button>
        </div>
      </div>

      {view === 'audit' && <AuditTable chain={chain} onPick={(id) => { setSelId(id); setView('library') }} />}

      {view === 'chain' && (
        <div className="glass overflow-hidden">
          <div ref={stripRef} className="flex items-center overflow-x-auto px-4 py-5">
            {chain.map((r, i) => {
              const rr = results[r.id]
              const ok = rr ? rr.artifactOk && rr.recordOk && rr.linkOk : null
              const color = KIND_COLOR[r.category]
              const isSel = sel?.id === r.id
              return (
                <div key={r.id} className="flex shrink-0 items-center" data-rec={r.id}>
                  <motion.button
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0, scale: verifying === i ? 1.06 : 1 }}
                    transition={{ delay: Math.min(i * 0.025, 0.6) }}
                    onClick={() => setSelId(r.id)}
                    className={cn('relative w-[150px] rounded-xl border bg-bg-2/60 p-2.5 text-left transition-colors', isSel ? 'border-cyan ring-2 ring-cyan/20' : verifying === i ? 'border-cyan/60' : 'border-line hover:border-line-strong')}
                  >
                    <span className="absolute inset-x-0 top-0 h-[2px] rounded-t-xl" style={{ background: color }} />
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-[10px] text-tx-3">#{String(r.seq).padStart(3, '0')}</span>
                      <AnimatePresence>{ok != null && <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }}>{ok ? <Check size={13} className="text-ok" /> : <AlertTriangle size={13} className="text-critical" />}</motion.span>}</AnimatePresence>
                    </div>
                    <div className="mt-1 truncate text-[11.5px] font-medium" style={{ color }}>{LABEL[r.category]}</div>
                    <div className="truncate text-[10.5px] text-tx-3">{r.actor}</div>
                  </motion.button>
                  {i < chain.length - 1 && (
                    <div className="relative mx-1 flex w-7 items-center">
                      <div className="h-px w-full transition-colors" style={{ background: results[chain[i + 1].id] ? (results[chain[i + 1].id].linkOk ? C.ok : C.critical) : 'var(--line-strong)' }} />
                      <ArrowRight size={10} className="absolute -right-1 text-tx-3" />
                    </div>
                  )}
                </div>
              )
            })}
          </div>
          <div className="border-t border-line px-4 py-2.5 text-[11.5px] text-tx-3">Each record stores the hash of the one before it. Change any artefact and every later link breaks. Click a record to inspect it below.</div>
        </div>
      )}

      {view !== 'audit' && (
        <div className={cn('grid gap-4', view === 'library' ? 'xl:grid-cols-[320px_minmax(0,1fr)_340px] lg:grid-cols-[300px_minmax(0,1fr)]' : 'lg:grid-cols-[minmax(0,1fr)_340px]')}>
          {view === 'library' && (
            <div className="glass flex min-h-0 flex-col overflow-hidden lg:max-h-[calc(100vh-250px)]">
              <div className="space-y-2 border-b border-line p-3">
                <div className="flex h-9 items-center gap-2 rounded-lg border border-line bg-bg-2/60 px-2.5">
                  <Search size={14} className="text-tx-3" />
                  <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search evidence…" className="min-w-0 flex-1 bg-transparent text-[12.5px] outline-none" aria-label="Search evidence" />
                </div>
                <div className="flex flex-wrap gap-1">
                  {(Object.keys(GROUPS) as (keyof typeof GROUPS)[]).map((k) => (
                    <button key={k} onClick={() => setGroup(k)} className={cn('h-7 rounded-full px-2.5 text-[11.5px]', group === k ? 'bg-cyan/12 text-cyan' : 'text-tx-3 hover:text-tx-2')}>{GROUPS[k].l}</button>
                  ))}
                </div>
              </div>
              <ul className="min-h-0 flex-1 overflow-y-auto p-1.5">
                {list.map((r) => {
                  const a = world.artifacts[r.artifactId]
                  const color = KIND_COLOR[r.category]
                  const rr = results[r.id]
                  const Icon = ICON[r.category]
                  return (
                    <li key={r.id}>
                      <button onClick={() => setSelId(r.id)} className={cn('relative flex w-full items-start gap-3 rounded-xl px-3 py-2.5 text-left transition-colors', sel?.id === r.id ? 'bg-surface-3' : 'hover:bg-surface-2/60')}>
                        <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg" style={{ color, background: `${color}16` }}><Icon size={15} /></span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[12.5px] font-medium text-tx">{a?.title ?? r.summary}</span>
                          <span className="block truncate text-[11px] text-tx-3">{LABEL[r.category]} · {formatDateTime(r.timestamp)}</span>
                        </span>
                        {rr && (rr.artifactOk && rr.recordOk && rr.linkOk ? <Check size={14} className="mt-1 shrink-0 text-ok" /> : <AlertTriangle size={14} className="mt-1 shrink-0 text-critical" />)}
                      </button>
                    </li>
                  )
                })}
                {!list.length && <li className="px-3 py-8 text-center text-[12px] text-tx-3">{chain.length ? 'No matching records' : 'No evidence in this investigation yet'}</li>}
              </ul>
            </div>
          )}

          {/* preview */}
          <div className="glass min-w-0 overflow-hidden">
            {sel ? (
              <>
                <div className="flex items-center gap-3 border-b border-line px-5 py-3.5">
                  <span className="grid size-9 place-items-center rounded-xl" style={{ color: KIND_COLOR[sel.category], background: `${KIND_COLOR[sel.category]}16` }}>{(() => { const I = ICON[sel.category]; return <I size={17} /> })()}</span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[14.5px] font-semibold">{art?.title ?? sel.summary}</div>
                    <div className="text-[11.5px] text-tx-3">{LABEL[sel.category]}{art ? ` · ${formatBytes(art.size)}` : ''} · read-only original</div>
                  </div>
                  {art && <OriginBadge origin={art.origin} />}
                </div>
                <ArtifactPreview cid={cid} rec={sel} />
              </>
            ) : (
              <div className="grid min-h-[360px] place-items-center text-[13px] text-tx-3">Select a record to preview it</div>
            )}
          </div>

          {/* info */}
          {sel && (
            <div className={cn('space-y-3', view === 'library' && 'lg:col-span-2 xl:col-span-1')}>
              <div className="glass p-4">
                <div className="mb-3 flex items-center justify-between">
                  <span className="text-[13px] font-semibold">Integrity</span>
                  <AnimatePresence mode="wait">
                    <motion.span key={String(recOk)} initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className={cn('inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11.5px] font-medium', recOk == null ? 'bg-surface-3 text-tx-3' : recOk ? 'bg-ok/12 text-ok' : 'bg-critical/12 text-critical')}>
                      {recOk == null ? 'Not verified yet' : recOk ? <><Check size={12} /> Verified</> : <><AlertTriangle size={12} /> Mismatch</>}
                    </motion.span>
                  </AnimatePresence>
                </div>
                <div className="space-y-2 text-[12.5px]">
                  <Info k="SHA-256" v={<span className="font-mono text-[11.5px]">{truncHash(sel.artifactHash, 6)}</span>} />
                  <Info k="Recorded" v={formatDateTime(sel.timestamp)} />
                  <Info k="By" v={`${sel.actor}`} />
                  {sel.modelVersion && <Info k="Model" v={<span className="font-mono text-[11.5px]">{sel.modelVersion}</span>} />}
                  {sel.score != null && <Info k="Score" v={<span className="font-mono" style={{ color: sel.score >= 0.6 ? C.high : C.text2 }}>{sel.score.toFixed(2)}</span>} />}
                  <Info k="Position" v={`#${sel.seq} of ${chain.length}`} />
                </div>
                <details className="group mt-3 rounded-xl border border-line bg-bg-2/50 px-3 py-2">
                  <summary className="flex cursor-pointer items-center gap-2 text-[12px] text-tx-2"><Fingerprint size={13} className="text-cyan" /> Full hashes</summary>
                  <div className="mt-2 space-y-2 pb-1">
                    <HashRow label="Artefact SHA-256" h={sel.artifactHash} ok={res?.artifactOk} />
                    <HashRow label="Previous record" h={sel.prevHash} ok={res?.linkOk} />
                    <HashRow label="This record" h={sel.recordHash} ok={res?.recordOk} />
                  </div>
                </details>
              </div>

              {ev && (
                <div className="glass p-4">
                  <div className="mb-2 text-[13px] font-semibold">Detection result</div>
                  <div className="flex items-baseline gap-2">
                    <span className="font-display text-[26px] font-bold" style={{ color: (ev.detection.probability ?? 0) >= 0.6 ? C.high : C.text2 }}>{ev.detection.probability != null ? `${Math.round(ev.detection.probability * 100)}%` : '—'}</span>
                    <span className="text-[12px] text-tx-3">{ev.detection.probability != null ? 'fraud probability' : ev.detection.status}</span>
                  </div>
                  <ul className="mt-2 space-y-1 text-[12px]">
                    {ev.detection.indicators.slice(0, 4).map((x) => (
                      <li key={x.label} className="flex justify-between gap-3"><span className="text-tx-3">{x.label}</span><span className="text-right text-tx-2">{x.value}</span></li>
                    ))}
                  </ul>
                </div>
              )}

              <Custody rec={sel} chain={chain} approvals={Object.values(world.approvals).filter((a) => a.campaignId === cid)} onPick={setSelId} />
              {art && (
                <details className="glass group overflow-hidden">
                  <summary className="flex cursor-pointer items-center gap-2 px-4 py-3 text-[13px] font-semibold"><ShieldCheck size={14} className="text-ok" /> Tamper test on a copy</summary>
                  <TamperDemo original={art.content} recorded={sel.artifactHash} key={art.id} />
                </details>
              )}
            </div>
          )}
        </div>
      )}
      <p className="text-[11px] text-tx-3">
        This session keeps evidence in browser memory, which is not immutable forensic storage. Production writes to append-only WORM storage and anchors a Merkle root with a trusted timestamp.
      </p>
    </div>
  )
}

const LABEL: Record<ArtifactKind, string> = { email: 'Email', audio: 'Call recording', document: 'Document', 'detector-output': 'Model output', 'graph-record': 'Correlation record', 'risk-calc': 'Risk calculation', 'agent-action': 'Agent action', 'human-decision': 'Human decision', verification: 'Verification' }
const ICON: Record<ArtifactKind, typeof Mail> = { email: Mail, audio: AudioLines, document: FileText, 'detector-output': Cpu, 'graph-record': Network, 'risk-calc': Gauge, 'agent-action': Bot, 'human-decision': UserCheck, verification: ShieldCheck }

function Info({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-tx-3">{k}</span>
      <span className="min-w-0 truncate text-right text-tx-2">{v}</span>
    </div>
  )
}

function Custody({ rec, chain, approvals, onPick }: { rec: LedgerRecord; chain: LedgerRecord[]; approvals: ApprovalRequest[]; onPick: (id: string) => void }) {
  const [open, setOpen] = useState(false)
  const i = chain.findIndex((r) => r.id === rec.id)
  const prev = chain[i - 1]
  const next = chain[i + 1]
  const events = [
    { at: rec.timestamp, t: `Recorded by ${rec.actor}`, c: KIND_COLOR[rec.category] },
    ...rec.access.map((x) => ({ at: x.at, t: `${x.who} · ${x.action}`, c: C.text3 })),
    ...rec.exports.map((x) => ({ at: x.at, t: `${x.who} exported ${x.format}`, c: C.high })),
  ].sort((a, b) => (a.at < b.at ? -1 : 1))
  const decisions = rec.category === 'agent-action' || rec.category === 'human-decision' ? approvals.filter((a) => a.decision) : []
  return (
    <div className="glass p-4">
      <div className="mb-3 text-[13px] font-semibold">Chain of custody</div>
      <div className="flex items-center gap-1.5 text-[11.5px]">
        <button disabled={!prev} onClick={() => prev && onPick(prev.id)} className="min-w-0 flex-1 truncate rounded-lg border border-line px-2 py-1.5 text-left text-tx-3 enabled:hover:border-line-strong enabled:hover:text-tx-2 disabled:opacity-40">{prev ? `← #${prev.seq} ${LABEL[prev.category]}` : 'Genesis'}</button>
        <span className="shrink-0 rounded-lg bg-cyan/12 px-2 py-1.5 font-mono text-cyan">#{rec.seq}</span>
        <button disabled={!next} onClick={() => next && onPick(next.id)} className="min-w-0 flex-1 truncate rounded-lg border border-line px-2 py-1.5 text-right text-tx-3 enabled:hover:border-line-strong enabled:hover:text-tx-2 disabled:opacity-40">{next ? `#${next.seq} ${LABEL[next.category]} →` : 'Head'}</button>
      </div>
      <ol className="mt-3 space-y-2">
        {(open ? events : events.slice(-4)).map((e, k) => (
          <li key={k} className="flex gap-2.5 text-[12px]">
            <span className="mt-1.5 size-1.5 shrink-0 rounded-full" style={{ background: e.c }} />
            <span className="min-w-0 flex-1 text-tx-2">{e.t}<span className="block text-[10.5px] text-tx-3">{formatDateTime(e.at)}</span></span>
          </li>
        ))}
      </ol>
      {events.length > 4 && <button onClick={() => setOpen(!open)} className="mt-1 text-[11.5px] text-cyan hover:underline">{open ? 'Show less' : `Show all ${events.length}`}</button>}
      {decisions.length > 0 && (
        <div className="mt-3 border-t border-line pt-3">
          <div className="mb-1.5 text-[11.5px] text-tx-3">Approval history</div>
          {decisions.map((a) => (
            <div key={a.id} className="text-[12px] text-tx-2"><b className="font-medium capitalize text-tx">{a.decision!.decision}</b> · {a.title}<span className="block text-[10.5px] text-tx-3">{a.decision!.by} · {formatDateTime(a.decision!.at)}</span></div>
          ))}
        </div>
      )}
    </div>
  )
}

function HashRow({ label, h, ok }: { label: string; h: string; ok?: boolean }) {
  return (
    <div>
      <div className="flex items-center justify-between">
        <span className="eyebrow text-[9px]">{label}</span>
        {ok != null && (ok ? <Check size={12} className="text-ok" /> : <Unlink size={12} className="text-critical" />)}
      </div>
      <HashText hash={h} full className="mt-0.5 text-[10.5px]" />
    </div>
  )
}

function ArtifactPreview({ cid, rec }: { cid: string; rec: LedgerRecord }) {
  const world = useApp((s) => s.world)
  const art = world.artifacts[rec.artifactId]
  const ev = Object.values(world.events).find((e) => e.artifactId === rec.artifactId && e.campaignId === cid)
  const clip = useMemo(() => (ev?.voice ? { samples: synthSpeech(ev.voice.seed, ev.voice.durationSec, ev.voice.sampleRate, ev.voice.regions), sampleRate: ev.voice.sampleRate } : null), [ev])
  const [seg, setSeg] = useState<string | null>(null)
  if (!art) return <div className="p-5 text-[12px] text-tx-3">Artefact not available</div>

  if (art.kind === 'audio')
    return clip ? (
      <VoicePlayer clip={clip} regions={ev!.voice!.regions} selected={seg} onSelect={setSeg} transcript={ev!.voice!.transcript} />
    ) : (
      <Fallback art={art} note="Uploaded audio is hashed and recorded; its bytes stay with the original file and are not kept in the vault." />
    )
  if (art.kind === 'document')
    return ev?.document ? (
      <div className="bg-[radial-gradient(closest-side,rgba(245,176,76,.08),transparent)] p-6"><SpecimenDoc doc={ev.document} className="mx-auto h-auto w-full max-w-[640px] rounded-lg drop-shadow-2xl" /></div>
    ) : (
      <Fallback art={art} note="Uploaded document is hashed and recorded; preview is available in Detection Studio." />
    )
  if (art.kind === 'email') {
    const p = parseEmail(art.content)
    return (
      <div className="p-5">
        <div className="text-[16px] font-semibold text-tx">{p.subject ?? '(no subject)'}</div>
        <div className="mt-2 space-y-0.5 text-[12.5px]">
          <div><span className="text-tx-3">From </span><span className="text-tx-2">{p.from ?? '—'}</span></div>
          {p.replyTo && <div><span className="text-tx-3">Reply-To </span><span className="text-tx-2">{p.replyTo}</span></div>}
          {p.date && <div><span className="text-tx-3">Date </span><span className="text-tx-2">{p.date}</span></div>}
        </div>
        <div className="mt-4 whitespace-pre-wrap rounded-xl border border-line bg-bg-2/40 p-4 text-[13px] leading-relaxed text-tx-2">{ev?.email?.body ?? p.body}</div>
        <Raw text={art.content} label="Raw source & headers" />
      </div>
    )
  }
  let obj: Record<string, unknown> | null = null
  try {
    const v = JSON.parse(art.content)
    if (v && typeof v === 'object' && !Array.isArray(v)) obj = v
  } catch {
    /* not JSON */
  }
  return (
    <div className="p-5">
      {obj ? (
        <dl className="grid gap-x-6 gap-y-2.5 sm:grid-cols-2">
          {Object.entries(obj).slice(0, 12).map(([k, v]) => (
            <div key={k} className="min-w-0 rounded-xl bg-surface-2/40 px-3 py-2">
              <dt className="text-[11px] text-tx-3">{humanKey(k)}</dt>
              <dd className="truncate text-[13px] text-tx">{short(v)}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <div className="text-[13px] text-tx-2">{rec.summary}</div>
      )}
      <Raw text={obj ? JSON.stringify(obj, null, 2) : art.content} label={obj ? 'Raw JSON' : 'Raw content'} />
    </div>
  )
}

function Fallback({ art, note }: { art: { mime: string; size: number; title: string }; note: string }) {
  return (
    <div className="grid min-h-[260px] place-items-center p-6 text-center">
      <div>
        <div className="text-[13.5px] text-tx">{art.title}</div>
        <div className="mt-1 font-mono text-[11.5px] text-tx-3">{art.mime} · {formatBytes(art.size)}</div>
        <p className="mx-auto mt-3 max-w-[380px] text-[12px] text-tx-3">{note}</p>
      </div>
    </div>
  )
}

function Raw({ text, label }: { text: string; label: string }) {
  return (
    <details className="mt-4 rounded-xl border border-line">
      <summary className="cursor-pointer px-3 py-2 text-[12px] text-tx-3 hover:text-tx-2">{label}</summary>
      <pre className="max-h-[280px] overflow-auto whitespace-pre-wrap break-all border-t border-line bg-canvas/60 p-3 font-mono text-[11px] leading-relaxed text-tx-2">{text}</pre>
    </details>
  )
}

const humanKey = (k: string) => ({ pStar: 'Fused probability P*', el: 'Expected loss', pc: 'Combined probability', p: 'Detector probabilities', w: 'Reliability weights', lambda: 'Corroboration λ', ok: 'Passed', at: 'Time', tool: 'Tool', tier: 'Tier', simulated: 'Simulated', approvedBy: 'Approved by' } as Record<string, string>)[k] ?? k.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase())
function short(v: unknown): string {
  if (v == null) return '—'
  if (typeof v === 'number') return Number.isInteger(v) ? v.toLocaleString('en-IN') : v.toFixed(3)
  if (typeof v === 'boolean') return v ? 'Yes' : 'No'
  if (typeof v === 'string') return v.length > 60 ? `${v.slice(0, 60)}…` : v
  if (Array.isArray(v)) return `${v.length} items`
  return Object.entries(v as Record<string, unknown>).map(([k, x]) => `${k} ${typeof x === 'number' ? x.toFixed(2) : String(x)}`).join(' · ')
}

function TamperDemo({ original, recorded }: { original: string; recorded: string }) {
  const [copy, setCopy] = useState(original)
  const [hash, setHash] = useState<string | null>(null)
  const [mode, setMode] = useState<'original' | 'copy'>('original')
  useEffect(() => {
    let alive = true
    webCryptoSha256(mode === 'original' ? original : copy).then((h) => alive && setHash(h))
    return () => {
      alive = false
    }
  }, [copy, original, mode])
  const match = hash === recorded
  const changed = useMemo(() => copy !== original, [copy, original])
  return (
    <div className="border-t border-line p-4">
      <div className="mb-2 flex items-center justify-between">
        <div>
          <div className="text-[12.5px] font-semibold">Tamper-detection check (on a copy)</div>
          <div className="text-[11px] text-tx-3">Edit a working copy — the original artefact is never modified.</div>
        </div>
        <Segmented value={mode} onChange={setMode} options={[{ value: 'original', label: 'Hash original' }, { value: 'copy', label: 'Hash edited copy' }]} />
      </div>
      {mode === 'copy' && (
        <textarea value={copy} onChange={(e) => setCopy(e.target.value)} rows={4} className="mb-2 w-full rounded-lg border border-line bg-bg-2 p-2.5 font-mono text-[11px] outline-none focus:border-cyan/50" aria-label="Editable copy of artefact" />
      )}
      <div className={cn('rounded-lg border p-3 font-mono text-[10.5px]', match ? 'border-ok/40 bg-ok/[.05]' : 'border-critical/50 bg-critical/[.06]')}>
        <div className="flex justify-between gap-3">
          <span className="text-tx-3">recorded</span>
          <span className="break-all text-right text-tx-2">{recorded}</span>
        </div>
        <div className="mt-1 flex justify-between gap-3">
          <span className="text-tx-3">recomputed</span>
          <span className="break-all text-right" style={{ color: match ? C.ok : C.critical }}>
            {hash ?? '…'}
          </span>
        </div>
        <div className="mt-2 flex items-center gap-1.5 font-sans text-[12px]" style={{ color: match ? C.ok : C.critical }}>
          {match ? <Check size={13} /> : <AlertTriangle size={13} />}
          {match ? (mode === 'copy' && !changed ? 'Copy is identical — hash matches' : 'Hash matches the ledger record') : 'Hash mismatch — tampering detected'}
        </div>
      </div>
      {mode === 'copy' && changed && (
        <Button size="xs" variant="ghost" className="mt-2" icon={<Download size={12} />} onClick={() => setCopy(original)}>
          Restore copy
        </Button>
      )}
    </div>
  )
}

function esc(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)
}

function AuditTable({ chain, onPick }: { chain: LedgerRecord[]; onPick: (id: string) => void }) {
  const [kind, setKind] = useState<'all' | 'record' | 'access' | 'export'>('all')
  const rows = chain
    .flatMap((r) => [
      { at: r.timestamp, who: r.actor, what: r.summary, type: 'record' as const, r },
      ...r.access.map((x) => ({ at: x.at, who: x.who, what: `${x.action} · ${r.id}`, type: 'access' as const, r })),
      ...r.exports.map((x) => ({ at: x.at, who: x.who, what: `exported ${x.format} · ${r.id}`, type: 'export' as const, r })),
    ])
    .filter((x) => kind === 'all' || x.type === kind)
    .sort((a, b) => (a.at < b.at ? 1 : -1))
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <Segmented size="xs" value={kind} onChange={setKind} options={[{ value: 'all', label: 'All' }, { value: 'record', label: 'Ledger records' }, { value: 'access', label: 'Access' }, { value: 'export', label: 'Exports' }]} />
        <span className="ml-auto text-[11.5px] text-tx-3">{rows.length} entries</span>
      </div>
      <div className="glass max-h-[620px] divide-y divide-line overflow-y-auto">
        {rows.map((x, i) => (
          <button key={i} onClick={() => onPick(x.r.id)} className="grid w-full grid-cols-[130px_90px_160px_1fr] items-center gap-3 px-4 py-2 text-left text-[12px] hover:bg-surface-2">
            <span className="font-mono text-[11px] text-tx-3">{formatDateTime(x.at)}</span>
            <span className="text-[11px]" style={{ color: x.type === 'record' ? KIND_COLOR[x.r.category] : x.type === 'export' ? C.high : C.text3 }}>{x.type === 'record' ? x.r.category : x.type}</span>
            <span className="truncate text-tx-2">{x.who}</span>
            <span className="truncate text-tx">{x.what}</span>
          </button>
        ))}
      </div>
    </div>
  )
}
