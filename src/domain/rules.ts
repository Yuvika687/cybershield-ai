/* ------------------------------------------------------------------ */
/* Rule layer of the correlation engine (disclosure §5).               */
/* Expert rules evaluated over a campaign's events and entities. A     */
/* connected component that satisfies a rule is a candidate campaign.  */
/* The learning layer (GNN) is a backend component and is not          */
/* simulated here.                                                     */
/* ------------------------------------------------------------------ */
import type { Campaign, DetectionEvent, Entity } from './types'

export interface RuleCondition {
  text: string
  ok: boolean
}
export interface RuleMatch {
  id: string
  name: string
  description: string
  matched: boolean
  conditions: RuleCondition[]
}

const hours = (a: string, b: string) => (new Date(b).getTime() - new Date(a).getTime()) / 3_600_000

export function evaluateRules(campaign: Campaign, events: DetectionEvent[], entities: Record<string, Entity>, windowHours = 72): RuleMatch[] {
  const evs = campaign.eventIds.map((id) => events.find((e) => e.id === id)).filter(Boolean) as DetectionEvent[]
  const byMod = (m: DetectionEvent['modality']) => evs.filter((e) => e.modality === m).sort((a, b) => (a.timestamp < b.timestamp ? -1 : 1))
  const email = byMod('email')[0]
  const voice = byMod('voice')[0]
  const doc = byMod('document')[0]
  const ents = (e?: DetectionEvent) => (e?.entityIds ?? []).map((id) => entities[id]).filter(Boolean)
  const lookalike = ents(email).some((x) => x.type === 'domain' && x.resembles)
  const shared = (type: Entity['type']) => {
    const counts = new Map<string, number>()
    for (const e of evs) for (const x of ents(e)) if (x.type === type) counts.set(x.id, (counts.get(x.id) ?? 0) + 1)
    return [...counts.entries()].filter(([, n]) => n >= 2).map(([id]) => entities[id])
  }
  const accts = shared('account')
  const infra = [...shared('ip'), ...shared('device')]
  const claimsExec = !!voice && /cfo|ceo|director|executive|finance/i.test(`${voice.title} ${voice.voice?.claimedSpeaker ?? ''}`)
  const emailToVoice = email && voice ? hours(email.timestamp, voice.timestamp) : null
  const docAcct = !!doc && accts.some((a) => doc.entityIds.includes(a.id))

  const r1: RuleCondition[] = [
    { text: 'Email from a look-alike of a known vendor domain', ok: lookalike },
    { text: `Call claiming an executive within ${windowHours} h of the email`, ok: claimsExec && emailToVoice != null && emailToVoice >= 0 && emailToVoice <= windowHours },
    { text: 'Document naming the same beneficiary account', ok: docAcct },
  ]
  return [
    { id: 'R-BEC-01', name: 'Vendor-impersonation BEC with voice confirmation', description: 'Look-alike vendor email → executive-claim call within the window → document naming the same beneficiary.', matched: r1.every((c) => c.ok), conditions: r1 },
    {
      id: 'R-INF-02',
      name: 'Shared attacker infrastructure',
      description: 'Two or more artefacts originate from the same IP address or device.',
      matched: infra.length > 0,
      conditions: [{ text: infra.length ? `Shared: ${infra.map((x) => x.display).join(', ')}` : 'No IP or device appears in more than one artefact', ok: infra.length > 0 }],
    },
    {
      id: 'R-BEN-03',
      name: 'Beneficiary reused across channels',
      description: 'The same beneficiary account appears in evidence from two or more modalities.',
      matched: accts.length > 0,
      conditions: [{ text: accts.length ? `Account ${accts.map((a) => a.display).join(', ')}` : 'No account shared across channels', ok: accts.length > 0 }],
    },
    {
      id: 'R-NEW-04',
      name: 'New beneficiary on a pending payment',
      description: 'The payment is directed to an account not in the vendor master.',
      matched: campaign.transaction.beneficiaryNovel,
      conditions: [{ text: campaign.transaction.beneficiaryNovel ? `Not in vendor master (${campaign.transaction.reference})` : 'Beneficiary already known', ok: campaign.transaction.beneficiaryNovel }],
    },
  ]
}
