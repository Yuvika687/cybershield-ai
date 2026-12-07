import { motion } from 'motion/react'
import type { Modality, RiskAssessment } from '@/domain/types'
import { MODALITIES } from '@/domain/types'
import { C, MOD_COLOR, MOD_LABEL } from '@/lib/theme'
import { formatINR } from '@/lib/utils'

/**
 * Evidence-fusion flow:
 * modality scores → reliability weighting → Noisy-OR → corroboration → P* → expected loss.
 */
export function FusionFlow({ risk, compact }: { risk: RiskAssessment; compact?: boolean }) {
  const Wd = 980
  const Hd = compact ? 250 : 290
  const rows: Record<Modality, number> = { email: Hd * 0.2, voice: Hd * 0.5, document: Hd * 0.8 }
  const x0 = 20
  const xW = 250
  const xOr = 470
  const xCor = 640
  const xP = 790
  const midY = Hd / 2
  const m = risk.modalities.length
  const pathTo = (y: number, x1: number, x2: number, y2: number) => `M${x1},${y} C${(x1 + x2) / 2},${y} ${(x1 + x2) / 2},${y2} ${x2},${y2}`

  const node = (x: number, y: number, w: number, label: string, value: string, color: string, sub?: string, dim?: boolean) => (
    <g transform={`translate(${x},${y - 28})`} opacity={dim ? 0.45 : 1}>
      <rect width={w} height={56} rx={10} fill="var(--surface-2)" stroke={color} strokeOpacity={dim ? 0.4 : 0.55} strokeDasharray={dim ? '4 4' : undefined} />
      <rect width={3} height={34} y={11} rx={1.5} fill={color} opacity={dim ? 0.3 : 1} />
      <text x={14} y={21} fontSize={10} fill="var(--tx-3)" fontFamily="JetBrains Mono Variable, monospace" letterSpacing=".08em">
        {label.toUpperCase()}
      </text>
      <text x={14} y={42} fontSize={17} fontWeight={600} fill="var(--tx)" fontFamily="Space Grotesk Variable, sans-serif">
        {value}
      </text>
      {sub && (
        <text x={w - 10} y={42} fontSize={10} textAnchor="end" fill="var(--tx-3)" fontFamily="JetBrains Mono Variable, monospace">
          {sub}
        </text>
      )}
    </g>
  )

  return (
    <svg viewBox={`0 0 ${Wd} ${Hd}`} className="h-auto w-full" role="img" aria-label="Evidence fusion flow">
      <defs>
        {MODALITIES.map((mm) => (
          <linearGradient key={mm} id={`ff-${mm}`} x1="0" x2="1">
            <stop offset="0" stopColor={MOD_COLOR[mm]} stopOpacity=".9" />
            <stop offset="1" stopColor={C.xmodal} stopOpacity=".9" />
          </linearGradient>
        ))}
      </defs>
      {/* links */}
      {MODALITIES.map((mm) => {
        const p = risk.probabilities[mm]
        const present = p != null
        const y = rows[mm]
        const contrib = present ? risk.weights[mm] * p : 0
        return (
          <g key={mm}>
            <path d={`M${x0 + 170},${y} L${xW},${y}`} stroke={present ? MOD_COLOR[mm] : 'var(--line-strong)'} strokeWidth={present ? 1.5 : 1} strokeDasharray={present ? undefined : '3 4'} fill="none" opacity={0.6} />
            <path d={pathTo(y, xW + 150, xOr, midY)} stroke={present ? `url(#ff-${mm})` : 'var(--line-strong)'} strokeWidth={present ? 1 + contrib * 7 : 1} strokeDasharray={present ? undefined : '3 4'} fill="none" opacity={present ? 0.55 : 0.5} />
            {present && <path d={pathTo(y, xW + 150, xOr, midY)} stroke="#fff" strokeOpacity={0.7} strokeWidth={1.2} fill="none" strokeDasharray="2 18" className="flow" />}
          </g>
        )
      })}
      <path d={`M${xOr + 130},${midY} L${xCor},${midY}`} stroke={C.xmodal} strokeWidth={2} />
      <path d={`M${xCor + 120},${midY} L${xP},${midY}`} stroke={C.xmodal} strokeWidth={2.5} />
      <path d={`M${xOr + 130},${midY} L${xP},${midY}`} stroke="#fff" strokeOpacity={0.7} strokeWidth={1.4} fill="none" strokeDasharray="2 16" className="flow flow-fast" />

      {/* sources */}
      {MODALITIES.map((mm) => {
        const p = risk.probabilities[mm]
        return <g key={mm}>{node(x0, rows[mm], 170, MOD_LABEL[mm], p != null ? `p = ${p.toFixed(2)}` : 'missing', MOD_COLOR[mm], undefined, p == null)}</g>
      })}
      {/* weighting */}
      {MODALITIES.map((mm) => {
        const p = risk.probabilities[mm]
        return <g key={mm}>{node(xW, rows[mm], 150, `w·p  (w=${risk.weights[mm].toFixed(2)})`, p != null ? (risk.weights[mm] * p).toFixed(3) : '—', MOD_COLOR[mm], undefined, p == null)}</g>
      })}
      {node(xOr, midY, 130, 'Noisy-OR  Pc', risk.assessed ? risk.pc.toFixed(3) : '—', C.xmodal)}
      {node(xCor, midY, 120, `×(1+λ(m−1))`, `m = ${m}`, C.xmodal, `λ ${risk.lambda}`)}
      <motion.g initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: 0.2 }} style={{ originX: `${xP + 90}px`, originY: `${midY}px` }}>
        <rect x={xP} y={midY - 60} width={180} height={120} rx={14} fill="color-mix(in oklab, var(--surface-2), #22D3EE 6%)" stroke={C.xmodal} strokeOpacity={0.6} />
        <text x={xP + 16} y={midY - 36} fontSize={10} fill="var(--tx-3)" fontFamily="JetBrains Mono Variable, monospace" letterSpacing=".08em">
          CAMPAIGN P*
        </text>
        <text x={xP + 16} y={midY - 6} fontSize={28} fontWeight={600} fill={C.xmodal} fontFamily="Space Grotesk Variable, sans-serif">
          {risk.assessed ? risk.pReported.toFixed(2) : '—'}
        </text>
        <line x1={xP + 16} x2={xP + 164} y1={midY + 8} y2={midY + 8} stroke="var(--line)" />
        <text x={xP + 16} y={midY + 26} fontSize={10} fill="var(--tx-3)" fontFamily="JetBrains Mono Variable, monospace" letterSpacing=".08em">
          EXPECTED LOSS
        </text>
        <text x={xP + 16} y={midY + 47} fontSize={17} fontWeight={600} fill="var(--tx)" fontFamily="Space Grotesk Variable, sans-serif">
          {risk.assessed ? formatINR(risk.expectedLoss) : '—'}
        </text>
      </motion.g>
    </svg>
  )
}
