/* ------------------------------------------------------------------ */
/* Evidence intake: turns an uploaded file into an event + entities.   */
/* Uploaded files are scored only by the backend. When it is missing   */
/* or fails, the result stays unscored — never a fabricated prediction.*/
/* ------------------------------------------------------------------ */
import { api, ApiError } from '@/services/api'
import { parseEmail } from './email-parse'
import type { EventSpec, ScenarioSpec } from './scenarios'
import type { DetectionResult, Entity, Modality } from './types'
import { descriptor, rememberUpload, type UploadedFile } from '@/lib/upload'
import { MOD_LABEL } from '@/lib/theme'

export interface IntakeResult {
  event: EventSpec
  entities: Entity[]
}

export async function intakeUpload(cid: string, m: Modality, u: UploadedFile, opts: { callerPhone?: string; contextIds?: string[]; suffix?: string } = {}): Promise<IntakeResult> {
  const P = (s: string) => `${cid}:${s}`
  const now = new Date().toISOString()
  const entities: Entity[] = []
  const addEnt = (id: string, type: Entity['type'], value: string, display: string, source: string) => {
    if (!entities.some((e) => e.id === id)) entities.push({ id, type, value, display, reputation: 'unknown', blacklisted: false, source, firstSeen: now, lastSeen: now })
    return id
  }
  let detection: DetectionResult
  try {
    detection = (await api.analyze(m, u.file)).result
  } catch (e) {
    detection = { modality: m, probability: null, status: 'failed', modelId: `${m}-detector`, modelVersion: 'n/a', origin: 'user-upload', indicators: [{ label: 'Backend error', value: e instanceof ApiError ? e.message : String(e), severity: 'critical' }], attributions: [] }
  }
  const id = P(`EV-${m[0].toUpperCase()}${opts.suffix ?? '1'}`)
  const ids = [...(opts.contextIds ?? [])]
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
  if (m === 'voice' && opts.callerPhone) ids.push(addEnt(P(`ph-${opts.callerPhone.replace(/\D/g, '')}`), 'phone', opts.callerPhone, opts.callerPhone, 'Analyst-entered caller ID'))
  rememberUpload(id, u)
  return {
    event: { id, modality: m, title: `${MOD_LABEL[m]} upload — ${u.name}`, timestamp: ts, channel: 'Analyst upload', entityIds: [...new Set(ids)], detection, email, artifact: { title: u.name, mime: m === 'email' ? 'message/rfc822' : u.mime, content, size: u.size } },
    entities,
  }
}

/** A minimal investigation spec for analyst-created cases. */
export function blankSpec(cid: string, name: string, events: EventSpec[], entities: Entity[], tx?: Partial<ScenarioSpec['transaction']> & { vendor?: string; attackType?: string }): ScenarioSpec {
  const have = [...new Set(events.map((e) => e.modality))]
  const missing = (['email', 'voice', 'document'] as Modality[]).filter((m) => !have.includes(m))
  const amount = tx?.assetValue ?? 250_000
  return {
    id: 'custom',
    campaignId: cid,
    title: name,
    short: 'Analyst-created investigation',
    context: 'User-supplied evidence',
    campaign: { name, attackType: tx?.attackType ?? 'Under review', organisation: '—', vendor: tx?.vendor || '—', assignee: 'Analyst', summary: `${events.length} artefact${events.length === 1 ? '' : 's'} · ${missing.length ? `missing ${missing.join(', ')}` : 'all modalities present'}` },
    transaction: { reference: tx?.reference || '—', amount, assetValue: amount, controlEffectiveness: tx?.controlEffectiveness ?? 0.1, criticality: tx?.criticality ?? 0.6, falsePositiveCost: 15_000, beneficiaryNovel: tx?.beneficiaryNovel ?? true, vendorHistory: 'Analyst-entered' },
    entities,
    events: [...events].sort((a, b) => (a.timestamp < b.timestamp ? -1 : 1)),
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
}
