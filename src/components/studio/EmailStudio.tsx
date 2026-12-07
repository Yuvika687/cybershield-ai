import { useMemo, useState } from 'react'
import { motion } from 'motion/react'
import { AlertTriangle, Boxes, Building2, ClipboardPaste, Code2, Globe, Landmark, Mail, Paperclip, ShieldAlert, ShieldCheck } from 'lucide-react'
import { Button } from '@/components/ui/primitives'
import { EmailBody, HIGHLIGHT_COLOR, HIGHLIGHT_LABEL } from '@/components/email/EmailBody'
import { AuthPills, CATS, defang, DomainDiff, HopPath } from '@/components/detect/emailParts'
import { useAnalyze } from '@/services/queries'
import { useApp } from '@/store/app'
import { parseEmail, type ParsedEmail } from '@/domain/email-parse'
import type { AuthResult, DetectionEvent, DetectionResult, EmailAnalysis, EmailHighlight, Entity } from '@/domain/types'
import { C, ENTITY_COLOR, MOD_COLOR, REPUTATION_COLOR } from '@/lib/theme'
import { cn, formatBytes, formatDateTime, truncHash } from '@/lib/utils'
import { AnalysisProgress, EmptyCanvas, ResultsPlaceholder, riskBand, ScoreHeadline, useAnalysis, useSamples, type Source, AddToInvestigation, Intake, SAMPLE_ENTITIES, sampleRaw } from './StudioKit'

const COLOR = MOD_COLOR.email
const AUTH_COLOR: Record<AuthResult, string> = { pass: C.ok, fail: C.critical, softfail: C.high, none: C.warn, neutral: C.text3 }
type RTab = 'summary' | 'auth' | 'headers' | 'urls' | 'entities'

/** Turn a locally parsed message into the same view model, without inventing any model output. */
function fromParsed(p: ParsedEmail): EmailAnalysis {
  const sender = p.fromDomain ?? '—'
  return {
    subject: p.subject ?? '(no subject)',
    from: p.from?.match(/<([^>]+)>/)?.[1] ?? p.from ?? '—',
    displayName: p.from?.replace(/<[^>]+>/, '').replace(/"/g, '').trim() || p.from || 'Unknown sender',
    to: p.get('To') ?? '—',
    replyTo: p.replyTo ?? '—',
    returnPath: p.returnPath ?? '—',
    date: p.date && !isNaN(Date.parse(p.date)) ? new Date(p.date).toISOString() : new Date().toISOString(),
    claimedDomain: sender,
    senderDomain: sender,
    domainAgeDays: null,
    domainSimilarity: 1,
    auth: p.auth,
    hops: p.hops.map((h) => ({ ...h, tls: false, at: !isNaN(Date.parse(h.at)) ? new Date(h.at).toISOString() : new Date().toISOString() })),
    body: p.body.replace(/https?:\/\/[^\s"'<>]+/g, (u) => defang(u)),
    highlights: [],
    intent: '',
    attachments: [],
  }
}

export function EmailStudio() {
  const samples = useSamples('email')
  const world = useApp((s) => s.world)
  const analyze = useAnalyze('email')
  const { phase, steps, run, reset } = useAnalysis()
  const [src, setSrc] = useState<Source | null>(null)
  const [view, setView] = useState<EmailAnalysis | null>(null)
  const [parsed, setParsed] = useState<ParsedEmail | null>(null)
  const [result, setResult] = useState<DetectionResult | null>(null)
  const [paste, setPaste] = useState('')
  const [showPaste, setShowPaste] = useState(false)
  const [raw, setRaw] = useState(false)
  const [cats, setCats] = useState<EmailHighlight['category'][]>(CATS)
  const [active, setActive] = useState<string | null>(null)
  const [tab, setTab] = useState<RTab>('summary')

  const ev: DetectionEvent | null = src?.kind === 'sample' ? src.event : null
  const ents: Entity[] = ev ? ev.entityIds.map((id) => world.entities[id] ?? SAMPLE_ENTITIES[id]).filter(Boolean) : []
  const rawSource = ev ? (sampleRaw(ev) ?? world.artifacts[ev.artifactId]?.content) : src?.kind === 'paste' ? src.raw : null

  const pick = (e: DetectionEvent) => {
    setSrc({ kind: 'sample', event: e })
    setView(null)
    setParsed(null)
    setResult(null)
    setTab('summary')
    run([
      { label: 'Hash message (SHA-256)' },
      { label: 'Parse headers and MIME', work: async () => setView(e.email!) },
      { label: 'Check SPF · DKIM · DMARC' },
      { label: 'Intent classifier + header model' },
      { label: 'Named-entity extraction', work: async () => setResult(e.detection) },
    ], 360)
  }

  const analyseRaw = (text: string, input: File | string, s: Source) => {
    setSrc(s)
    setResult(null)
    setTab('summary')
    run([
      { label: 'Hash message (SHA-256)', work: async () => (s.kind === 'upload' ? truncHash(s.file.sha256, 6) : 'pasted') },
      {
        label: 'Parse headers locally (no HTML rendered)',
        work: async () => {
          const p = parseEmail(text)
          setParsed(p)
          setView(fromParsed(p))
          return `${p.headers.length} headers`
        },
      },
      { label: 'Read authentication results' },
      {
        label: 'Phishing / BEC model',
        work: async () => {
          try {
            const r = (await analyze.mutateAsync({ input })).result
            setResult(r)
            return r.status
          } catch (e) {
            setResult({ modality: 'email', probability: null, status: 'failed', modelId: 'email-threat-fusion', modelVersion: 'n/a', origin: 'user-upload', indicators: [{ label: 'Backend error', value: (e as Error).message, severity: 'critical' }], attributions: [] })
            return 'failed'
          }
        },
      },
    ])
  }

  const e = view
  const replyMismatch = e && e.replyTo !== '—' && !e.replyTo.toLowerCase().includes(e.senderDomain.toLowerCase())
  const band = riskBand(result?.probability ?? null)
  const bank = useMemo(() => {
    if (!e) return null
    const acct = e.body.match(/(?:A\/C|account)[^\n]*?(X{4,}\d{3,4}|\d{8,})/i)?.[1]
    const ifsc = e.body.match(/IFSC[:\s]+([A-Z]{4}0[A-Z0-9]{6})/i)?.[1]
    const ben = e.body.match(/Beneficiary[:\s]+([^\n]+)/i)?.[1]
    return acct || ifsc || ben ? { acct, ifsc, ben } : null
  }, [e])
  const urls = parsed ? parsed.urls : ents.filter((x) => x.type === 'domain')

  if (!src)
    return (
      <Intake
        m="email"
        icon={<Mail size={22} />}
        title="Is this email what it claims to be?"
        detail="Drop an .eml file or paste the raw source. The message is shown safely with suspicious phrases highlighted, authentication checked, and the sender compared against look-alike domains."
        accept=".eml or .txt · max 25 MB"
        onFile={(u) => u && u.file.text().then((t) => analyseRaw(t, u.file, { kind: 'upload', file: u }))}
        samples={samples}
        onSample={pick}
        extra={
          <div>
            <button onClick={() => setShowPaste(!showPaste)} className="flex items-center gap-2 px-1 py-1 text-[12.5px] text-tx-3 hover:text-tx-2">
              <ClipboardPaste size={14} /> {showPaste ? 'Hide raw input' : 'Paste raw email source instead'}
            </button>
            {showPaste && (
              <div className="mt-2 space-y-2">
                <textarea value={paste} onChange={(x) => setPaste(x.target.value)} rows={6} placeholder={'From: …\nTo: …\nSubject: …\n\nBody…'} className="w-full rounded-xl border border-line bg-bg-2 p-3 font-mono text-[11.5px] text-tx outline-none focus:border-cyan/50" aria-label="Raw email source" />
                <Button size="sm" className="w-full" disabled={!paste.trim()} onClick={() => analyseRaw(paste, paste, { kind: 'paste', raw: paste })}>
                  Analyse pasted email
                </Button>
              </div>
            )}
          </div>
        }
      />
    )

  return (
    <div className="space-y-4">
      <div className="grid gap-4 xl:grid-cols-[290px_minmax(0,1fr)_360px]">
        {/* ingest + evidence list */}
        <div className="space-y-4">
          <div className="glass flex items-center gap-3 p-3">
            <Mail size={16} className="text-email" />
            <div className="min-w-0 flex-1">
              <div className="truncate text-[12.5px] font-medium text-tx">{src.kind === 'upload' ? src.file.name : src.kind === 'paste' ? 'Pasted email source' : ev?.email?.subject}</div>
              <div className="font-mono text-[10.5px] text-tx-3">{src.kind === 'sample' ? `sample · ${ev?.campaignId}` : src.kind === 'upload' ? 'your upload' : 'pasted'}</div>
            </div>
            <button onClick={() => { setSrc(null); setView(null); setParsed(null); reset() }} className="text-[11.5px] text-tx-3 hover:text-tx">Change</button>
          </div>
          <div className="glass overflow-hidden">
            <div className="flex items-center justify-between px-4 pb-2 pt-3.5">
              <span className="section-title">Samples</span>
              <span className="text-[11px] text-tx-3">{samples.length} emails</span>
            </div>
            <ul className="max-h-[420px] overflow-y-auto pb-2">
              {samples.map((s) => {
                const b = riskBand(s.detection.probability)
                const on = ev?.id === s.id
                return (
                  <li key={s.id}>
                    <button onClick={() => pick(s)} className={cn('relative flex w-full gap-3 px-4 py-2.5 text-left transition-colors', on ? 'bg-email/10' : 'hover:bg-surface-2/60')}>
                      {on && <span className="absolute inset-y-1 left-0 w-[3px] rounded-full bg-email" />}
                      <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-full border" style={{ borderColor: `${b.color}66`, color: b.color }}>
                        <Mail size={13} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[12.5px] font-medium text-tx">{s.email!.from}</span>
                        <span className="block truncate text-[11.5px] text-tx-3">{s.email!.subject}</span>
                        <span className="mt-1 inline-flex items-center gap-1.5">
                          <span className="rounded-full px-1.5 text-[10px] font-semibold" style={{ color: b.color, background: `${b.color}1f` }}>
                            {b.label}
                          </span>
                          <span className="font-mono text-[10px] text-tx-3">{s.campaignId}</span>
                        </span>
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          </div>
        </div>

        {/* message */}
        <div className="glass min-w-0 overflow-hidden">
          {e ? (
            <>
              <div className="flex items-center gap-2 border-b border-line px-5 py-2.5 text-[11.5px] text-tx-3">
                <ShieldCheck size={13} className="text-ok" /> Safe render: text only, links defanged, no remote content
                <button onClick={() => setRaw(!raw)} className="ml-auto inline-flex items-center gap-1 rounded-md px-2 py-1 hover:bg-surface-3 hover:text-tx-2" disabled={!rawSource && !parsed}>
                  <Code2 size={13} /> {raw ? 'Rendered' : 'Raw source'}
                </button>
              </div>
              {raw ? (
                <pre className="max-h-[640px] overflow-auto whitespace-pre-wrap break-all p-5 font-mono text-[11.5px] leading-relaxed text-tx-2">{parsed ? parsed.headers.map(([k, v]) => `${k}: ${v}`).join('\n') + '\n\n' + parsed.body : rawSource}</pre>
              ) : (
                <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
                  <div className="px-6 pb-4 pt-5">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <h3 className="text-[18px] font-semibold leading-snug text-tx">{e.subject}</h3>
                      {result && result.probability != null && (
                        <span className="rounded-full px-2 py-0.5 text-[11px] font-semibold" style={{ color: band.color, background: `${band.color}1f` }}>
                          {band.label}
                        </span>
                      )}
                    </div>
                    <div className="mt-4 flex items-start gap-3">
                      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-email/15 text-[14px] font-semibold text-email">{e.displayName.slice(0, 2).toUpperCase()}</span>
                      <div className="min-w-0 flex-1 text-[12.5px]">
                        <div className="flex flex-wrap items-baseline gap-x-2">
                          <span className="font-semibold text-tx">{e.displayName}</span>
                          <span className={cn('font-mono text-[12px]', e.claimedDomain !== e.senderDomain ? 'text-critical' : 'text-tx-2')}>&lt;{e.from}&gt;</span>
                          <span className="ml-auto text-[11.5px] text-tx-3">{formatDateTime(e.date)}</span>
                        </div>
                        <div className="mt-0.5 text-tx-3">
                          To <span className="font-mono text-tx-2">{e.to}</span>
                        </div>
                        <div className="text-tx-3">
                          Reply-To <span className={cn('font-mono', replyMismatch ? 'text-high' : 'text-tx-2')}>{e.replyTo}</span>
                          {replyMismatch && <span className="ml-2 rounded bg-high/15 px-1.5 text-[10.5px] text-high">differs from sender</span>}
                        </div>
                      </div>
                    </div>
                  </div>
                  {phase === 'done' && e.highlights.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 border-y border-line px-6 py-2.5">
                      {CATS.filter((c) => e.highlights.some((h) => h.category === c)).map((c) => {
                        const on = cats.includes(c)
                        return (
                          <button key={c} onClick={() => setCats(on ? cats.filter((x) => x !== c) : [...cats, c])} aria-pressed={on} className="inline-flex h-6 items-center gap-1.5 rounded-full border px-2.5 text-[11px]" style={{ borderColor: on ? `${HIGHLIGHT_COLOR[c]}66` : 'var(--line)', color: on ? HIGHLIGHT_COLOR[c] : 'var(--tx-3)' }}>
                            <span className="size-1.5 rounded-full" style={{ background: HIGHLIGHT_COLOR[c] }} />
                            {HIGHLIGHT_LABEL[c]}
                          </button>
                        )
                      })}
                    </div>
                  )}
                  <div className="px-6 py-5 text-[13.5px]">
                    <EmailBody body={e.body} highlights={phase === 'done' ? e.highlights : []} active={active} onActive={setActive} categories={cats} />
                  </div>
                  {e.attachments.length > 0 && (
                    <div className="flex flex-wrap gap-2 border-t border-line px-6 py-3">
                      {e.attachments.map((a) => (
                        <span key={a.name} className="inline-flex items-center gap-1.5 rounded-lg border border-line px-2 py-1 text-[11.5px] text-tx-2">
                          <Paperclip size={12} /> {a.name} · {formatBytes(a.size)}
                        </span>
                      ))}
                    </div>
                  )}
                  {phase === 'done' && !ev && <div className="border-t border-line px-6 py-3 text-[11.5px] text-tx-3">No suspicious-language highlights: they come from the intent model, which is not connected.</div>}
                </motion.div>
              )}
            </>
          ) : phase === 'analysing' ? (
            <div className="p-6">
              <AnalysisProgress steps={steps} color={COLOR} />
            </div>
          ) : (
            <EmptyCanvas icon={<Mail size={24} />} color={COLOR} title="Upload an .eml, paste raw source, or pick a sample" detail="Headers are parsed locally and the message is rendered as plain text only. Suspicious language is highlighted after analysis." />
          )}
        </div>

        {/* forensic tabs */}
        <div className="glass min-w-0 overflow-hidden">
          <div className="grid grid-cols-5 border-b border-line">
            {(
              [
                ['summary', 'Summary', ShieldAlert],
                ['auth', 'Auth', ShieldCheck],
                ['headers', 'Headers', Code2],
                ['urls', 'Domains', Globe],
                ['entities', 'Entities', Boxes],
              ] as [RTab, string, typeof Mail][]
            ).map(([k, l, I]) => (
              <button key={k} onClick={() => setTab(k)} disabled={phase !== 'done'} className={cn('relative flex flex-col items-center gap-1 py-2.5 text-[11px] transition-colors disabled:opacity-40', tab === k ? 'text-tx' : 'text-tx-3 hover:text-tx-2')}>
                <I size={15} className={tab === k ? 'text-email' : undefined} />
                {l}
                {tab === k && <motion.span layoutId="email-rtab" className="absolute inset-x-2 bottom-0 h-[2px] rounded-full bg-email" />}
              </button>
            ))}
          </div>
          <div className="p-4">
            {phase !== 'done' || !e || !result ? (
              phase === 'analysing' && e ? <AnalysisProgress steps={steps} color={COLOR} /> : <ResultsPlaceholder phase={phase} />
            ) : tab === 'summary' ? (
              <div className="space-y-3">
                <ScoreHeadline d={result} label="Phishing / BEC probability" sampleNote={!!ev} />
                {ev && e.intent && (
                  <div className="rounded-xl border border-critical/30 bg-critical/[.06] p-3.5">
                    <div className="flex items-center gap-2 text-[13px] font-semibold text-critical">
                      <AlertTriangle size={15} /> {e.intent}
                    </div>
                    <p className="mt-1.5 text-[12px] leading-relaxed text-tx-2">
                      A change of beneficiary account from a look-alike of {e.claimedDomain}, with Reply-To diverted to {e.replyTo.split('@')[1] ?? e.replyTo}. Authentication passes only for the attacker's own domain.
                    </p>
                  </div>
                )}
                <div className="text-[12px] font-semibold text-tx-2">Key indicators</div>
                <div className="grid grid-cols-3 gap-2">
                  {(['spf', 'dkim', 'dmarc'] as const).map((k) => (
                    <div key={k} className="rounded-lg border border-line p-2">
                      <div className="text-[10.5px] uppercase text-tx-3">{k}</div>
                      <div className="text-[13px] font-semibold capitalize" style={{ color: AUTH_COLOR[e.auth[k]] }}>
                        {e.auth[k]}
                      </div>
                    </div>
                  ))}
                  <div className="col-span-1 rounded-lg border border-line p-2">
                    <div className="text-[10.5px] text-tx-3">Domain age</div>
                    <div className={cn('text-[13px] font-semibold', e.domainAgeDays != null && e.domainAgeDays < 30 ? 'text-critical' : 'text-tx-2')}>{e.domainAgeDays == null ? 'Unknown' : `${e.domainAgeDays} days`}</div>
                  </div>
                  <div className="col-span-2 rounded-lg border border-line p-2">
                    <div className="text-[10.5px] text-tx-3">Look-alike score</div>
                    <div className="text-[13px] font-semibold text-tx-2">{ev ? <span className="text-critical">{e.domainSimilarity.toFixed(2)} · vs {e.claimedDomain}</span> : 'Needs vendor list'}</div>
                  </div>
                </div>
                {bank && (
                  <div className="rounded-xl border border-violet/30 bg-violet/[.06] p-3 text-[12px]">
                    <div className="mb-1.5 flex items-center gap-2 font-semibold text-tx">
                      <Landmark size={14} className="text-violet" /> Extracted bank details
                    </div>
                    {bank.ben && <div className="flex justify-between gap-3"><span className="text-tx-3">Beneficiary</span><span className="text-right text-tx-2">{bank.ben}</span></div>}
                    {bank.acct && <div className="flex justify-between"><span className="text-tx-3">Account</span><span className="font-mono text-tx-2">{bank.acct}</span></div>}
                    {bank.ifsc && <div className="flex justify-between"><span className="text-tx-3">IFSC</span><span className="font-mono text-tx-2">{bank.ifsc}</span></div>}
                  </div>
                )}
                {ev && (
                  <div className="flex flex-wrap gap-1.5">
                    {['BEC / payment fraud', 'Vendor impersonation', 'Remittance change'].map((t) => (
                      <span key={t} className="rounded-full border border-violet/35 bg-violet/10 px-2.5 py-0.5 text-[11px] text-violet">
                        {t}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ) : tab === 'auth' ? (
              <div className="space-y-4">
                <AuthPills auth={e.auth} />
                {ev ? <DomainDiff claimed={e.claimedDomain} sender={e.senderDomain} similarity={e.domainSimilarity} age={e.domainAgeDays} /> : <p className="text-[12px] text-tx-3">Sender domain {e.senderDomain}. A look-alike comparison needs the organisation's vendor-domain list from the backend.</p>}
                {e.auth.spf === 'pass' && e.auth.dkim === 'pass' && e.auth.dmarc !== 'pass' && <p className="text-[11.5px] text-high">SPF and DKIM pass, but only prove the mail came from the sender's own domain. DMARC is {e.auth.dmarc}.</p>}
              </div>
            ) : tab === 'headers' ? (
              <div className="space-y-4">
                {e.hops.length ? <HopPath hops={e.hops} /> : <p className="text-[12px] text-tx-3">No Received headers present.</p>}
                <div className="grid grid-cols-[86px_1fr] gap-y-1 text-[11.5px]">
                  {[
                    ['From', e.from],
                    ['Reply-To', e.replyTo],
                    ['Return-Path', e.returnPath],
                    ['Date', formatDateTime(e.date)],
                  ].map(([k, v]) => (
                    <div key={k} className="contents">
                      <span className="text-tx-3">{k}</span>
                      <span className="break-all font-mono text-tx-2">{v}</span>
                    </div>
                  ))}
                </div>
              </div>
            ) : tab === 'urls' ? (
              <ul className="space-y-2">
                {(urls as (string | Entity)[]).map((u) =>
                  typeof u === 'string' ? (
                    <li key={u} className="rounded-lg border border-line p-2.5 font-mono text-[11.5px] text-tx-2">
                      {defang(u)}
                      <div className="mt-0.5 font-sans text-[10.5px] text-tx-3">Reputation lookup needs the threat-intel backend</div>
                    </li>
                  ) : (
                    <li key={u.id} className="flex items-center gap-2 rounded-lg border p-2.5" style={{ borderColor: `${REPUTATION_COLOR[u.reputation]}44` }}>
                      <Globe size={14} style={{ color: REPUTATION_COLOR[u.reputation] }} />
                      <span className="flex-1 font-mono text-[12px] text-tx">{u.display}</span>
                      <span className="text-[11px] capitalize" style={{ color: REPUTATION_COLOR[u.reputation] }}>
                        {u.reputation}
                      </span>
                    </li>
                  ),
                )}
                {urls.length === 0 && <li className="text-[12px] text-tx-3">No URLs or domains in the message body.</li>}
                {parsed && parsed.domains.length > 0 && <li className="pt-1 text-[11.5px] text-tx-3">Domains seen: {parsed.domains.join(', ')}</li>}
              </ul>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {ev
                  ? ents.map((x) => (
                      <span key={x.id} className="inline-flex h-7 items-center gap-1.5 rounded-lg border px-2 text-[11.5px] text-tx-2" style={{ borderColor: `${REPUTATION_COLOR[x.reputation]}44` }}>
                        <span className="size-1.5 rounded-full" style={{ background: ENTITY_COLOR[x.type] }} />
                        {x.display}
                      </span>
                    ))
                  : parsed &&
                    [...parsed.emails.map((x) => ['Address', x]), ...parsed.ips.map((x) => ['IP', x]), ...parsed.phones.map((x) => ['Phone', x])].map(([k, x]) => (
                      <span key={k + x} className="inline-flex h-7 items-center gap-1.5 rounded-lg border border-line px-2 text-[11.5px] text-tx-2">
                        <span className="text-tx-3">{k}</span> {x}
                      </span>
                    ))}
                <p className="w-full pt-2 text-[11px] text-tx-3">
                  <Building2 size={11} className="mr-1 inline" />
                  {ev ? 'Entities link this email to other evidence in the correlation graph.' : 'Extracted locally with pattern matching; named-entity recognition needs the backend.'}
                </p>
              </div>
            )}
          </div>
          {phase === 'done' && (
            <div className="border-t border-line p-3">
              <AddToInvestigation m="email" src={src} className="[&>button]:w-full" />
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
