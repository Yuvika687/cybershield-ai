import { useEffect, useRef } from 'react'
import type { AudioRegion } from '@/domain/types'
import { ramp, type Spectrogram } from './audio'
import { C } from '@/lib/theme'

/**
 * Canvas spectrogram synchronised with playback. Region boxes mark the
 * time–frequency areas that drove the detector (labelled demo findings).
 */
export function SpectrogramView({ spec, regions = [], time = 0, selected, onSelect, height = 180, reveal = 1, view, className }: {
  spec: Spectrogram | null
  regions?: AudioRegion[]
  time?: number
  selected?: string | null
  onSelect?: (id: string | null) => void
  height?: number
  /** 0..1 — progressive scan reveal */
  reveal?: number
  /** visible time window [start, end] in seconds (zoom) */
  view?: [number, number]
  className?: string
}) {
  const baseRef = useRef<HTMLCanvasElement>(null)
  const overRef = useRef<HTMLCanvasElement>(null)
  const maxHz = spec ? Math.min(8000, spec.sampleRate / 2) : 8000
  const v0 = view?.[0] ?? 0
  const v1 = view?.[1] ?? spec?.duration ?? 1

  // static spectrogram image
  useEffect(() => {
    const c = baseRef.current
    if (!c || !spec) return
    const w = c.clientWidth
    const h = c.clientHeight
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    c.width = Math.floor(w * dpr)
    c.height = Math.floor(h * dpr)
    const ctx = c.getContext('2d')!
    const img = ctx.createImageData(c.width, c.height)
    const binMax = Math.floor((maxHz / (spec.sampleRate / 2)) * spec.bins)
    for (let x = 0; x < c.width; x++) {
      const t = v0 + (x / c.width) * (v1 - v0)
      const f = Math.min(spec.frames - 1, Math.max(0, Math.floor((t / spec.duration) * spec.frames)))
      for (let y = 0; y < c.height; y++) {
        const b = Math.floor((1 - y / c.height) * binMax)
        const v = spec.data[f * spec.bins + b]
        const [r, g, bl] = ramp(Math.pow(v, 1.6))
        const k = (y * c.width + x) * 4
        img.data[k] = r
        img.data[k + 1] = g
        img.data[k + 2] = bl
        img.data[k + 3] = 255
      }
    }
    ctx.putImageData(img, 0, 0)
  }, [spec, maxHz, v0, v1, height])

  // overlay: regions, playhead, reveal mask
  useEffect(() => {
    const c = overRef.current
    if (!c || !spec) return
    const w = c.clientWidth
    const h = c.clientHeight
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    c.width = Math.floor(w * dpr)
    c.height = Math.floor(h * dpr)
    const ctx = c.getContext('2d')!
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, w, h)
    const tx = (t: number) => ((t - v0) / (v1 - v0)) * w
    const fy = (hz: number) => h - (Math.min(hz, maxHz) / maxHz) * h
    if (reveal < 1) {
      ctx.fillStyle = 'rgba(6,9,16,0.92)'
      ctx.fillRect(w * reveal, 0, w * (1 - reveal), h)
      ctx.fillStyle = C.cyan
      ctx.fillRect(w * reveal - 1, 0, 2, h)
      const g = ctx.createLinearGradient(w * reveal - 40, 0, w * reveal, 0)
      g.addColorStop(0, 'rgba(34,211,238,0)')
      g.addColorStop(1, 'rgba(34,211,238,0.25)')
      ctx.fillStyle = g
      ctx.fillRect(w * reveal - 40, 0, 40, h)
    }
    for (const r of regions) {
      const x0 = tx(r.start)
      const x1 = tx(r.end)
      if (x1 < 0 || x0 > w || tx(r.start) > w * reveal) continue
      const y0 = fy(r.band[1])
      const y1 = fy(r.band[0])
      const sel = r.id === selected
      ctx.strokeStyle = sel ? C.cyan : C.critical
      ctx.lineWidth = sel ? 2 : 1.2
      ctx.setLineDash(sel ? [] : [4, 3])
      ctx.strokeRect(x0, y0, x1 - x0, y1 - y0)
      ctx.fillStyle = sel ? 'rgba(34,211,238,0.12)' : 'rgba(240,82,101,0.08)'
      ctx.fillRect(x0, y0, x1 - x0, y1 - y0)
      ctx.setLineDash([])
      ctx.font = '600 10px "JetBrains Mono Variable", monospace'
      const label = `${r.label} · ${r.attribution.toFixed(2)}`
      const tw = ctx.measureText(label).width
      ctx.fillStyle = sel ? C.cyan : C.critical
      ctx.fillRect(x0, Math.max(0, y0 - 15), tw + 8, 14)
      ctx.fillStyle = '#060910'
      ctx.fillText(label, x0 + 4, Math.max(10, y0 - 4))
    }
    // frequency gridlines
    ctx.fillStyle = 'rgba(241,245,252,0.55)'
    ctx.font = '9px "JetBrains Mono Variable", monospace'
    for (const hz of [1000, 2000, 4000, 6000, 8000]) {
      if (hz > maxHz) continue
      const y = fy(hz)
      ctx.fillStyle = 'rgba(241,245,252,0.08)'
      ctx.fillRect(0, y, w, 1)
      ctx.fillStyle = 'rgba(241,245,252,0.55)'
      ctx.fillText(`${hz / 1000}k`, 4, y + 10)
    }
    if (time > v0 && time < v1) {
      ctx.fillStyle = '#fff'
      ctx.fillRect(tx(time) - 0.5, 0, 1.5, h)
    }
  }, [spec, regions, time, selected, reveal, maxHz, v0, v1, height])

  return (
    <div className={className} style={{ position: 'relative', height }}>
      <canvas ref={baseRef} className="absolute inset-0 h-full w-full rounded-lg" />
      <canvas
        ref={overRef}
        className="absolute inset-0 h-full w-full cursor-pointer"
        onClick={(e) => {
          if (!spec || !onSelect) return
          const r = e.currentTarget.getBoundingClientRect()
          const t = v0 + ((e.clientX - r.left) / r.width) * (v1 - v0)
          const hz = (1 - (e.clientY - r.top) / r.height) * maxHz
          const hit = regions.find((g) => t >= g.start && t <= g.end && hz >= g.band[0] - 300 && hz <= g.band[1] + 300)
          onSelect(hit?.id ?? null)
        }}
      />
      {!spec && <div className="skeleton absolute inset-0" />}
    </div>
  )
}
