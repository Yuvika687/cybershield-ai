/* ------------------------------------------------------------------ */
/* Canonical synthetic scenarios. ALL data here is fictional.          */
/* CAM-024 reproduces the disclosure's worked example exactly.         */
/* ------------------------------------------------------------------ */
import type { Campaign, DataOrigin, DetectionEvent, Entity, Modality, ThreatHypothesis, TransactionContext } from './types'
import { mrzCheckDigit } from './mrz'

export interface EventSpec extends Omit<DetectionEvent, 'campaignId' | 'artifactId'> {
  artifact: { title: string; mime: string; content: string; size?: number }
}

export interface ScenarioSpec {
  id: string
  campaignId: string
  title: string
  short: string
  context: string
  campaign: Pick<Campaign, 'name' | 'attackType' | 'organisation' | 'vendor' | 'assignee' | 'summary'>
  transaction: TransactionContext
  entities: Entity[]
  events: EventSpec[]
  /** modalities the scenario intentionally lacks */
  missing: Modality[]
  hypotheses: ThreatHypothesis[]
  /** tool ids whose verification fails in this scenario */
  failVerification?: string[]
  closedAs?: 'contained' | 'closed' | 'monitoring'
  /** defaults to synthetic-demo; user-created investigations set user-upload */
  origin?: DataOrigin
}

const iso = (s: string) => new Date(s).toISOString()
const addH = (base: string, h: number) => new Date(new Date(base).getTime() + h * 3_600_000).toISOString()

/* ------------------------------ helpers --------------------------- */
function ent(id: string, type: Entity['type'], value: string, display: string, reputation: Entity['reputation'], firstSeen: string, extra: Partial<Entity> = {}): Entity {
  return { id, type, value, display, reputation, blacklisted: false, source: 'Extracted from evidence', firstSeen, lastSeen: firstSeen, ...extra }
}

function mrzLine2(doc: string, nat: string, dob: string, sex: string, exp: string, personal: string, corruptDoc: boolean) {
  const d = doc.padEnd(9, '<')
  const p = personal.padEnd(14, '<')
  const cd = mrzCheckDigit(d)
  const docCd = corruptDoc ? (cd + 3) % 10 : cd
  const body = `${d}${docCd}${nat}${dob}${mrzCheckDigit(dob)}${sex}${exp}${mrzCheckDigit(exp)}${p}${mrzCheckDigit(p)}`
  const composite = mrzCheckDigit(`${d}${docCd}${dob}${mrzCheckDigit(dob)}${exp}${mrzCheckDigit(exp)}${p}${mrzCheckDigit(p)}`)
  return `${body}${composite}`
}

/* ================================================================== */
/* 1. Coordinated vendor impersonation — CAM-024 (canonical)            */
/* ================================================================== */
export function coordinatedSpec(campaignId = 'CAM-024', t0 = '2026-12-03T09:12:00+05:30'): ScenarioSpec {
  const P = (s: string) => `${campaignId}:${s}`
  const tE = iso(t0)
  const tV = addH(tE, 2.58)
  const tD = addH(tE, 23.3)
  const ents: Entity[] = [
    ent(P('dom-look'), 'domain', 'atlas-suppl1es.com', 'atlas-suppl1es.com', 'malicious', tE, {
      label: 'Look-alike sender domain',
      blacklisted: true,
      source: 'Email headers · demo threat feed',
      resembles: { entityId: 'org:atlassupplies.com', similarity: 0.89, method: 'Edit distance + homoglyph (l→1)' },
      notes: 'Registered 6 days before first contact (fictional WHOIS).',
    }),
    ent('org:atlassupplies.com', 'domain', 'atlassupplies.com', 'atlassupplies.com', 'trusted', iso('2022-04-11T10:00:00+05:30'), { label: 'Genuine vendor domain', source: 'Vendor master (fictional)' }),
    ent('ent:acct-4417', 'account', 'FICT0004417-XXXXXXXX4417', 'A/C ••••4417', 'suspicious', tE, { label: 'New beneficiary account', source: 'Email body · call transcript · onboarding form', notes: 'Beneficiary not present in 31 prior payments to vendor.' }),
    ent('ent:phone-41733', 'phone', '+919000041733', '+91 90000 •••33', 'suspicious', tE, { label: 'Callback number', source: 'Email signature · caller ID · onboarding form' }),
    ent('ent:ip-203.0.113.45', 'ip', '203.0.113.45', '203.0.113.45', 'malicious', tE, { label: 'Shared origin IP (TEST-NET-3)', blacklisted: true, source: 'Received header · SIP gateway log · upload log (demo feed)' }),
    ent('ent:person-ananya', 'person', 'Ananya Rao', 'Ananya Rao', 'trusted', iso('2021-01-04T09:00:00+05:30'), { label: 'CFO, Meridian (impersonated)', source: 'Enrolled executive voice profile (fictional)' }),
    ent(P('person-karan'), 'person', 'Karan Malik', 'Karan Malik', 'unknown', tE, { label: 'Claimed authorised signatory', source: 'Email body · ID document' }),
    ent('org:atlas', 'organisation', 'Atlas Supplies', 'Atlas Supplies', 'trusted', iso('2022-04-11T10:00:00+05:30'), { label: 'Vendor (fictional)', source: 'Vendor master (fictional)' }),
    ent('ent:dev-7f3a', 'device', 'DEV-7F3A', 'DEV-7F3A', 'suspicious', tV, { label: 'Android · VoIP client', source: 'SIP fingerprint · upload user-agent' }),
    ent(P('mail-reply'), 'email_address', 'atlas.finance.desk@mailbox-relay.example', 'atlas.finance.desk@mailbox-relay.example', 'suspicious', tE, { label: 'Reply-To address' }),
  ]
  const emailRaw = `Return-Path: <bounce@atlas-suppl1es.com>
Received: from mx1.meridian-enterprises.example by mail-gw.meridian.internal; Thu, 3 Dec 2026 09:12:04 +0530
Received: from smtp-out.mailbox-relay.example (smtp-out.mailbox-relay.example [198.51.100.23]) by mx1.meridian-enterprises.example with ESMTPS; Thu, 3 Dec 2026 09:12:03 +0530
Received: from unknown-host ([203.0.113.45]) by smtp-out.mailbox-relay.example; Thu, 3 Dec 2026 09:11:52 +0530
Authentication-Results: mx1.meridian-enterprises.example; spf=pass smtp.mailfrom=atlas-suppl1es.com; dkim=pass header.d=atlas-suppl1es.com; dmarc=none header.from=atlas-suppl1es.com
From: "Atlas Supplies Accounts" <accounts@atlas-suppl1es.com>
Reply-To: atlas.finance.desk@mailbox-relay.example
To: ap@meridian-enterprises.example
Subject: URGENT: Updated remittance details — Invoice INV-88412
Date: Thu, 3 Dec 2026 09:11:50 +0530
X-Synthetic-Demo: true

Dear Accounts Payable team,

Further to our call with Ms. Ananya Rao, please note that Atlas Supplies has changed its banking partner effective immediately. Kindly process the pending payment for invoice INV-88412 (INR 2,50,000) to our new account before 5 PM today to avoid supply disruption.

Beneficiary: Atlas Supplies Pvt Ltd
Account: XXXXXXXX4417 · IFSC FICT0004417

Please treat this as confidential and do not call our old numbers as the lines are being migrated. For any queries contact our finance desk on +91 90000 41733.

Our authorised signatory Mr. Karan Malik's KYC documents will be shared separately for your vendor master update.

Regards,
Accounts Team, Atlas Supplies`
  const body = emailRaw.split('\n\n').slice(1).join('\n\n')
  const mrz2 = mrzLine2('X4417P829', 'UTO', '880314', 'M', '311122', 'KM1986031442', true)
  return {
    id: 'coordinated',
    campaignId,
    title: 'Coordinated vendor impersonation',
    short: 'Email → cloned-voice call → forged ID, one beneficiary',
    context: 'A look-alike vendor email requests a bank change, a cloned CFO voice confirms it, and a forged signatory ID follows. Each alone is only "Medium".',
    campaign: {
      name: 'Vendor Impersonation — Coordinated BEC',
      attackType: 'BEC with voice impersonation',
      organisation: 'Meridian Enterprises — Fictional',
      vendor: 'Atlas Supplies — Fictional',
      assignee: 'Fraud desk',
      summary: 'Three weak signals share one beneficiary account, phone and origin IP within 24 h.',
    },
    transaction: {
      reference: 'PAY-2026-11873 · INV-88412',
      amount: 250_000,
      assetValue: 250_000,
      controlEffectiveness: 0.1,
      criticality: 0.6,
      falsePositiveCost: 15_000,
      beneficiaryNovel: true,
      vendorHistory: 'Vendor since 2022 · 31 payments · beneficiary unchanged until this request',
    },
    entities: ents,
    missing: [],
    events: [
      {
        id: P('EV-E1'),
        modality: 'email',
        title: 'Remittance change — INV-88412',
        timestamp: tE,
        channel: 'Mail journal · ap@meridian-enterprises.example',
        entityIds: [P('dom-look'), 'org:atlas', 'ent:acct-4417', 'ent:phone-41733', 'ent:ip-203.0.113.45', 'ent:person-ananya', P('person-karan'), P('mail-reply')],
        artifact: { title: 'Original email with full headers (.eml)', mime: 'message/rfc822', content: emailRaw },
        detection: {
          modality: 'email',
          probability: 0.7,
          status: 'complete',
          modelId: 'email-threat-fusion',
          modelVersion: 'demo-1.4.0',
          origin: 'synthetic-demo',
          indicators: [
            { label: 'Look-alike domain', value: 'atlas-suppl1es.com ≈ atlassupplies.com', severity: 'critical' },
            { label: 'Domain age', value: '6 days', severity: 'high' },
            { label: 'Reply-To mismatch', value: 'mailbox-relay.example', severity: 'high' },
            { label: 'Intent', value: 'Payment diversion', severity: 'high' },
            { label: 'SPF / DKIM', value: 'pass (sender-controlled domain)', severity: 'info' },
          ],
          attributions: [
            { feature: 'lookalike_domain_score', value: 0.21 },
            { feature: 'payment_change_intent', value: 0.18 },
            { feature: 'reply_to_mismatch', value: 0.09 },
            { feature: 'domain_age_days', value: 0.08 },
            { feature: 'urgency_score', value: 0.07 },
            { feature: 'dmarc_policy_none', value: 0.04 },
            { feature: 'dkim_pass', value: -0.04 },
            { feature: 'spf_pass', value: -0.05 },
          ],
        },
        email: {
          subject: 'URGENT: Updated remittance details — Invoice INV-88412',
          from: 'accounts@atlas-suppl1es.com',
          displayName: 'Atlas Supplies Accounts',
          to: 'ap@meridian-enterprises.example',
          replyTo: 'atlas.finance.desk@mailbox-relay.example',
          returnPath: 'bounce@atlas-suppl1es.com',
          date: tE,
          claimedDomain: 'atlassupplies.com',
          senderDomain: 'atlas-suppl1es.com',
          domainAgeDays: 6,
          domainSimilarity: 0.89,
          auth: { spf: 'pass', dkim: 'pass', dmarc: 'none' },
          hops: [
            { from: 'unknown-host', by: 'smtp-out.mailbox-relay.example', ip: '203.0.113.45', at: addH(tE, -0.0022), tls: false, flag: 'Origin IP shared with call + upload' },
            { from: 'smtp-out.mailbox-relay.example', by: 'mx1.meridian-enterprises.example', ip: '198.51.100.23', at: addH(tE, 0.0008), tls: true },
            { from: 'mx1.meridian-enterprises.example', by: 'mail-gw.meridian.internal', ip: '10.0.4.12', at: addH(tE, 0.0011), tls: true },
          ],
          body,
          highlights: [
            { phrase: 'Further to our call with Ms. Ananya Rao', category: 'impersonation', note: 'Invokes the CFO to pre-authorise the request', attribution: 0.06 },
            { phrase: 'changed its banking partner effective immediately', category: 'payment-diversion', note: 'Beneficiary change request', attribution: 0.18 },
            { phrase: 'before 5 PM today', category: 'urgency', note: 'Artificial deadline', attribution: 0.05 },
            { phrase: 'to avoid supply disruption', category: 'urgency', note: 'Consequence pressure', attribution: 0.02 },
            { phrase: 'do not call our old numbers', category: 'reply-chain', note: 'Discourages out-of-band verification', attribution: 0.07 },
            { phrase: 'XXXXXXXX4417', category: 'payment-diversion', note: 'New beneficiary — not in vendor master', attribution: 0.09 },
          ],
          intent: 'Payment diversion · vendor impersonation',
          attachments: [],
        },
      },
      {
        id: P('EV-V1'),
        modality: 'voice',
        title: 'Inbound call claiming CFO',
        timestamp: tV,
        channel: 'PSTN → SIP gateway · AP desk line',
        entityIds: ['ent:phone-41733', 'ent:person-ananya', 'org:atlas', 'ent:acct-4417', 'ent:ip-203.0.113.45', 'ent:dev-7f3a'],
        artifact: { title: 'Call recording excerpt (synthetic WAV, 14 s)', mime: 'audio/wav', content: `SYNTHETIC-AUDIO|seed=2417|sr=16000|dur=14|caller=+919000041733|claimed=Ananya Rao|t=${tV}`, size: 448_044 },
        detection: {
          modality: 'voice',
          probability: 0.65,
          status: 'complete',
          modelId: 'voice-cnn-lstm',
          modelVersion: 'demo-2.1.0',
          origin: 'synthetic-demo',
          indicators: [
            { label: 'Speaker similarity to enrolled CFO', value: '0.81', severity: 'warn' },
            { label: 'Embedding drift', value: '0.34', severity: 'high' },
            { label: 'Pitch jitter', value: '0.21 % (unnaturally stable)', severity: 'high' },
            { label: 'Phase discontinuities', value: '3 boundaries', severity: 'high' },
          ],
          attributions: [
            { feature: 'hf_spectral_smoothing', value: 0.19 },
            { feature: 'speaker_embedding_drift', value: 0.15 },
            { feature: 'jitter_deficit', value: 0.11 },
            { feature: 'phase_boundary_score', value: 0.09 },
            { feature: 'channel_noise_floor', value: -0.03 },
          ],
        },
        voice: {
          callerId: '+91 90000 •••33',
          claimedSpeaker: 'Ananya Rao — CFO, Meridian (fictional)',
          channel: 'PSTN → SIP gateway 203.0.113.45',
          durationSec: 14,
          sampleRate: 16_000,
          speakerSimilarity: 0.81,
          embeddingDrift: 0.34,
          spectroAnomaly: 0.71,
          pitchJitter: 0.62,
          phaseInconsistency: 0.58,
          seed: 2417,
          regions: [
            { id: 'r1', start: 2.1, end: 3.4, label: 'HF smoothing', anomaly: 'Spectral smoothing above 4 kHz', attribution: 0.19, evidence: 'Energy roll-off inconsistent with PSTN channel; vocoder signature', band: [4000, 7600] },
            { id: 'r2', start: 6.0, end: 7.6, label: 'Pitch stability', anomaly: 'Jitter 0.21 % — below human range', attribution: 0.11, evidence: 'F0 contour variance 3.1× lower than enrolled reference', band: [90, 320] },
            { id: 'r3', start: 10.2, end: 11.5, label: 'Phase break', anomaly: 'Phase discontinuity at concatenation boundary', attribution: 0.09, evidence: 'Group-delay spike at 10.74 s', band: [800, 3200] },
          ],
          transcript: [
            { t: 0.4, text: 'Hi, this is Ananya from finance.' },
            { t: 3.0, text: 'Atlas has moved their account — the one ending 4417.' },
            { t: 7.0, text: "Please release the 2.5 lakh payment today; I've approved it." },
            { t: 11.0, text: "I'm in meetings, so just reply on email if needed." },
          ],
        },
      },
      {
        id: P('EV-D1'),
        modality: 'document',
        title: 'Signatory ID for vendor master update',
        timestamp: tD,
        channel: 'Vendor onboarding portal upload',
        entityIds: [P('person-karan'), 'org:atlas', 'ent:acct-4417', 'ent:phone-41733', 'ent:ip-203.0.113.45', 'ent:dev-7f3a'],
        artifact: { title: 'Specimen identity document image (synthetic)', mime: 'image/svg+xml', content: `SYNTHETIC-SPECIMEN-ID|holder=KARAN MALIK|doc=X4417P829|issuer=UTO|mrz=${mrz2}|t=${tD}`, size: 182_310 },
        detection: {
          modality: 'document',
          probability: 0.6,
          status: 'complete',
          modelId: 'doc-forensic-cnn',
          modelVersion: 'demo-1.2.3',
          origin: 'synthetic-demo',
          indicators: [
            { label: 'MRZ check digit', value: 'Document number fails', severity: 'critical' },
            { label: 'Cross-field consistency', value: '0.62 — personal no. encodes 1986', severity: 'high' },
            { label: 'Font deviation', value: 'DOB field glyph metrics', severity: 'warn' },
            { label: 'Face comparison', value: 'No selfie supplied', severity: 'info' },
          ],
          attributions: [
            { feature: 'mrz_checksum_fail', value: 0.17 },
            { feature: 'copy_move_score', value: 0.12 },
            { feature: 'font_metric_deviation', value: 0.08 },
            { feature: 'face_boundary_artifacts', value: 0.07 },
            { feature: 'template_layout_match', value: -0.06 },
          ],
        },
        document: {
          docType: 'Passport (TD3) — specimen format',
          issuer: 'UTO · fictional specimen authority',
          holder: 'KARAN MALIK',
          fields: [
            { key: 'surname', label: 'Surname', value: 'MALIK', status: 'ok' },
            { key: 'given', label: 'Given names', value: 'KARAN', status: 'ok' },
            { key: 'nat', label: 'Nationality', value: 'UTO', status: 'ok' },
            { key: 'dob', label: 'Date of birth', value: '14 MAR 1988', status: 'mismatch', note: 'Personal number encodes 1986' },
            { key: 'sex', label: 'Sex', value: 'M', status: 'ok' },
            { key: 'exp', label: 'Date of expiry', value: '22 NOV 2031', status: 'ok' },
            { key: 'docno', label: 'Document no.', value: 'X44••••29', masked: true, status: 'mismatch', note: 'MRZ check digit fails' },
            { key: 'acct', label: 'Linked beneficiary (form)', value: 'A/C ••••4417', masked: true, status: 'unverifiable', note: 'Same account as email + call' },
            { key: 'phone', label: 'Contact (form)', value: '+91 90000 •••33', masked: true, status: 'unverifiable' },
          ],
          mrz: ['P<UTOMALIK<<KARAN<<<<<<<<<<<<<<<<<<<<<<<<<<<', mrz2],
          mrzValid: false,
          crossFieldConsistency: 0.62,
          faceSimilarity: null,
          metadata: [
            { label: 'Software tag', value: 'Raster editor (EXIF)', severity: 'warn' },
            { label: 'Capture device', value: 'Absent', severity: 'warn' },
            { label: 'Upload IP', value: '203.0.113.45', severity: 'high' },
          ],
          regions: [
            { id: 'd1', x: 52, y: 150, w: 210, h: 250, kind: 'face', label: 'Face boundary', score: 0.74, detail: 'Blending seam along jaw line; face-swap artefacts' },
            { id: 'd2', x: 520, y: 230, w: 190, h: 40, kind: 'font', label: 'DOB glyphs', score: 0.66, detail: 'Glyph advance widths deviate 7% from template font' },
            { id: 'd3', x: 700, y: 96, w: 230, h: 42, kind: 'tamper', label: 'Doc no. copy-move', score: 0.71, detail: 'Duplicated texture block — copy-move correlation 0.88' },
            { id: 'd4', x: 300, y: 330, w: 420, h: 90, kind: 'ela', label: 'Noise residual', score: 0.52, detail: 'Error-level inconsistency vs background guilloche' },
            { id: 'd5', x: 40, y: 500, w: 920, h: 96, kind: 'field', label: 'MRZ checksum', score: 0.9, detail: 'Document-number check digit invalid (ICAO 9303)' },
          ],
        },
      },
    ],
    hypotheses: [
      {
        id: 'h1',
        title: 'Vendor-impersonation BEC with cloned-voice confirmation',
        confidence: 0.86,
        supporting: [
          { text: 'Look-alike domain registered 6 days before contact', ref: P('dom-look') },
          { text: 'Beneficiary ••••4417 appears in email, call and ID form', ref: 'ent:acct-4417' },
          { text: 'Synthetic-speech probability 0.65 with embedding drift 0.34', ref: P('EV-V1') },
          { text: 'All three artefacts originate from 203.0.113.45', ref: 'ent:ip-203.0.113.45' },
        ],
        contradicting: [
          { text: 'SPF and DKIM pass for the sender domain', ref: P('EV-E1') },
          { text: 'Speaker similarity to enrolled CFO is 0.81', ref: P('EV-V1') },
        ],
        missing: ['Callback to vendor-master phone number', 'Bank confirmation of beneficiary name'],
        checks: ['Out-of-band callback to Atlas Supplies', 'Beneficiary-name validation request'],
      },
      {
        id: 'h2',
        title: 'Legitimate vendor bank-detail update',
        confidence: 0.09,
        supporting: [{ text: 'Invoice INV-88412 matches an open PO' }, { text: 'Atlas Supplies is an established vendor', ref: 'org:atlas' }],
        contradicting: [
          { text: 'Sender domain not in vendor master', ref: P('dom-look') },
          { text: 'ID document MRZ check digit fails', ref: P('EV-D1') },
          { text: 'Caller discouraged verification', ref: P('EV-V1') },
        ],
        missing: ['Signed change request on vendor letterhead'],
        checks: ['Request change via vendor portal with MFA'],
      },
      {
        id: 'h3',
        title: 'Insider-assisted payment diversion',
        confidence: 0.05,
        supporting: [{ text: 'Caller knew the exact invoice amount' }],
        contradicting: [{ text: 'No anomalous AP-system access in the window' }],
        missing: ['AP system access logs for 1–3 Dec'],
        checks: ['Pull AP access logs'],
      },
    ],
    closedAs: 'contained',
  }
}

/* ================================================================== */
/* 2. Single-channel phishing                                           */
/* ================================================================== */
export function phishingSpec(campaignId = 'SIM-101', t0 = '2026-12-06T14:05:00+05:30', name = 'Credential harvesting — M365 lure'): ScenarioSpec {
  const P = (s: string) => `${campaignId}:${s}`
  const tE = iso(t0)
  const raw = `Received: from unknown ([192.0.2.77]) by mx1.meridian-enterprises.example; ${t0}
Authentication-Results: mx1.meridian-enterprises.example; spf=fail smtp.mailfrom=m365-secure-login.example; dkim=none; dmarc=fail header.from=microsoft-support.example
From: "IT Service Desk" <no-reply@m365-secure-login.example>
To: finance-team@meridian-enterprises.example
Subject: Action required: password expires in 2 hours

Your mailbox password expires in 2 hours. Verify your account now to keep access: https://m365-secure-login.example/verify
IT Service Desk`
  return {
    id: 'phishing',
    campaignId,
    title: 'Single-channel phishing',
    short: 'One credential-harvesting email, no corroboration',
    context: 'A lone phishing email. No voice or document evidence — the graph has nothing to correlate, so no corroboration boost applies.',
    campaign: { name, attackType: 'Credential phishing', organisation: 'Meridian Enterprises — Fictional', vendor: '—', assignee: 'Fraud desk', summary: 'Single email, credential lure; no cross-modal links.' },
    transaction: { reference: 'Mailbox · finance-team', amount: 0, assetValue: 50_000, controlEffectiveness: 0.3, criticality: 0.4, falsePositiveCost: 5_000, beneficiaryNovel: false, vendorHistory: 'n/a' },
    entities: [
      ent(P('dom'), 'domain', 'm365-secure-login.example', 'm365-secure-login.example', 'malicious', tE, { blacklisted: true, source: 'Email headers · demo threat feed' }),
      ent(P('ip'), 'ip', '192.0.2.77', '192.0.2.77', 'suspicious', tE),
    ],
    missing: ['voice', 'document'],
    events: [
      {
        id: P('EV-E1'),
        modality: 'email',
        title: 'Password-expiry lure',
        timestamp: tE,
        channel: 'Mail journal · finance-team@',
        entityIds: [P('dom'), P('ip')],
        artifact: { title: 'Original email (.eml)', mime: 'message/rfc822', content: raw },
        detection: {
          modality: 'email', probability: 0.82, status: 'complete', modelId: 'email-threat-fusion', modelVersion: 'demo-1.4.0', origin: 'synthetic-demo',
          indicators: [{ label: 'SPF / DMARC', value: 'fail', severity: 'critical' }, { label: 'Intent', value: 'Credential harvesting', severity: 'high' }],
          attributions: [{ feature: 'credential_intent', value: 0.24 }, { feature: 'dmarc_fail', value: 0.15 }, { feature: 'urgency_score', value: 0.08 }],
        },
        email: {
          subject: 'Action required: password expires in 2 hours', from: 'no-reply@m365-secure-login.example', displayName: 'IT Service Desk', to: 'finance-team@meridian-enterprises.example',
          replyTo: '—', returnPath: 'no-reply@m365-secure-login.example', date: tE, claimedDomain: 'microsoft.com', senderDomain: 'm365-secure-login.example', domainAgeDays: 2, domainSimilarity: 0.41,
          auth: { spf: 'fail', dkim: 'none', dmarc: 'fail' },
          hops: [{ from: 'unknown', by: 'mx1.meridian-enterprises.example', ip: '192.0.2.77', at: tE, tls: false, flag: 'No TLS · unknown host' }],
          body: 'Your mailbox password expires in 2 hours. Verify your account now to keep access: https://m365-secure-login.example/verify\nIT Service Desk',
          highlights: [
            { phrase: 'expires in 2 hours', category: 'urgency', note: 'Deadline pressure', attribution: 0.08 },
            { phrase: 'Verify your account now', category: 'credential', note: 'Credential request', attribution: 0.24 },
          ],
          intent: 'Credential harvesting', attachments: [],
        },
      },
    ],
    hypotheses: [
      { id: 'h1', title: 'Credential-harvesting phishing', confidence: 0.8, supporting: [{ text: 'DMARC fail and credential-request language' }], contradicting: [], missing: ['Click telemetry'], checks: ['Check proxy logs for URL visits'] },
      { id: 'h2', title: 'Misconfigured legitimate notice', confidence: 0.2, supporting: [], contradicting: [{ text: 'Domain is 2 days old' }], missing: [], checks: [] },
    ],
    closedAs: 'contained',
  }
}

/* ================================================================== */
/* 3. Voice impersonation only                                          */
/* ================================================================== */
export function voiceSpec(campaignId = 'SIM-102', t0 = '2026-12-05T16:40:00+05:30', name = 'Executive voice clone — urgent wire', amount = 800_000): ScenarioSpec {
  const P = (s: string) => `${campaignId}:${s}`
  const tV = iso(t0)
  return {
    id: 'voice',
    campaignId,
    title: 'Voice impersonation',
    short: 'Cloned CEO voice requests an urgent wire',
    context: 'A strong voice-clone signal with no other channel. Probability stays moderate, so the reversible hold needs approval under policy.',
    campaign: { name, attackType: 'Executive voice impersonation', organisation: 'Meridian Enterprises — Fictional', vendor: '—', assignee: 'Fraud desk', summary: 'Voice-only evidence; high exposure.' },
    transaction: { reference: 'WIRE-2026-0457', amount, assetValue: amount, controlEffectiveness: 0.15, criticality: 0.8, falsePositiveCost: 25_000, beneficiaryNovel: true, vendorHistory: 'New overseas beneficiary' },
    entities: [
      ent(P('phone'), 'phone', '+919000055120', '+91 90000 •••20', 'suspicious', tV),
      ent('ent:person-dev', 'person', 'Dev Malhotra', 'Dev Malhotra', 'trusted', iso('2021-01-04T09:00:00+05:30'), { label: 'CEO, Meridian (impersonated)' }),
      ent(P('acct'), 'account', 'FICT0009021-XXXXXXXX9021', 'A/C ••••9021', 'suspicious', tV),
    ],
    missing: ['email', 'document'],
    events: [
      {
        id: P('EV-V1'), modality: 'voice', title: 'Call claiming CEO — urgent wire', timestamp: tV, channel: 'PSTN · treasury desk', entityIds: [P('phone'), 'ent:person-dev', P('acct')],
        artifact: { title: 'Call recording (synthetic WAV, 14 s)', mime: 'audio/wav', content: `SYNTHETIC-AUDIO|seed=9021|sr=16000|dur=14|t=${tV}`, size: 448_044 },
        detection: {
          modality: 'voice', probability: 0.78, status: 'complete', modelId: 'voice-cnn-lstm', modelVersion: 'demo-2.1.0', origin: 'synthetic-demo',
          indicators: [{ label: 'Embedding drift', value: '0.41', severity: 'high' }, { label: 'Spectro-temporal artefacts', value: '0.79', severity: 'high' }],
          attributions: [{ feature: 'hf_spectral_smoothing', value: 0.22 }, { feature: 'speaker_embedding_drift', value: 0.18 }],
        },
        voice: {
          callerId: '+91 90000 •••20', claimedSpeaker: 'Dev Malhotra — CEO (fictional)', channel: 'PSTN', durationSec: 14, sampleRate: 16_000, speakerSimilarity: 0.77, embeddingDrift: 0.41, spectroAnomaly: 0.79, pitchJitter: 0.55, phaseInconsistency: 0.49, seed: 9021,
          regions: [
            { id: 'r1', start: 1.6, end: 3.0, label: 'HF smoothing', anomaly: 'Spectral smoothing above 4 kHz', attribution: 0.22, evidence: 'Vocoder band-limiting signature', band: [4000, 7600] },
            { id: 'r2', start: 8.4, end: 9.8, label: 'Prosody', anomaly: 'Flat prosody on stressed syllables', attribution: 0.1, evidence: 'Energy contour variance below reference', band: [120, 900] },
          ],
          transcript: [{ t: 0.5, text: "It's Dev. I need a favour, quickly." }, { t: 5, text: 'Wire eight lakh to the account I sent — today.' }],
        },
      },
    ],
    hypotheses: [
      { id: 'h1', title: 'CEO voice-clone wire fraud', confidence: 0.72, supporting: [{ text: 'Embedding drift 0.41' }], contradicting: [{ text: 'Speaker similarity 0.77' }], missing: ['Callback to CEO on known number'], checks: ['Callback verification'] },
      { id: 'h2', title: 'Genuine urgent request', confidence: 0.28, supporting: [{ text: 'CEO travel schedule permits call' }], contradicting: [{ text: 'New overseas beneficiary' }], missing: [], checks: [] },
    ],
    closedAs: 'contained',
  }
}

/* ================================================================== */
/* 4. Identity document forgery                                         */
/* ================================================================== */
export function forgerySpec(campaignId = 'SIM-103', t0 = '2026-12-04T11:20:00+05:30', name = 'Synthetic identity onboarding'): ScenarioSpec {
  const P = (s: string) => `${campaignId}:${s}`
  const tD = iso(t0)
  const mrz2 = mrzLine2('Z1093K551', 'UTO', '950702', 'F', '330915', 'PS1995070211', false)
  return {
    id: 'forgery',
    campaignId,
    title: 'Identity document forgery',
    short: 'Synthetic ID submitted for account onboarding',
    context: 'A generated identity document at onboarding. Document-only evidence: forensic regions are strong but nothing corroborates.',
    campaign: { name, attackType: 'Synthetic identity', organisation: 'Meridian Enterprises — Fictional', vendor: '—', assignee: 'Fraud desk', summary: 'Single forged document with generated face.' },
    transaction: { reference: 'ONB-77120', amount: 120_000, assetValue: 120_000, controlEffectiveness: 0.2, criticality: 0.5, falsePositiveCost: 8_000, beneficiaryNovel: true, vendorHistory: 'New customer' },
    entities: [
      ent(P('person'), 'person', 'Priya Sen', 'Priya Sen', 'unknown', tD, { label: 'Claimed applicant' }),
      ent('ent:ip-203.0.113.45', 'ip', '203.0.113.45', '203.0.113.45', 'malicious', tD, { blacklisted: true, label: 'Shared origin IP (TEST-NET-3)', source: 'Upload log (demo feed)' }),
    ],
    missing: ['email', 'voice'],
    events: [
      {
        id: P('EV-D1'), modality: 'document', title: 'Onboarding ID — generated face', timestamp: tD, channel: 'Customer onboarding upload', entityIds: [P('person'), 'ent:ip-203.0.113.45'],
        artifact: { title: 'Specimen identity document (synthetic)', mime: 'image/svg+xml', content: `SYNTHETIC-SPECIMEN-ID|holder=PRIYA SEN|mrz=${mrz2}|t=${tD}`, size: 176_004 },
        detection: {
          modality: 'document', probability: 0.74, status: 'complete', modelId: 'doc-forensic-cnn', modelVersion: 'demo-1.2.3', origin: 'synthetic-demo',
          indicators: [{ label: 'Generated-face artefacts', value: '0.81', severity: 'high' }, { label: 'MRZ', value: 'valid', severity: 'ok' }],
          attributions: [{ feature: 'gan_face_spectrum', value: 0.26 }, { feature: 'template_layout_match', value: -0.05 }],
        },
        document: {
          docType: 'Passport (TD3) — specimen format', issuer: 'UTO · fictional specimen authority', holder: 'PRIYA SEN',
          fields: [
            { key: 'surname', label: 'Surname', value: 'SEN', status: 'ok' },
            { key: 'given', label: 'Given names', value: 'PRIYA', status: 'ok' },
            { key: 'dob', label: 'Date of birth', value: '02 JUL 1995', status: 'ok' },
            { key: 'docno', label: 'Document no.', value: 'Z10••••51', masked: true, status: 'ok' },
          ],
          mrz: ['P<UTOSEN<<PRIYA<<<<<<<<<<<<<<<<<<<<<<<<<<<<<', mrz2], mrzValid: true, crossFieldConsistency: 0.94, faceSimilarity: 0.42,
          metadata: [{ label: 'Capture device', value: 'Absent', severity: 'warn' }],
          regions: [{ id: 'd1', x: 52, y: 150, w: 210, h: 250, kind: 'face', label: 'Generated face', score: 0.81, detail: 'GAN spectral fingerprint in face region' }],
        },
      },
    ],
    hypotheses: [
      { id: 'h1', title: 'Synthetic identity application', confidence: 0.7, supporting: [{ text: 'Generated-face spectrum' }], contradicting: [{ text: 'MRZ valid' }], missing: ['Liveness selfie'], checks: ['Request live selfie'] },
      { id: 'h2', title: 'Genuine applicant, poor scan', confidence: 0.3, supporting: [{ text: 'Template layout matches' }], contradicting: [], missing: [], checks: [] },
    ],
    closedAs: 'contained',
  }
}

/* ================================================================== */
/* 5. Legitimate vendor update (benign)                                 */
/* ================================================================== */
export function legitSpec(campaignId = 'SIM-104', t0 = '2026-12-02T10:00:00+05:30', name = 'Vendor bank update — Northwind Logistics'): ScenarioSpec {
  const P = (s: string) => `${campaignId}:${s}`
  const tE = iso(t0)
  const tD = addH(tE, 5)
  const raw = `Authentication-Results: mx1.meridian-enterprises.example; spf=pass; dkim=pass header.d=northwind-logistics.example; dmarc=pass
From: "Northwind Finance" <finance@northwind-logistics.example>
To: ap@meridian-enterprises.example
Subject: Bank change notice — signed letter attached

Please find our signed bank-change letter. As agreed on the vendor portal (ticket VP-2291), the change applies from next cycle. Call our registered number to confirm.`
  return {
    id: 'legit',
    campaignId,
    title: 'Legitimate vendor update',
    short: 'Genuine bank change, correctly verified',
    context: 'A real vendor changes bank details through proper channels. Signals correlate, but scores are low — corroboration does not manufacture risk.',
    campaign: { name, attackType: 'Benign — verified change', organisation: 'Meridian Enterprises — Fictional', vendor: 'Northwind Logistics — Fictional', assignee: 'Fraud desk', summary: 'Correlated but low-probability evidence.' },
    transaction: { reference: 'PAY-2026-11502', amount: 300_000, assetValue: 300_000, controlEffectiveness: 0.1, criticality: 0.4, falsePositiveCost: 20_000, beneficiaryNovel: true, vendorHistory: 'Vendor since 2019 · change filed via portal' },
    entities: [
      ent(P('dom'), 'domain', 'northwind-logistics.example', 'northwind-logistics.example', 'trusted', tE),
      ent(P('org'), 'organisation', 'Northwind Logistics', 'Northwind Logistics', 'trusted', tE),
      ent(P('acct'), 'account', 'FICT0002291-XXXXXXXX2291', 'A/C ••••2291', 'unknown', tE),
    ],
    missing: ['voice'],
    events: [
      {
        id: P('EV-E1'), modality: 'email', title: 'Signed bank-change notice', timestamp: tE, channel: 'Mail journal · ap@', entityIds: [P('dom'), P('org'), P('acct')],
        artifact: { title: 'Original email (.eml)', mime: 'message/rfc822', content: raw },
        detection: {
          modality: 'email', probability: 0.18, status: 'complete', modelId: 'email-threat-fusion', modelVersion: 'demo-1.4.0', origin: 'synthetic-demo',
          indicators: [{ label: 'SPF / DKIM / DMARC', value: 'pass', severity: 'ok' }, { label: 'Domain in vendor master', value: 'yes', severity: 'ok' }],
          attributions: [{ feature: 'payment_change_intent', value: 0.09 }, { feature: 'vendor_master_match', value: -0.21 }],
        },
        email: {
          subject: 'Bank change notice — signed letter attached', from: 'finance@northwind-logistics.example', displayName: 'Northwind Finance', to: 'ap@meridian-enterprises.example', replyTo: '—', returnPath: 'finance@northwind-logistics.example', date: tE,
          claimedDomain: 'northwind-logistics.example', senderDomain: 'northwind-logistics.example', domainAgeDays: 2400, domainSimilarity: 1, auth: { spf: 'pass', dkim: 'pass', dmarc: 'pass' },
          hops: [{ from: 'mail.northwind-logistics.example', by: 'mx1.meridian-enterprises.example', ip: '198.51.100.140', at: tE, tls: true }],
          body: 'Please find our signed bank-change letter. As agreed on the vendor portal (ticket VP-2291), the change applies from next cycle. Call our registered number to confirm.',
          highlights: [{ phrase: 'bank-change letter', category: 'payment-diversion', note: 'Bank change — but via documented process', attribution: 0.09 }],
          intent: 'Bank-detail update (documented)', attachments: [{ name: 'bank-change-letter.pdf', size: 88_120, mime: 'application/pdf', note: 'Not opened — metadata only' }],
        },
      },
      {
        id: P('EV-D1'), modality: 'document', title: 'Director ID for change letter', timestamp: tD, channel: 'Vendor portal upload', entityIds: [P('org'), P('acct')],
        artifact: { title: 'Specimen identity document (synthetic)', mime: 'image/svg+xml', content: `SYNTHETIC-SPECIMEN-ID|holder=NORTHWIND DIRECTOR|t=${tD}`, size: 160_442 },
        detection: {
          modality: 'document', probability: 0.12, status: 'complete', modelId: 'doc-forensic-cnn', modelVersion: 'demo-1.2.3', origin: 'synthetic-demo',
          indicators: [{ label: 'MRZ', value: 'valid', severity: 'ok' }, { label: 'Tamper regions', value: 'none', severity: 'ok' }], attributions: [{ feature: 'template_layout_match', value: -0.12 }],
        },
      },
    ],
    hypotheses: [
      { id: 'h1', title: 'Legitimate vendor bank-detail update', confidence: 0.88, supporting: [{ text: 'Change filed through vendor portal' }, { text: 'All email authentication passes' }], contradicting: [{ text: 'Beneficiary is new' }], missing: [], checks: ['Callback to registered number'] },
      { id: 'h2', title: 'Vendor account takeover', confidence: 0.12, supporting: [{ text: 'Beneficiary change' }], contradicting: [{ text: 'Portal MFA ticket present' }], missing: [], checks: [] },
    ],
    closedAs: 'closed',
  }
}

/* ================================================================== */
/* 6. Incomplete multimodal evidence                                    */
/* ================================================================== */
export function incompleteSpec(campaignId = 'SIM-105', t0 = '2026-12-06T09:30:00+05:30', name = 'Payroll account change — partial evidence'): ScenarioSpec {
  const P = (s: string) => `${campaignId}:${s}`
  const tE = iso(t0)
  const tV = addH(tE, 1.2)
  const tD = addH(tE, 6)
  return {
    id: 'incomplete',
    campaignId,
    title: 'Incomplete multimodal evidence',
    short: 'Voice detector unavailable — fused on 2 of 3',
    context: 'A call was recorded but the voice detector is offline. Missing evidence is excluded from fusion, never treated as proof of safety.',
    campaign: { name, attackType: 'Payroll diversion (suspected)', organisation: 'Meridian Enterprises — Fictional', vendor: '—', assignee: 'Fraud desk', summary: 'Email + document scored; voice unscored.' },
    transaction: { reference: 'PAYROLL-DEC-0042', amount: 400_000, assetValue: 400_000, controlEffectiveness: 0.15, criticality: 0.5, falsePositiveCost: 12_000, beneficiaryNovel: true, vendorHistory: 'Employee payroll record' },
    entities: [
      ent(P('dom'), 'domain', 'meridian-hr.example', 'meridian-hr.example', 'suspicious', tE, { label: 'Look-alike HR domain' }),
      ent(P('person'), 'person', 'Neha Kapoor', 'Neha Kapoor', 'trusted', tE, { label: 'Employee (impersonated)' }),
      ent(P('acct'), 'account', 'FICT0007310-XXXXXXXX7310', 'A/C ••••7310', 'suspicious', tE),
      ent(P('phone'), 'phone', '+919000067310', '+91 90000 •••10', 'unknown', tE),
    ],
    missing: [],
    events: [
      {
        id: P('EV-E1'), modality: 'email', title: 'Salary account change request', timestamp: tE, channel: 'Mail journal · payroll@', entityIds: [P('dom'), P('person'), P('acct'), P('phone')],
        artifact: { title: 'Original email (.eml)', mime: 'message/rfc822', content: `From: "Neha Kapoor" <neha.kapoor@meridian-hr.example>\nSubject: Update my salary account\n\nPlease credit December salary to A/C XXXXXXXX7310. Call +91 90000 67310 if needed.\nt=${tE}` },
        detection: {
          modality: 'email', probability: 0.66, status: 'complete', modelId: 'email-threat-fusion', modelVersion: 'demo-1.4.0', origin: 'synthetic-demo',
          indicators: [{ label: 'Look-alike domain', value: 'meridian-hr.example', severity: 'high' }], attributions: [{ feature: 'lookalike_domain_score', value: 0.17 }, { feature: 'payment_change_intent', value: 0.14 }],
        },
        email: {
          subject: 'Update my salary account', from: 'neha.kapoor@meridian-hr.example', displayName: 'Neha Kapoor', to: 'payroll@meridian-enterprises.example', replyTo: '—', returnPath: 'neha.kapoor@meridian-hr.example', date: tE,
          claimedDomain: 'meridian-enterprises.example', senderDomain: 'meridian-hr.example', domainAgeDays: 11, domainSimilarity: 0.52, auth: { spf: 'softfail', dkim: 'none', dmarc: 'none' },
          hops: [{ from: 'unknown', by: 'mx1.meridian-enterprises.example', ip: '198.51.100.201', at: tE, tls: true }],
          body: 'Please credit December salary to A/C XXXXXXXX7310. Call +91 90000 67310 if needed.',
          highlights: [{ phrase: 'credit December salary to', category: 'payment-diversion', note: 'Payroll redirection', attribution: 0.14 }],
          intent: 'Payroll diversion', attachments: [],
        },
      },
      {
        id: P('EV-V1'), modality: 'voice', title: 'Follow-up call (detector offline)', timestamp: tV, channel: 'PSTN · payroll desk', entityIds: [P('phone'), P('person')],
        artifact: { title: 'Call recording (synthetic WAV)', mime: 'audio/wav', content: `SYNTHETIC-AUDIO|seed=7310|t=${tV}`, size: 320_044 },
        detection: { modality: 'voice', probability: null, status: 'unavailable', modelId: 'voice-cnn-lstm', modelVersion: 'demo-2.1.0', origin: 'synthetic-demo', indicators: [{ label: 'Detector', value: 'Offline — not scored', severity: 'info' }], attributions: [] },
      },
      {
        id: P('EV-D1'), modality: 'document', title: 'Bank proof with edited account no.', timestamp: tD, channel: 'HR portal upload', entityIds: [P('person'), P('acct')],
        artifact: { title: 'Specimen bank letter (synthetic)', mime: 'image/svg+xml', content: `SYNTHETIC-SPECIMEN-DOC|acct=7310|t=${tD}`, size: 140_220 },
        detection: {
          modality: 'document', probability: 0.57, status: 'complete', modelId: 'doc-forensic-cnn', modelVersion: 'demo-1.2.3', origin: 'synthetic-demo',
          indicators: [{ label: 'Account digits', value: 'copy-move 0.69', severity: 'high' }], attributions: [{ feature: 'copy_move_score', value: 0.15 }],
        },
      },
    ],
    hypotheses: [
      { id: 'h1', title: 'Payroll diversion via HR impersonation', confidence: 0.64, supporting: [{ text: 'Look-alike HR domain' }, { text: 'Edited account digits' }], contradicting: [], missing: ['Voice analysis (detector offline)'], checks: ['Re-run voice detector when available'] },
      { id: 'h2', title: 'Employee changed bank', confidence: 0.36, supporting: [{ text: 'Name matches employee' }], contradicting: [{ text: 'Not sent from corporate domain' }], missing: ['HRMS self-service record'], checks: [] },
    ],
    closedAs: 'monitoring',
  }
}

export const SCENARIO_FACTORIES = {
  coordinated: () => coordinatedSpec(),
  phishing: () => phishingSpec(),
  voice: () => voiceSpec(),
  forgery: () => forgerySpec(),
  legit: () => legitSpec(),
  incomplete: () => incompleteSpec(),
} as const
export type ScenarioId = keyof typeof SCENARIO_FACTORIES
export const SCENARIO_IDS = Object.keys(SCENARIO_FACTORIES) as ScenarioId[]
