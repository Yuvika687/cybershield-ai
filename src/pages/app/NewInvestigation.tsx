import { useState } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import { toast } from 'sonner'
import { ArrowLeft, ArrowRight, Check, CircleAlert, FlaskConical, Loader2, Rocket, ShieldQuestion } from 'lucide-react'
import { Badge, Button, Panel, PanelHeader } from '@/components/ui/primitives'
import { Slider, Switch } from '@/components/ui/controls'
import { Dropzone } from '@/components/ui/Dropzone'
import { ModalityIcon } from '@/components/ui/data'
import { useApp } from '@/store/app'
import { api, ApiError } from '@/services/api'
import { coordinatedSpec, type EventSpec, type ScenarioSpec } from '@/domain/scenarios'
import { parseEmail } from '@/domain/email-parse'
import { MODALITIES, type DetectionResult, type Entity, type Modality } from '@/domain/types'
import { descriptor, rememberUpload, type UploadedFile } from '@/lib/upload'
import { C, MOD_COLOR, MOD_LABEL } from '@/lib/theme'
import { cn, formatINR } from '@/lib/utils'
import { PageHero } from '@/components/ui/PageTabs'

const STEPS = ['Case details', 'Evidence', 'Review & launch']

interface Form {
  name: string
  attackType: string
  vendor: string
  reference: string
  amount: number
  ce: number
  criticality: number
  account: string
  callerPhone: string
  beneficiaryNovel: boolean
}

const mask = (s: string) => (s.length > 4 ? `A/C ••••${s.slice(-4)}` : s)

export default function NewInvestigation() {
  const nav = useNavigate()
  const create = useApp((s) => s.createInvestigation)
  const campaigns = useApp((s) => s.world.campaigns)
  const user = useApp((s) => s.user)
  const [step, setStep] = useState(0)
  const [form, setForm] = useState<Form>({ name: '', attackType: 'Suspected payment diversion', vendor: '', reference: '', amount: 250_000, ce: 0.1, criticality: 0.6, account: '', callerPhone: '', beneficiaryNovel: true })
  const prefill = (useLocation().state as { prefill?: Partial<Record<Modality, UploadedFile>> } | null)?.prefill
  const [files, setFiles] = useState<Record<Modality, UploadedFile | null>>({ email: prefill?.email ?? null, voice: prefill?.voice ?? null, document: prefill?.document ?? null })
  const [launching, setLaunching] = useState(false)
  const f = (p: Partial<Form>) => setForm({ ...form, ...p })
  const have = MODALITIES.filter((m) => files[m])
  const missing = MODALITIES.filter((m) => !files[m])
  const nextId = () => {
    const n = Object.keys(campaigns).filter((k) => k.startsWith('INV-')).length + 1
    return `INV-${String(n).padStart(3, '0')}`
  }

  const launch = async () => {
    setLaunching(true)
    const cid = nextId()
    const P = (s: string) => `${cid}:${s}`
    const now = new Date().toISOString()
    const entities: Entity[] = []
    const ctxIds: string[] = []
    const addEnt = (id: string, type: Entity['type'], value: string, display: string, source: string) => {
      if (!entities.some((e) => e.id === id)) entities.push({ id, type, value, display, reputation: 'unknown', blacklisted: false, source, firstSeen: now, lastSeen: now })
      return id
    }
    if (form.vendor) ctxIds.push(addEnt(P('org'), 'organisation', form.vendor, form.vendor, 'Analyst-entered case context'))
    if (form.account) ctxIds.push(addEnt(P('acct'), 'account', form.account, mask(form.account), 'Analyst-entered case context'))

    const events: EventSpec[] = []
    for (const m of have) {
      const u = files[m]!
      let detection: DetectionResult
      try {
        detection = (await api.analyze(m, u.file)).result
      } catch (e) {
        // never replace a failed live call with a fabricated prediction
        detection = { modality: m, probability: null, status: 'failed', modelId: `${m}-detector`, modelVersion: 'n/a', origin: 'user-upload', indicators: [{ label: 'Backend error', value: e instanceof ApiError ? e.message : String(e), severity: 'critical' }], attributions: [] }
      }
      const id = P(`EV-${m[0].toUpperCase()}1`)
      const ids = [...ctxIds]
      let ts = new Date(u.file.lastModified || Date.now()).toISOString()
      let email: EventSpec['email']
      let content = descriptor(u)
      if (m === 'email') {
        const raw = await u.file.text()
        content = raw
        const pe = parseEmail(raw)
        if (pe.date && !isNaN(Date.parse(pe.date))) ts = new Date(pe.date).toISOString()
        if (pe.fromDomain) ids.push(addEnt(P(`dom-${pe.fromDomain}`), 'domain', pe.fromDomain, pe.fromDomain, 'Parsed email header'))
        const reply = pe.replyTo?.match(/[^\s<>]+@[^\s<>]+/)?.[0]
        if (reply) ids.push(addEnt(P(`em-${reply}`), 'email_address', reply, reply, 'Parsed Reply-To header'))
        const ip = pe.hops.map((h) => h.ip).find((x) => x !== '—')
        if (ip) ids.push(addEnt(P(`ip-${ip}`), 'ip', ip, ip, 'Parsed Received header'))
        for (const ph of pe.phones.slice(0, 2)) ids.push(addEnt(P(`ph-${ph.replace(/\D/g, '')}`), 'phone', ph, ph, 'Extracted from email body'))
        const fromAddr = pe.from?.match(/[^\s<>"]+@[^\s<>"]+/)?.[0] ?? pe.from ?? ''
        email = {
          subject: pe.subject ?? '(no subject)', from: fromAddr, displayName: pe.from?.replace(/<.*>/, '').replace(/"/g, '').trim() ?? '', to: pe.get('To') ?? '', replyTo: pe.replyTo ?? '—', returnPath: pe.returnPath ?? '—', date: ts,
          claimedDomain: pe.fromDomain ?? '', senderDomain: pe.fromDomain ?? '', domainAgeDays: null, domainSimilarity: 1, auth: pe.auth,
          hops: pe.hops.map((h) => ({ ...h, tls: false, at: h.at && !isNaN(Date.parse(h.at)) ? new Date(h.at).toISOString() : ts })),
          body: pe.body, highlights: [], intent: 'Not classified — no model backend', attachments: [],
        }
      }
      if (m === 'voice' && form.callerPhone) ids.push(addEnt(P(`ph-${form.callerPhone.replace(/\D/g, '')}`), 'phone', form.callerPhone, form.callerPhone, 'Analyst-entered caller ID'))
      rememberUpload(id, u)
      events.push({ id, modality: m, title: `${MOD_LABEL[m]} upload — ${u.name}`, timestamp: ts, channel: 'Analyst upload', entityIds: [...new Set(ids)], detection, email, artifact: { title: u.name, mime: m === 'email' ? 'message/rfc822' : u.mime, content, size: u.size } })
    }
    events.sort((a, b) => (a.timestamp < b.timestamp ? -1 : 1))

    const spec: ScenarioSpec = {
      id: 'custom',
      campaignId: cid,
      title: form.name || `Investigation ${cid}`,
      short: 'Analyst-created investigation',
      context: 'User-supplied evidence',
      campaign: { name: form.name || `Investigation ${cid}`, attackType: form.attackType, organisation: 'Meridian Enterprises — Fictional', vendor: form.vendor || '—', assignee: user?.name ?? 'Unassigned', summary: `${have.length} uploaded artefact${have.length === 1 ? '' : 's'} · ${missing.length ? `missing ${missing.join(', ')}` : 'all modalities present'}` },
      transaction: { reference: form.reference || '—', amount: form.amount, assetValue: form.amount, controlEffectiveness: form.ce, criticality: form.criticality, falsePositiveCost: 15_000, beneficiaryNovel: form.beneficiaryNovel, vendorHistory: 'Analyst-entered' },
      entities,
      events,
      missing,
      hypotheses: [
        {
          id: 'h1',
          title: 'Unscored — analyst review required',
          confidence: 0,
          supporting: events.flatMap((e) => (e.email ? [{ text: `Email auth: SPF ${e.email.auth.spf} · DKIM ${e.email.auth.dkim} · DMARC ${e.email.auth.dmarc}` }] : [])),
          contradicting: [],
          missing: [...events.filter((e) => e.detection.probability == null).map((e) => `${MOD_LABEL[e.modality]} model score (${e.detection.status})`), ...missing.map((m) => `${MOD_LABEL[m]} evidence`)],
          checks: ['Connect the inference backend or review artefacts manually', 'Out-of-band verification with the vendor'],
        },
      ],
      closedAs: 'monitoring',
      origin: 'user-upload',
    }
    create(spec)
    setLaunching(false)
    toast.success(`${cid} created — evidence hashed, correlation running`)
    nav(`/graph/${cid}`)
  }

  const loadSpecimen = () => {
    const cid = nextId()
    create({ ...coordinatedSpec(cid), campaign: { ...coordinatedSpec(cid).campaign, name: `Specimen — ${coordinatedSpec(cid).campaign.name}` } })
    toast.success(`${cid} created from the sample case`)
    nav(`/graph/${cid}`)
  }

  return (
    <div className="mx-auto max-w-[980px]">
      <button onClick={() => nav('/investigations')} className="mb-3 inline-flex items-center gap-1.5 text-[12.5px] text-tx-3 hover:text-tx"><ArrowLeft size={14} /> Investigations</button>
      <PageHero className="mb-6" icon={Rocket} accent="#22d3ee" eyebrow={`Step ${step + 1} of ${STEPS.length}`} title="New investigation" sub="Add the evidence you have. Each file is SHA-256 hashed in your browser first, then scored and correlated." />
      <div className="mb-5 flex items-center gap-2">
        {STEPS.map((s, i) => (
          <div key={s} className="flex flex-1 items-center gap-2">
            <button onClick={() => i < step && setStep(i)} className={cn('flex items-center gap-2 text-[12.5px]', i <= step ? 'text-tx' : 'text-tx-3')}>
              <span className={cn('grid size-6 place-items-center rounded-full border text-[11px] font-semibold', i < step ? 'border-ok bg-ok/15 text-ok' : i === step ? 'border-cyan text-cyan' : 'border-line-strong')}>{i < step ? <Check size={12} /> : i + 1}</span>
              {s}
            </button>
            {i < STEPS.length - 1 && <div className={cn('h-px flex-1', i < step ? 'bg-ok' : 'bg-line')} />}
          </div>
        ))}
      </div>

      <AnimatePresence mode="wait">
        <motion.div key={step} initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -12 }} transition={{ duration: 0.18 }}>
          {step === 0 && (
            <Panel>
              <PanelHeader eyebrow="Step 1" title="Case and transaction context" />
              <div className="grid gap-4 p-5 sm:grid-cols-2">
                <Field label="Investigation name">
                  <input value={form.name} onChange={(e) => f({ name: e.target.value })} placeholder="e.g. Vendor bank change — Atlas Supplies" className="input" />
                </Field>
                <Field label="Suspected attack type">
                  <select value={form.attackType} onChange={(e) => f({ attackType: e.target.value })} className="input">
                    {['Suspected payment diversion', 'Business email compromise', 'Executive voice impersonation', 'Identity document fraud', 'Credential phishing', 'Unknown'].map((x) => (
                      <option key={x}>{x}</option>
                    ))}
                  </select>
                </Field>
                <Field label="Counterparty / vendor">
                  <input value={form.vendor} onChange={(e) => f({ vendor: e.target.value })} placeholder="Vendor name" className="input" />
                </Field>
                <Field label="Transaction reference">
                  <input value={form.reference} onChange={(e) => f({ reference: e.target.value })} placeholder="PAY-…" className="input font-mono" />
                </Field>
                <Field label="Exposure (₹)">
                  <input type="number" min={0} step={10000} value={form.amount} onChange={(e) => f({ amount: Math.max(0, +e.target.value) })} className="input num font-mono" />
                </Field>
                <Field label="Beneficiary account (stored masked in the UI)">
                  <input value={form.account} onChange={(e) => f({ account: e.target.value })} placeholder="Account number" className="input font-mono" autoComplete="off" />
                </Field>
                <Field label={`Control effectiveness · ${Math.round(form.ce * 100)}%`}>
                  <Slider value={form.ce} onChange={(v) => f({ ce: v })} color={C.ok} label="Control effectiveness" />
                </Field>
                <Field label={`Asset criticality · ${form.criticality.toFixed(2)}`}>
                  <Slider value={form.criticality} onChange={(v) => f({ criticality: v })} color={C.high} label="Asset criticality" />
                </Field>
                <label className="flex items-center justify-between rounded-lg border border-line px-3 py-2.5 sm:col-span-2">
                  <span className="text-[12.5px] text-tx-2">Beneficiary is new / recently changed</span>
                  <Switch checked={form.beneficiaryNovel} onChange={(v) => f({ beneficiaryNovel: v })} label="Beneficiary novel" />
                </label>
              </div>
            </Panel>
          )}

          {step === 1 && (
            <Panel>
              <PanelHeader eyebrow="Step 2" title="Evidence" actions={<Button size="xs" variant="ghost" icon={<FlaskConical size={12} />} onClick={loadSpecimen}>Try a sample case instead</Button>} />
              <div className="grid gap-4 p-5 md:grid-cols-3">
                {MODALITIES.map((m) => (
                  <div key={m}>
                    <div className="mb-2 flex items-center gap-2 text-[12.5px] font-medium">
                      <ModalityIcon m={m} size={13} /> {MOD_LABEL[m]}
                      <span className="ml-auto text-[10.5px] font-normal text-tx-3">optional</span>
                    </div>
                    <Dropzone m={m} value={files[m]} onChange={(u) => setFiles({ ...files, [m]: u })} />
                    {m === 'voice' && files.voice && (
                      <input value={form.callerPhone} onChange={(e) => f({ callerPhone: e.target.value })} placeholder="Caller ID (optional)" className="input mt-2 font-mono" />
                    )}
                  </div>
                ))}
              </div>
              <div className="mx-5 mb-5 flex gap-2.5 rounded-lg border border-info/30 bg-info/[.05] p-3 text-[11.5px] leading-relaxed text-tx-2">
                <ShieldQuestion size={15} className="mt-0.5 shrink-0 text-info" />
                <span>
                  Files stay in browser memory for this session only. {api.mode === 'demo' ? 'No inference backend is connected, so uploads will be hashed, parsed and correlated but not scored — CyberShield never invents a forensic result.' : 'Files are sent to the configured CyberShield backend for scoring.'}
                </span>
              </div>
            </Panel>
          )}

          {step === 2 && (
            <Panel>
              <PanelHeader eyebrow="Step 3" title="Review" />
              <div className="grid gap-5 p-5 md:grid-cols-2">
                <div>
                  <div className="eyebrow mb-2 text-[9.5px]">Evidence coverage</div>
                  <div className="space-y-2">
                    {MODALITIES.map((m) => (
                      <div key={m} className={cn('flex items-center gap-3 rounded-lg border px-3 py-2.5', files[m] ? 'border-line' : 'border-dashed border-line-strong')}>
                        <ModalityIcon m={m} size={14} className={files[m] ? '' : 'opacity-40'} />
                        <span className={cn('flex-1 text-[12.5px]', !files[m] && 'text-tx-3')}>{files[m]?.name ?? `No ${MOD_LABEL[m].toLowerCase()} evidence`}</span>
                        {files[m] ? <Badge color={MOD_COLOR[m]}>{api.mode === 'demo' ? 'will be unscored' : 'will be scored'}</Badge> : <Badge color={C.warn}>missing</Badge>}
                      </div>
                    ))}
                  </div>
                  {missing.length > 0 && have.length > 0 && <p className="mt-2 text-[11.5px] text-tx-3">Missing modalities are excluded from fusion — never imputed.</p>}
                </div>
                <div>
                  <div className="eyebrow mb-2 text-[9.5px]">Context</div>
                  <dl className="space-y-1.5 text-[12.5px]">
                    {[
                      ['Name', form.name || `Investigation ${nextId()}`],
                      ['Attack type', form.attackType],
                      ['Vendor', form.vendor || '—'],
                      ['Exposure', formatINR(form.amount)],
                      ['Control effectiveness', `${Math.round(form.ce * 100)}%`],
                      ['Beneficiary', form.account ? mask(form.account) : '—'],
                    ].map(([k, v]) => (
                      <div key={k} className="flex justify-between gap-3">
                        <dt className="text-tx-3">{k}</dt>
                        <dd className="text-right text-tx-2">{v}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
              </div>
              {!have.length && (
                <div className="mx-5 mb-5 flex items-center gap-2 text-[12px] text-warn">
                  <CircleAlert size={14} /> Add at least one artefact, or try a sample case.
                </div>
              )}
            </Panel>
          )}
        </motion.div>
      </AnimatePresence>

      <div className="mt-4 flex items-center justify-between">
        <Button variant="ghost" icon={<ArrowLeft size={14} />} disabled={step === 0} onClick={() => setStep(step - 1)}>
          Back
        </Button>
        {step < 2 ? (
          <Button variant="primary" iconRight={<ArrowRight size={14} />} onClick={() => setStep(step + 1)}>
            Continue
          </Button>
        ) : (
          <Button variant="primary" icon={launching ? <Loader2 size={14} className="animate-spin" /> : <Rocket size={14} />} disabled={!have.length || launching} onClick={launch}>
            Launch investigation
          </Button>
        )}
      </div>
    </div>
  )
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[11.5px] text-tx-3">{label}</span>
      {children}
    </label>
  )
}
