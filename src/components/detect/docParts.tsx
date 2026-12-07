import { useRef } from 'react'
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

export function Overlay({ doc, opacity, kinds, selected, onSelect, mode }: { doc: DocumentAnalysis; opacity: number; kinds: DocRegion['kind'][]; selected: string | null; onSelect: (id: string) => void; mode: 'heat' | 'boxes' }) {
  const regions = doc.regions.filter((r) => kinds.includes(r.kind))
  return (
    <svg viewBox="0 0 1000 620" className="absolute inset-0 h-full w-full">
      <defs>
        {regions.map((r) => (
          <radialGradient key={r.id} id={`heat-${r.id}`}>
            <stop offset="0" stopColor={r.score > 0.7 ? '#ff2d55' : r.score > 0.55 ? '#ff9f43' : '#ffd166'} stopOpacity={0.95} />
            <stop offset="0.6" stopColor={r.score > 0.7 ? '#ff2d55' : '#ff9f43'} stopOpacity={0.35} />
            <stop offset="1" stopColor="#ff9f43" stopOpacity={0} />
          </radialGradient>
        ))}
        <filter id="heat-blur">
          <feGaussianBlur stdDeviation="14" />
        </filter>
      </defs>
      {mode === 'heat' && (
        <g style={{ mixBlendMode: 'multiply' }} opacity={opacity} filter="url(#heat-blur)">
          {regions.map((r) => (
            <motion.ellipse key={r.id} cx={r.x + r.w / 2} cy={r.y + r.h / 2} rx={r.w / 2 + 30} ry={r.h / 2 + 30} fill={`url(#heat-${r.id})`} initial={{ opacity: 0 }} animate={{ opacity: r.score }} transition={{ duration: 0.8 }} />
          ))}
        </g>
      )}
      {regions.map((r, i) => {
        const sel = r.id === selected
        const c = KIND_COLOR[r.kind]
        return (
          <g key={r.id} className="cursor-pointer" onClick={() => onSelect(r.id)}>
            <motion.rect x={r.x} y={r.y} width={r.w} height={r.h} rx={6} fill={sel ? `${c}22` : 'transparent'} stroke={c} strokeWidth={sel ? 4 : 2.5} strokeDasharray={sel ? undefined : '10 6'} initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: mode === 'boxes' || sel ? 1 : opacity }} transition={{ delay: 0.15 + i * 0.12 }} style={{ transformOrigin: `${r.x + r.w / 2}px ${r.y + r.h / 2}px` }} />
            <motion.g initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.3 + i * 0.12 }}>
              <rect x={r.x} y={Math.max(0, r.y - 28)} width={r.label.length * 10.5 + 56} height={24} rx={4} fill={c} />
              <text x={r.x + 8} y={Math.max(17, r.y - 11)} fontSize={15} fontWeight={700} fill="#060910" fontFamily="JetBrains Mono Variable, monospace">
                {r.label} {r.score.toFixed(2)}
              </text>
            </motion.g>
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

