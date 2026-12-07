import { useMemo } from 'react'
import { motion } from 'motion/react'
import { ChevronRight, Lock, LockOpen, Server } from 'lucide-react'
import { Badge } from '@/components/ui/primitives'
import { charDiff } from '@/domain/email-parse'
import type { AuthResult, EmailAnalysis, EmailHighlight } from '@/domain/types'
import { C } from '@/lib/theme'
import { cn, formatDateTime } from '@/lib/utils'

export const AUTH_COLOR: Record<AuthResult, string> = { pass: C.ok, fail: C.critical, softfail: C.high, none: C.warn, neutral: C.text3 }
export const CATS: EmailHighlight['category'][] = ['payment-diversion', 'urgency', 'impersonation', 'reply-chain', 'credential']
export const defang = (s: string) => s.replace(/^http/i, 'hxxp').replace(/\./g, '[.]')

export function AuthPills({ auth }: { auth: EmailAnalysis['auth'] }) {
  return (
    <div className="grid grid-cols-3 gap-2">
      {(['spf', 'dkim', 'dmarc'] as const).map((k) => (
        <div key={k} className="rounded-lg border px-2.5 py-2 text-center" style={{ borderColor: `${AUTH_COLOR[auth[k]]}44`, background: `${AUTH_COLOR[auth[k]]}0d` }}>
          <div className="eyebrow text-[9px]">{k.toUpperCase()}</div>
          <div className="mt-0.5 text-[13px] font-semibold capitalize" style={{ color: AUTH_COLOR[auth[k]] }}>
            {auth[k]}
          </div>
        </div>
      ))}
    </div>
  )
}

export function DomainDiff({ claimed, sender, similarity, age }: { claimed: string; sender: string; similarity: number; age: number | null }) {
  const d = useMemo(() => charDiff(claimed, sender), [claimed, sender])
  const same = claimed === sender
  return (
    <div>
      <div className="space-y-1.5 rounded-lg border border-line bg-bg-2/60 p-3 font-mono text-[14px]">
        <div className="flex items-center gap-3">
          <span className="w-[62px] font-sans text-[10.5px] text-tx-3">Genuine</span>
          <span>
            {d.ops.map((o, i) => (
              <span key={i} className={cn(o.op !== 'eq' && 'rounded-sm bg-ok/20 text-ok')}>
                {o.a ?? (o.op === 'ins' ? '·' : '')}
              </span>
            ))}
          </span>
        </div>
        <div className="flex items-center gap-3">
          <span className="w-[62px] font-sans text-[10.5px] text-tx-3">Sender</span>
          <span>
            {d.ops.map((o, i) => (
              <motion.span key={i} initial={o.op !== 'eq' ? { backgroundColor: 'rgba(240,82,101,0)' } : false} animate={o.op !== 'eq' ? { backgroundColor: 'rgba(240,82,101,0.28)' } : undefined} transition={{ delay: 0.3 + i * 0.02 }} className={cn(o.op !== 'eq' && 'rounded-sm text-critical')}>
                {o.b ?? (o.op === 'del' ? '·' : '')}
              </motion.span>
            ))}
          </span>
        </div>
      </div>
      <div className="mt-2 flex flex-wrap gap-3 text-[11.5px]">
        <span className="text-tx-3">
          Edit distance <span className="num font-mono text-tx-2">{d.distance}</span>
        </span>
        <span className="text-tx-3">
          Similarity <span className="num font-mono text-tx-2">{similarity.toFixed(2)}</span>
        </span>
        <span className="text-tx-3">
          Domain age <span className={cn('num font-mono', age != null && age < 30 ? 'text-critical' : 'text-tx-2')}>{age == null ? 'unknown' : `${age} days`}</span>
        </span>
        {!same && <Badge color={C.critical}>Look-alike</Badge>}
      </div>
    </div>
  )
}

export function HopPath({ hops }: { hops: EmailAnalysis['hops'] }) {
  return (
    <ol className="relative space-y-2.5 pl-6">
      <div className="absolute bottom-3 left-[9px] top-3 w-px bg-line-strong" />
      {hops.map((h, i) => (
        <motion.li key={i} initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.12 }} className="relative">
          <span className="absolute -left-6 top-1 grid size-[19px] place-items-center rounded-full border bg-surface" style={{ borderColor: h.flag ? C.critical : 'var(--line-strong)' }}>
            <Server size={10} className={h.flag ? 'text-critical' : 'text-tx-3'} />
          </span>
          <div className={cn('rounded-lg border px-3 py-2', h.flag ? 'border-critical/40 bg-critical/[.05]' : 'border-line')}>
            <div className="flex items-center gap-2 text-[11.5px]">
              <span className="truncate font-mono text-tx-2">{h.from}</span>
              <ChevronRight size={11} className="shrink-0 text-tx-3" />
              <span className="truncate font-mono text-tx-2">{h.by}</span>
              <span className="ml-auto shrink-0">{h.tls ? <Lock size={11} className="text-ok" /> : <LockOpen size={11} className="text-warn" />}</span>
            </div>
            <div className="mt-0.5 flex gap-3 font-mono text-[10.5px] text-tx-3">
              <span>{h.ip}</span>
              <span>{formatDateTime(h.at)}</span>
            </div>
            {h.flag && <div className="mt-1 text-[11px] text-critical">{h.flag}</div>}
          </div>
        </motion.li>
      ))}
    </ol>
  )
}

