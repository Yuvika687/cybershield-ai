import type { ArtifactKind, DataOrigin, EvidenceArtifact, LedgerRecord } from './types'
import { sha256, webCryptoSha256 } from '@/lib/sha256'

export const GENESIS = '0'.repeat(64)

export function makeArtifact(p: {
  id: string
  campaignId: string
  kind: ArtifactKind
  title: string
  mime: string
  content: string
  createdAt: string
  origin: DataOrigin
  size?: number
}): EvidenceArtifact {
  return { ...p, size: p.size ?? new TextEncoder().encode(p.content).length, sha256: sha256(p.content) }
}

/** Canonical serialisation of the hashed portion of a record. */
export function recordPayload(r: Omit<LedgerRecord, 'recordHash' | 'access' | 'exports'>) {
  return JSON.stringify([r.seq, r.id, r.campaignId, r.category, r.artifactId, r.artifactHash, r.summary, r.actor, r.actorType, r.modelVersion ?? null, r.score ?? null, r.timestamp, r.prevHash])
}

export function appendRecord(
  chain: LedgerRecord[],
  p: Omit<LedgerRecord, 'seq' | 'id' | 'prevHash' | 'recordHash' | 'access' | 'exports'>,
): LedgerRecord {
  const prev = chain[chain.length - 1]
  const seq = (prev?.seq ?? 0) + 1
  const base = { ...p, seq, id: `${p.campaignId}-L${String(seq).padStart(3, '0')}`, prevHash: prev?.recordHash ?? GENESIS }
  return { ...base, recordHash: sha256(recordPayload(base)), access: [{ at: p.timestamp, who: p.actor, action: 'created' }], exports: [] }
}

export interface VerificationResult {
  recordId: string
  artifactOk: boolean
  recordOk: boolean
  linkOk: boolean
  recomputedArtifact: string
  recomputedRecord: string
}

/** Recompute every digest with Web Crypto and check each link of the chain. */
export async function verifyChain(chain: LedgerRecord[], artifacts: Map<string, EvidenceArtifact>): Promise<VerificationResult[]> {
  const out: VerificationResult[] = []
  for (let i = 0; i < chain.length; i++) {
    const r = chain[i]
    const art = artifacts.get(r.artifactId)
    const recomputedArtifact = art ? await webCryptoSha256(art.content) : ''
    const recomputedRecord = await webCryptoSha256(recordPayload(r))
    out.push({
      recordId: r.id,
      artifactOk: !!art && recomputedArtifact === r.artifactHash,
      recordOk: recomputedRecord === r.recordHash,
      linkOk: i === 0 ? r.prevHash === GENESIS : r.prevHash === chain[i - 1].recordHash,
      recomputedArtifact,
      recomputedRecord,
    })
  }
  return out
}
