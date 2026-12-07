/* ------------------------------------------------------------------ */
/* Upload validation + hashing. Files stay in memory only: they are   */
/* never written to localStorage, sessionStorage or IndexedDB.        */
/* ------------------------------------------------------------------ */
import type { Modality } from '@/domain/types'
import { webCryptoSha256 } from './sha256'
import { formatBytes } from './utils'

export const MAX_UPLOAD = 25 * 1024 * 1024

export const ACCEPT: Record<Modality, { exts: string[]; mimes: RegExp; label: string }> = {
  email: { exts: ['.eml', '.txt', '.msg'], mimes: /^(message\/rfc822|text\/plain|application\/vnd\.ms-outlook|)$/, label: '.eml or raw text' },
  voice: { exts: ['.wav', '.mp3', '.m4a', '.ogg', '.flac', '.webm'], mimes: /^audio\//, label: 'WAV, MP3, M4A, OGG, FLAC' },
  document: { exts: ['.png', '.jpg', '.jpeg', '.webp', '.pdf'], mimes: /^(image\/(png|jpeg|webp)|application\/pdf)$/, label: 'PNG, JPG, WEBP or PDF' },
}

export interface UploadedFile {
  file: File
  name: string
  size: number
  mime: string
  sha256: string
  hashedAt: string
}

export function validate(m: Modality, f: File): string | null {
  const a = ACCEPT[m]
  const ext = '.' + (f.name.split('.').pop() ?? '').toLowerCase()
  if (!a.exts.includes(ext) && !a.mimes.test(f.type)) return `Unsupported file type — expected ${a.label}`
  if (f.size === 0) return 'File is empty'
  if (f.size > MAX_UPLOAD) return `File is ${formatBytes(f.size)} — limit is ${formatBytes(MAX_UPLOAD)}`
  return null
}

export async function hashFile(f: File): Promise<UploadedFile> {
  const sha256 = await webCryptoSha256(await f.arrayBuffer())
  return { file: f, name: f.name, size: f.size, mime: f.type || 'application/octet-stream', sha256, hashedAt: new Date().toISOString() }
}

/** Ledger descriptor for binary uploads: the bytes are hashed, not copied into the ledger. */
export const descriptor = (u: UploadedFile) => `USER-UPLOAD|name=${u.name}|size=${u.size}|mime=${u.mime}|sha256=${u.sha256}|hashedAt=${u.hashedAt}`

/* In-memory registry so detection pages can re-open an uploaded original during this session. */
const MEM = new Map<string, UploadedFile>()
export const rememberUpload = (eventId: string, u: UploadedFile) => void MEM.set(eventId, u)
export const recallUpload = (eventId: string) => MEM.get(eventId)
