import { useRef, useState } from 'react'
import { motion } from 'motion/react'
import { Check, CircleHelp, X } from 'lucide-react'
import { validateMrzLine2 } from '@/domain/mrz'
import type { DocField, DocRegion, DocumentAnalysis } from '@/domain/types'
import { C } from '@/lib/theme'
import { cn } from '@/lib/utils'

export const KIND_COLOR: Record<DocRegion['kind'], string> = { tamper: C.critical, font: C.high, layout: C.warn, ela: '#e879f9', field: C.critical, face: '#A78BFA', metadata: C.info }
export const KIND_LABEL: Record<DocRegion['kind'], string> = { tamper: 'Copy-move / splice', font: 'Font anomaly', layout: 'Layout', ela: 'Error level', field: 'Field / checksum', face: 'Face region', metadata: 'Metadata' }
export const STATUS: Record<DocField['status'], { c: string; icon: typeof Check }> = { ok: { c: C.ok, icon: Check }, mismatch: { c: C.critical, icon: X }, unverifiable: { c: C.warn, icon: CircleHelp } }

/** Pan/zoom/rotate stage shared by original and forensic views. */
export function Stage({ children, zoom, rot, pan, setPan, className }: { children: React.ReactNode; zoom: number; rot: number; pan: [number, number]; setPan: (p: [number, number]) => void; className?: string }) {
  const drag = useRef<{ x: number; y: number; p: [number, number] } | null>(null)
  return (
    <div
      className={cn('relative overflow-hidden rounded-lg bg-[repeating-conic-gradient(var(--surface-2)_0_25%,var(--bg-2)_0_50%)] [background-size:16px_16px]', zoom > 1 ? 'cursor-grab active:cursor-grabbing' : '', className)}
      onPointerDown={(e) => {
        if (zoom <= 1) return
        drag.current = { x: e.clientX, y: e.clientY, p: pan }
        e.currentTarget.setPointerCapture(e.pointerId)
      }}
      onPointerMove={(e) => drag.current && setPan([drag.current.p[0] + e.clientX - drag.current.x, drag.current.p[1] + e.clientY - drag.current.y])}
      onPointerUp={() => (drag.current = null)}
    >
      <div className="p-3 transition-transform duration-200" style={{ transform: `translate(${pan[0]}px, ${pan[1]}px) scale(${zoom}) rotate(${rot}deg)` }}>
        {children}
      </div>
    </div>
  )
}

/** Forensic overlay: dims the document except the suspicious regions, marks each with
 * corner brackets and a numbered pin, and reveals the label on hover or selection. */
export function Overlay({ doc, opacity, kinds, selected, onSelect, mode }: { doc: DocumentAnalysis; opacity: number; kinds: DocRegion['kind'][]; selected: string | null; onSelect: (id: string) => void; mode: 'heat' | 'boxes' }) {
  const regions = doc.regions.filter((r) => kinds.includes(r.kind))
  const [hover, setHover] = useState<string | null>(null)
  const pad = 6
  const heatColor = (s: number) => (s > 0.7 ? '#ff2d55' : s > 0.55 ? '#ff8a3d' : '#ffc94d')
  const bracket = (r: DocRegion) => {
    const x0 = r.x - pad, y0 = r.y - pad, x1 = r.x + r.w + pad, y1 = r.y + r.h + pad
    const L = Math.min(22, (x1 - x0) / 3, (y1 - y0) / 3)
    return `M${x0} ${y0 + L}V${y0}H${x0 + L} M${x1 - L} ${y0}H${x1}V${y0 + L} M${x1} ${y1 - L}V${y1}H${x1 - L} M${x0 + L} ${y1}H${x0}V${y1 - L}`
  }
  return (
    <svg viewBox="0 0 1000 620" className="absolute inset-0 h-full w-full" onPointerLeave={() => setHover(null)}>
      <defs>
        <mask id="doc-focus">
          <rect width="1000" height="620" fill="white" />
          {regions.map((r) => (
            <rect key={r.id} x={r.x - pad} y={r.y - pad} width={r.w + pad * 2} height={r.h + pad * 2} rx={8} fill="black" />
          ))}
        </mask>
        {regions.map((r) => (
          <clipPath key={r.id} id={`clip-${r.id}`}>
            <rect x={r.x - pad} y={r.y - pad} width={r.w + pad * 2} height={r.h + pad * 2} rx={8} />
          </clipPath>
        ))}
        <filter id="doc-glow" x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="4" result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
        <linearGradient id="doc-scan" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#22d3ee" stopOpacity="0" />
          <stop offset="1" stopColor="#22d3ee" stopOpacity=".55" />
        </linearGradient>
      </defs>

      {/* focus veil: everything except the flagged regions is dimmed */}
      <motion.rect width="1000" height="620" fill="#030712" mask="url(#doc-focus)" initial={{ opacity: 0 }} animate={{ opacity: mode === 'heat' ? 0.42 * opacity + 0.08 : 0.18 }} transition={{ duration: 0.6 }} />

      {/* one-time scan sweep */}
      <motion.g initial={{ y: -80, opacity: 1 }} animate={{ y: 680, opacity: 0 }} transition={{ duration: 1.4, ease: 'easeInOut' }}>
        <rect x="0" y="0" width="1000" height="80" fill="url(#doc-scan)" />
        <rect x="0" y="79" width="1000" height="2" fill="#67e8f9" />
      </motion.g>

      {regions.map((r, i) => {
        const sel = r.id === selected
        const hov = r.id === hover
        const c = KIND_COLOR[r.kind]
        const show = sel || hov
        const label = `${r.label} · ${Math.round(r.score * 100)}%`
        const chipW = label.length * 8.6 + 26
        const chipX = Math.min(r.x - pad, 1000 - chipW - 4)
        const chipY = r.y - pad - 34 < 4 ? r.y + r.h + pad + 8 : r.y - pad - 34
        return (
          <g key={r.id} className="cursor-pointer" onClick={() => onSelect(r.id)} onPointerEnter={() => setHover(r.id)}>
            {/* thermal heat inside the region */}
            {mode === 'heat' && (
              <g clipPath={`url(#clip-${r.id})`}>
                <motion.rect
                  x={r.x - pad}
                  y={r.y - pad}
                  width={r.w + pad * 2}
                  height={r.h + pad * 2}
                  fill={heatColor(r.score)}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: [0.1, 0.22, 0.1].map((v) => v * opacity * (0.6 + r.score)) }}
                  transition={{ duration: 2.4, repeat: Infinity, delay: 0.4 + i * 0.15 }}
                />
              </g>
            )}
            {/* hit area + selected outline */}
            <rect x={r.x - pad} y={r.y - pad} width={r.w + pad * 2} height={r.h + pad * 2} rx={8} fill="transparent" stroke={show ? c : 'transparent'} strokeWidth={1.5} strokeDasharray={sel ? undefined : '5 5'} className={sel ? '' : 'flow'} />
            <motion.path d={bracket(r)} fill="none" stroke={c} strokeWidth={sel ? 4 : 3} strokeLinecap="round" filter="url(#doc-glow)" initial={{ pathLength: 0, opacity: 0 }} animate={{ pathLength: 1, opacity: 1 }} transition={{ duration: 0.6, delay: 0.5 + i * 0.12 }} />
            {/* numbered pin */}
            <motion.g initial={{ scale: 0, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 380, damping: 18, delay: 0.7 + i * 0.12 }} style={{ transformOrigin: `${r.x + r.w + pad}px ${r.y - pad}px` }}>
              <circle cx={r.x + r.w + pad} cy={r.y - pad} r={show ? 15 : 12} fill={c} stroke="#06101a" strokeWidth={3} />
              <text x={r.x + r.w + pad} y={r.y - pad + 5} textAnchor="middle" fontSize={14} fontWeight={800} fill="#06101a" fontFamily="Inter Variable, sans-serif">
                {i + 1}
              </text>
            </motion.g>
            {/* label chip on hover / selection */}
            {show && (
              <motion.g initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.18 }} style={{ pointerEvents: 'none' }}>
                <rect x={chipX} y={chipY} width={chipW} height={28} rx={14} fill="rgba(6,10,20,.88)" stroke={c} strokeWidth={1.5} />
                <circle cx={chipX + 14} cy={chipY + 14} r={4} fill={c} />
                <text x={chipX + 24} y={chipY + 19} fontSize={14} fontWeight={600} fill="#eef6ff" fontFamily="Inter Variable, sans-serif">
                  {label}
                </text>
              </motion.g>
            )}
          </g>
        )
      })}
    </svg>
  )
}

export function MrzPanel({ mrz }: { mrz: [string, string] }) {
  const checks = validateMrzLine2(mrz[1])
  return (
    <div>
      <div className="overflow-x-auto rounded-lg bg-[#e9eef2] px-3 py-2 font-mono text-[12.5px] leading-[1.6] tracking-[0.12em] text-[#0b1020]">
        <div>{mrz[0]}</div>
        <div>{mrz[1]}</div>
      </div>
      {checks ? (
        <ul className="mt-2 space-y-1">
          {checks.map((c) => (
            <li key={c.field} className="flex items-center gap-2 text-[11.5px]">
              {c.ok ? <Check size={12} className="text-ok" /> : <X size={12} className="text-critical" />}
              <span className="text-tx-2">{c.field}</span>
              <span className="ml-auto font-mono text-tx-3">
                expected {c.expected} · found <span style={{ color: c.ok ? C.ok : C.critical }}>{c.found}</span>
              </span>
            </li>
          ))}
          <li className="pt-1 text-[10.5px] text-tx-3">ICAO 9303 check digits recomputed in your browser (weights 7-3-1).</li>
        </ul>
      ) : (
        <div className="mt-2 text-[11.5px] text-tx-3">Line 2 is not 44 characters — cannot validate.</div>
      )}
    </div>
  )
}

