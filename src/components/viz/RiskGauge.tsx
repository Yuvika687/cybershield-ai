import { motion, useSpring, useTransform } from 'motion/react'
import { useEffect } from 'react'
import { C } from '@/lib/theme'

const START = -120
const END = 120
const polar = (cx: number, cy: number, r: number, deg: number) => {
  const a = ((deg - 90) * Math.PI) / 180
  return { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) }
}
const arc = (cx: number, cy: number, r: number, a0: number, a1: number) => {
  const s = polar(cx, cy, r, a0)
  const e = polar(cx, cy, r, a1)
  return `M${s.x},${s.y} A${r},${r} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${e.x},${e.y}`
}

/** Animated fused-probability gauge with threshold ticks. */
export function RiskGauge({ value, size = 220, label = 'Campaign fraud probability', sub, threshold, assessed = true }: { value: number; size?: number; label?: string; sub?: string; threshold?: number; assessed?: boolean }) {
  const spring = useSpring(0, { stiffness: 60, damping: 18 })
  useEffect(() => {
    spring.set(assessed ? value : 0)
  }, [value, assessed, spring])
    const text = useTransform(spring, (v) => (assessed ? `${Math.round(v * 100)}` : '—'))
  const cx = size / 2
  const cy = size / 2 + 8
  const r = size / 2 - 18
  const zones: [number, number, string][] = [
    [0, 0.4, C.ok],
    [0.4, 0.7, C.warn],
    [0.7, 0.85, C.high],
    [0.85, 1, C.critical],
  ]
  const color = value >= 0.85 ? C.critical : value >= 0.7 ? C.high : value >= 0.4 ? C.warn : C.ok
  const progress = useTransform(spring, (v) => arc(cx, cy, r, START, START + Math.max(0.001, (END - START) * v)))
  return (
    <div className="relative" style={{ width: size, height: size * 0.82 }} role="meter" aria-valuenow={Math.round(value * 100)} aria-valuemin={0} aria-valuemax={100} aria-label={label}>
      <svg width={size} height={size * 0.82} viewBox={`0 0 ${size} ${size * 0.82}`}>
        <defs>
          <filter id="g-glow" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="4" />
          </filter>
        </defs>
        {zones.map(([a, b, c]) => (
          <path key={a} d={arc(cx, cy, r + 10, START + (END - START) * a + 0.8, START + (END - START) * b - 0.8)} stroke={c} strokeOpacity={0.55} strokeWidth={2} fill="none" />
        ))}
        <path d={arc(cx, cy, r, START, END)} stroke="var(--surface-3)" strokeWidth={10} fill="none" strokeLinecap="round" />
        {assessed && (
          <>
            <motion.path d={progress} stroke={color} strokeWidth={10} fill="none" strokeLinecap="round" filter="url(#g-glow)" opacity={0.45} />
            <motion.path d={progress} stroke={color} strokeWidth={10} fill="none" strokeLinecap="round" />
          </>
        )}
        {Array.from({ length: 21 }, (_, i) => {
          const a = START + ((END - START) * i) / 20
          const p1 = polar(cx, cy, r - 12, a)
          const p2 = polar(cx, cy, r - (i % 5 === 0 ? 20 : 16), a)
          return <line key={i} x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y} stroke="var(--tx-3)" strokeOpacity={i % 5 === 0 ? 0.7 : 0.3} strokeWidth={1} />
        })}
        {threshold != null && (() => {
          const a = START + (END - START) * threshold
          const p1 = polar(cx, cy, r + 16, a)
          const p2 = polar(cx, cy, r - 6, a)
          return <line x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y} stroke={C.text} strokeWidth={1.5} strokeDasharray="2 2" />
        })()}
      </svg>
      <div className="absolute inset-x-0 text-center" style={{ top: cy - 34 }}>
        <div className="font-display text-[34px] font-semibold leading-none tracking-[-0.03em] text-tx">
          <motion.span className="num">{text}</motion.span>
          {assessed && <span className="text-[16px] text-tx-3">%</span>}
        </div>
        <div className="mt-1 text-[10.5px] uppercase tracking-[.12em] text-tx-3">{sub ?? (assessed ? 'P* fused' : 'Unassessed')}</div>
      </div>
    </div>
  )
}
