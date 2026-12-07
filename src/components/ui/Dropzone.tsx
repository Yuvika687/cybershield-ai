import { useRef, useState } from 'react'
import { motion } from 'motion/react'
import { Check, FileUp, Loader2, X } from 'lucide-react'
import type { Modality } from '@/domain/types'
import { ACCEPT, hashFile, validate, type UploadedFile } from '@/lib/upload'
import { MOD_COLOR, MOD_LABEL } from '@/lib/theme'
import { cn, formatBytes, truncHash } from '@/lib/utils'
import { ModalityIcon } from './data'

export function Dropzone({ m, value, onChange, className, hint, large }: { m: Modality; value: UploadedFile | null; onChange: (u: UploadedFile | null) => void; className?: string; hint?: string; large?: boolean }) {
  const input = useRef<HTMLInputElement>(null)
  const [over, setOver] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const color = MOD_COLOR[m]

  const take = async (f?: File) => {
    if (!f) return
    const e = validate(m, f)
    setErr(e)
    if (e) return
    setBusy(true)
    try {
      onChange(await hashFile(f))
    } catch (x) {
      setErr(`Could not read file: ${(x as Error).message}`)
    } finally {
      setBusy(false)
    }
  }

  if (value)
    return (
      <motion.div initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} className={cn('rounded-xl border p-3.5', className)} style={{ borderColor: `${color}55`, background: `${color}0d` }}>
        <div className="flex items-center gap-3">
          <ModalityIcon m={m} boxed size={14} />
          <div className="min-w-0 flex-1">
            <div className="truncate text-[12.5px] font-medium">{value.name}</div>
            <div className="font-mono text-[10.5px] text-tx-3">
              {formatBytes(value.size)} · {value.mime}
            </div>
          </div>
          <button onClick={() => onChange(null)} className="grid size-7 place-items-center rounded-md text-tx-3 hover:bg-surface-3 hover:text-tx" aria-label={`Remove ${m} file`}>
            <X size={14} />
          </button>
        </div>
        <div className="mt-2.5 flex items-center gap-1.5 font-mono text-[10.5px] text-ok">
          <Check size={12} /> SHA-256 {truncHash(value.sha256, 10)}
        </div>
      </motion.div>
    )

  return (
    <div className={className}>
      <button
        type="button"
        onClick={() => input.current?.click()}
        onDragOver={(e) => {
          e.preventDefault()
          setOver(true)
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault()
          setOver(false)
          take(e.dataTransfer.files[0])
        }}
        className={cn('group flex w-full flex-col items-center justify-center gap-2 rounded-xl border border-dashed px-4 py-6 text-center transition-colors', large && 'min-h-[260px] gap-3 rounded-2xl bg-surface/40', over ? 'bg-surface-3' : 'hover:bg-surface-2', err ? 'border-critical/60' : 'border-line-strong')}
        style={over || large ? { borderColor: over ? color : `${color}55`, backgroundImage: large ? `radial-gradient(closest-side, ${color}14, transparent)` : undefined } : undefined}
        aria-label={`Upload ${MOD_LABEL[m]} evidence`}
      >
        {busy ? <Loader2 size={large ? 26 : 18} className="animate-spin text-tx-3" /> : large ? <span className="grid size-14 place-items-center rounded-2xl transition-transform group-hover:-translate-y-0.5" style={{ color, background: `${color}1a` }}><FileUp size={24} /></span> : <FileUp size={18} style={{ color }} />}
        <span className={large ? 'text-[14px] font-medium text-tx' : 'text-[12.5px] text-tx-2'}>{busy ? 'Hashing with Web Crypto…' : `Drop ${MOD_LABEL[m].toLowerCase()} evidence or browse`}</span>
        <span className="text-[10.5px] text-tx-3">{hint ?? `${ACCEPT[m].label} · max 25 MB`}</span>
      </button>
      <input ref={input} type="file" hidden accept={ACCEPT[m].exts.join(',')} onChange={(e) => take(e.target.files?.[0] ?? undefined)} />
      {err && <div className="mt-1.5 text-[11.5px] text-critical">{err}</div>}
    </div>
  )
}
