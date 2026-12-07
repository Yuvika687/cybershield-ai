import { Fragment, type ReactNode } from 'react'
import { motion } from 'motion/react'
import type { EmailHighlight } from '@/domain/types'
import { C } from '@/lib/theme'
import { Tip } from '@/components/ui/controls'

export const HIGHLIGHT_COLOR: Record<EmailHighlight['category'], string> = {
  urgency: C.high,
  'payment-diversion': C.critical,
  impersonation: '#A78BFA',
  credential: C.warn,
  'reply-chain': '#60A5FA',
}
export const HIGHLIGHT_LABEL: Record<EmailHighlight['category'], string> = {
  urgency: 'Urgency',
  'payment-diversion': 'Payment diversion',
  impersonation: 'Impersonation',
  credential: 'Credential lure',
  'reply-chain': 'Verification suppression',
}

/** Defang URLs so they can never be clicked or prefetched. */
const defang = (s: string) => s.replace(/https?:\/\//gi, (m) => m.replace('http', 'hxxp')).replace(/\.(?=[a-z]{2,}\b)/gi, '[.]')

/**
 * Renders untrusted email text safely: plain text nodes only (no HTML parsing,
 * no remote content, no live links), with suspicious phrases highlighted.
 */
export function EmailBody({ body, highlights, active, onActive, reveal = 1, categories }: {
  body: string
  highlights: EmailHighlight[]
  active?: string | null
  onActive?: (p: string | null) => void
  reveal?: number
  categories?: EmailHighlight['category'][]
}) {
  const visible = highlights.filter((h, i) => i < Math.ceil(highlights.length * reveal) && (!categories || categories.includes(h.category)))
  const parts: ReactNode[] = []
  const lines = body.split('\n')
  lines.forEach((line, li) => {
    let segs: (string | { h: EmailHighlight })[] = [line]
    for (const h of visible) {
      segs = segs.flatMap((s) => {
        if (typeof s !== 'string') return [s]
        const idx = s.indexOf(h.phrase)
        if (idx < 0) return [s]
        return [s.slice(0, idx), { h }, s.slice(idx + h.phrase.length)]
      })
    }
    parts.push(
      <Fragment key={li}>
        {segs.map((s, i) =>
          typeof s === 'string' ? (
            <Fragment key={i}>{/https?:\/\//i.test(s) ? defang(s) : s}</Fragment>
          ) : (
            <Tip
              key={i}
              content={
                <div>
                  <div className="font-medium" style={{ color: HIGHLIGHT_COLOR[s.h.category] }}>
                    {HIGHLIGHT_LABEL[s.h.category]} · +{s.h.attribution.toFixed(2)}
                  </div>
                  <div className="text-tx-3">{s.h.note}</div>
                </div>
              }
            >
              <motion.mark
                initial={{ backgroundSize: '0% 100%' }}
                animate={{ backgroundSize: '100% 100%' }}
                transition={{ duration: 0.6, ease: 'easeOut' }}
                onMouseEnter={() => onActive?.(s.h.phrase)}
                onMouseLeave={() => onActive?.(null)}
                className="cursor-help rounded-[3px] px-0.5 text-tx"
                style={{
                  backgroundColor: 'transparent',
                  backgroundImage: `linear-gradient(${HIGHLIGHT_COLOR[s.h.category]}38, ${HIGHLIGHT_COLOR[s.h.category]}38)`,
                  backgroundRepeat: 'no-repeat',
                  boxShadow: active === s.h.phrase ? `0 0 0 1.5px ${HIGHLIGHT_COLOR[s.h.category]}` : `inset 0 -1.5px 0 ${HIGHLIGHT_COLOR[s.h.category]}`,
                }}
              >
                {s.h.phrase}
              </motion.mark>
            </Tip>
          ),
        )}
        {li < lines.length - 1 && <br />}
      </Fragment>,
    )
  })
  return <div className="whitespace-pre-wrap break-words font-sans text-[13px] leading-[1.75] text-tx-2">{parts}</div>
}
