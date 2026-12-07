/* Home-page hero: a 3D-projected intelligence network drawn on canvas.
 * Three modality clusters (email / voice / document) discover shared
 * entities and progressively correlate into one unified fraud-intelligence core.
 * Illustrative only — it visualises the method, not a live case. */
import { useEffect, useRef, useState } from 'react'
import { C, MOD_COLOR } from '@/lib/theme'
import { cn } from '@/lib/utils'

type Kind = 'core' | 'hub' | 'sat' | 'shared'
interface N {
  id: string
  kind: Kind
  x: number
  y: number
  z: number
  color: string
  label: string
  sub: string
  phase: number
}
interface E {
  a: number
  b: number
  stage: number
  color: string
  delay: number
}

const HUBS = [
  { id: 'email', label: 'Email intelligence', sub: 'Spoofed invoice · look-alike domain', color: MOD_COLOR.email, ang: -0.45, z: 0.12, sats: ['Sender domain', 'Reply-to', 'Origin IP', 'Invoice no.', 'Bank details', 'Display name', 'Message-ID'] },
  { id: 'voice', label: 'Voice intelligence', sub: 'Cloned CFO voice · urgent call', color: MOD_COLOR.voice, ang: Math.PI + 0.45, z: -0.12, sats: ['Caller ID', 'Voiceprint', 'Call time', 'Spoken account', 'Carrier', 'Pitch profile', 'Transcript'] },
  { id: 'document', label: 'Document intelligence', sub: 'Forged ID · tampered MRZ', color: MOD_COLOR.document, ang: Math.PI / 2, z: 0.1, sats: ['Passport no.', 'Face template', 'MRZ', 'Issuer', 'Holder name', 'Upload IP', 'EXIF data'] },
]
const SHARED = [
  { label: 'Beneficiary account', sub: 'Appears in email, call and document', links: [0, 1, 2], slot: [4, 3, 4] },
  { label: 'Phone number', sub: 'Callback number in email = caller ID', links: [0, 1], slot: [1, 0] },
  { label: 'Origin IP', sub: 'Mail relay IP = document upload IP', links: [0, 2], slot: [2, 5] },
  { label: 'Person · “K. Malik”', sub: 'Named signatory = forged ID holder', links: [0, 2], slot: [5, 4] },
]

function build() {
  const nodes: N[] = [{ id: 'core', kind: 'core', x: 0, y: 0, z: 0, color: C.cyan, label: 'Unified fraud intelligence', sub: 'One campaign · one risk score', phase: 0 }]
  const edges: E[] = []
  const satIdx: number[][] = []
  HUBS.forEach((h, hi) => {
    const R = 1.12
    const hx = Math.cos(h.ang) * R * 1.15
    const hy = Math.sin(h.ang) * R * 0.8
    const hz = h.z
    const hubI = nodes.length
    nodes.push({ id: h.id, kind: 'hub', x: hx, y: hy, z: hz, color: h.color, label: h.label, sub: h.sub, phase: hi })
    satIdx.push([])
    h.sats.forEach((s, si) => {
      // spread satellites on a small sphere (golden-angle spiral)
      const k = (si + 0.5) / h.sats.length
      const phi = Math.acos(1 - 2 * k)
      const t = si * 2.39996 + hi
      const r = 0.42 + (si % 3) * 0.05
      nodes.push({
        id: `${h.id}-${si}`,
        kind: 'sat',
        x: hx + Math.cos(t) * Math.sin(phi) * r,
        y: hy + Math.cos(phi) * r * 0.85,
        z: hz + Math.sin(t) * Math.sin(phi) * r,
        color: h.color,
        label: s,
        sub: `${h.label.split(' ')[0]} entity`,
        phase: si + hi * 2,
      })
      satIdx[hi].push(nodes.length - 1)
      edges.push({ a: hubI, b: nodes.length - 1, stage: 0, color: h.color, delay: si * 0.08 })
    })
  })
  SHARED.forEach((s, i) => {
    const pts = s.links.map((l) => nodes[1 + l * 8])
    const cx = pts.reduce((a, p) => a + p.x, 0) / pts.length
    const cy = pts.reduce((a, p) => a + p.y, 0) / pts.length
    const cz = pts.reduce((a, p) => a + p.z, 0) / pts.length
    const k = s.links.length === 3 ? 0.2 : 0.5
    const si = nodes.length
    nodes.push({ id: `shared-${i}`, kind: 'shared', x: cx * k, y: cy * k + (s.links.length === 3 ? -0.38 : 0), z: cz * k + (i % 2 ? 0.35 : -0.35), color: C.cyan, label: s.label, sub: s.sub, phase: i * 1.7 })
    s.links.forEach((l, j) => edges.push({ a: satIdx[l][s.slot[j]], b: si, stage: 1, color: C.cyan, delay: i * 0.18 + j * 0.06 }))
    edges.push({ a: si, b: 0, stage: 2, color: C.violet, delay: i * 0.12 })
  })
  HUBS.forEach((_, hi) => edges.push({ a: 1 + hi * 8, b: 0, stage: 2, color: C.violet, delay: 0.5 + hi * 0.1 }))
  const stars = Array.from({ length: 150 }, (_, i) => {
    const u = Math.sin(i * 12.9898) * 43758.5453
    const r1 = u - Math.floor(u)
    const v = Math.sin(i * 78.233) * 12345.678
    const r2 = v - Math.floor(v)
    const w = Math.sin(i * 39.425) * 24634.6345
    const r3 = w - Math.floor(w)
    const th = r1 * Math.PI * 2
    const ph = Math.acos(2 * r2 - 1)
    const rad = 1.6 + r3 * 1.4
    return { x: Math.sin(ph) * Math.cos(th) * rad * 1.3, y: Math.cos(ph) * rad * 0.8, z: Math.sin(ph) * Math.sin(th) * rad, s: 0.5 + r3 }
  })
  return { nodes, edges, stars }
}

const STAGES = ['Isolated signals', 'Shared entities found', 'Unified campaign'] as const
const DUR = [3200, 3600, 6200]

export function IntelNetwork3D({ reduced, className }: { reduced?: boolean; className?: string }) {
  const wrap = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const [stage, setStage] = useState(reduced ? 2 : 0)
  const [auto, setAuto] = useState(!reduced)
  const [hover, setHover] = useState<{ n: N; x: number; y: number } | null>(null)
  const st = useRef({ stage: reduced ? 2 : 0, stageAt: 0, mouse: [0, 0] as [number, number], hover: -1, proj: [] as { x: number; y: number; s: number; d: number }[] })
  const graph = useRef(build())

  useEffect(() => {
    st.current.stage = stage
    st.current.stageAt = performance.now()
  }, [stage])

  useEffect(() => {
    if (!auto) return
    const id = setTimeout(() => setStage((s) => (s + 1) % 3), DUR[stage])
    return () => clearTimeout(id)
  }, [stage, auto])

  useEffect(() => {
    const cv = canvas.current!
    const ctx = cv.getContext('2d')!
    let w = 0
    let h = 0
    let raf = 0
    let rot = 0.4
    let last = performance.now()
    const { nodes, edges, stars } = graph.current
    const vis = edges.map(() => 0)
    const nodeVis = nodes.map((n) => (n.kind === 'shared' || n.kind === 'core' ? 0 : 1))
    const signals: { e: number; t: number; speed: number }[] = []

    const resize = () => {
      const r = wrap.current!.getBoundingClientRect()
      w = r.width
      h = r.height
      const dpr = Math.min(2, window.devicePixelRatio || 1)
      cv.width = w * dpr
      cv.height = h * dpr
      cv.style.width = `${w}px`
      cv.style.height = `${h}px`
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }
    const ro = new ResizeObserver(resize)
    ro.observe(wrap.current!)
    resize()

    let labelColor = '#e6edf8'
    let fc = 0
    const frame = (now: number) => {
      if (fc++ % 30 === 0) labelColor = getComputedStyle(cv).getPropertyValue('--tx').trim() || labelColor
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      const S = st.current
      const since = (now - S.stageAt) / 1000
      if (!reduced) rot += dt
      const [mx, my] = S.mouse
      const ry = Math.sin(rot * 0.16) * 0.55 + mx * 0.3
      const rx = 0.12 + Math.sin(rot * 0.11) * 0.1 + my * 0.15
      const cy = Math.cos(ry), sy = Math.sin(ry), cx = Math.cos(rx), sx = Math.sin(rx)
      const scale = Math.min(w * (w < 640 ? 0.6 : 0.78), h) * 0.36
      const ox = w / 2, oy = h / 2

      // progressive formation
      edges.forEach((e, i) => {
        const target = e.stage <= S.stage && (e.stage < S.stage || since > e.delay) ? 1 : 0
        vis[i] += (target - vis[i]) * Math.min(1, dt * 3.2)
      })
      nodes.forEach((n, i) => {
        const target = n.kind === 'shared' ? (S.stage >= 1 ? 1 : 0) : n.kind === 'core' ? (S.stage >= 2 ? 1 : 0.18) : 1
        nodeVis[i] += (target - nodeVis[i]) * Math.min(1, dt * 3)
      })

      // project
      const t = now / 1000
      S.proj = nodes.map((n) => {
        const bob = reduced ? 0 : Math.sin(t * 0.9 + n.phase) * 0.025
        const x1 = n.x * cy - n.z * sy
        const z1 = n.x * sy + n.z * cy
        const y1 = (n.y + bob) * cx - z1 * sx
        const z2 = (n.y + bob) * sx + z1 * cx
        const p = 3.2 / (3.2 + z2)
        return { x: ox + x1 * scale * p, y: oy + y1 * scale * p, s: p, d: z2 }
      })
      const P = S.proj
      const hov = S.hover
      const linked = new Set<number>()
      if (hov >= 0) edges.forEach((e) => (e.a === hov || e.b === hov) && vis[edges.indexOf(e)] > 0.3 && (linked.add(e.a), linked.add(e.b)))

      ctx.clearRect(0, 0, w, h)
      const proj3 = (x: number, y: number, z: number) => {
        const x1 = x * cy - z * sy
        const z1 = x * sy + z * cy
        const y1 = y * cx - z1 * sx
        const z2 = y * sx + z1 * cx
        const p = 3.2 / (3.2 + z2)
        return { x: ox + x1 * scale * p, y: oy + y1 * scale * p, s: p }
      }
      // depth particles
      for (const st of stars) {
        const q = proj3(st.x, st.y, st.z)
        ctx.globalAlpha = Math.max(0.04, Math.min(0.4, (q.s - 0.5) * 0.6))
        ctx.fillStyle = '#9fb7e8'
        ctx.beginPath()
        ctx.arc(q.x, q.y, st.s * q.s, 0, Math.PI * 2)
        ctx.fill()
      }
      // orbit rings around the core
      ;[0.62, 1.45].forEach((R, ri) => {
        ctx.beginPath()
        for (let k = 0; k <= 64; k++) {
          const a = (k / 64) * Math.PI * 2 + (reduced ? 0 : t * (ri ? 0.03 : -0.05))
          const q = proj3(Math.cos(a) * R * 1.15, 0.02, Math.sin(a) * R)
          if (k === 0) ctx.moveTo(q.x, q.y)
          else ctx.lineTo(q.x, q.y)
        }
        ctx.strokeStyle = ri ? 'rgba(139,92,246,0.18)' : 'rgba(34,211,238,0.22)'
        ctx.globalAlpha = ri ? 1 : 0.4 + nodeVis[0] * 0.6
        ctx.setLineDash(ri ? [2, 6] : [])
        ctx.lineWidth = 1
        ctx.stroke()
        ctx.setLineDash([])
      })
      ctx.globalAlpha = 1

      // core glow
      const coreA = nodeVis[0]
      if (coreA > 0.2) {
        const g = ctx.createRadialGradient(P[0].x, P[0].y, 0, P[0].x, P[0].y, scale * 0.9)
        g.addColorStop(0, `rgba(34,211,238,${0.16 * coreA})`)
        g.addColorStop(0.5, `rgba(139,92,246,${0.06 * coreA})`)
        g.addColorStop(1, 'rgba(0,0,0,0)')
        ctx.fillStyle = g
        ctx.fillRect(0, 0, w, h)
      }

      // edges
      edges.forEach((e, i) => {
        const v = vis[i]
        if (v < 0.02) return
        const A = P[e.a], B = P[e.b]
        const depth = Math.max(0.25, Math.min(1, ((A.s + B.s) / 2 - 0.6) * 1.6))
        const hl = hov >= 0 && (e.a === hov || e.b === hov)
        const dim = hov >= 0 && !hl ? 0.35 : 1
        const ex = A.x + (B.x - A.x) * v, ey = A.y + (B.y - A.y) * v
        ctx.strokeStyle = e.color
        ctx.globalAlpha = (e.stage === 0 ? 0.45 : 0.6) * depth * dim + (hl ? 0.35 : 0)
        ctx.lineWidth = (e.stage === 2 ? 1.4 : 1) * (hl ? 1.8 : 1)
        ctx.beginPath()
        ctx.moveTo(A.x, A.y)
        ctx.lineTo(ex, ey)
        ctx.stroke()
      })
      ctx.globalAlpha = 1

      // signals
      if (!reduced) {
        if (Math.random() < dt * 9) {
          const live = edges.map((_, i) => i).filter((i) => vis[i] > 0.95)
          if (live.length) signals.push({ e: live[(Math.random() * live.length) | 0], t: 0, speed: 0.5 + Math.random() * 0.5 })
        }
        for (let i = signals.length - 1; i >= 0; i--) {
          const sg = signals[i]
          sg.t += dt * sg.speed
          if (sg.t >= 1) {
            signals.splice(i, 1)
            continue
          }
          const e = edges[sg.e]
          const A = P[e.a], B = P[e.b]
          const x = A.x + (B.x - A.x) * sg.t, y = A.y + (B.y - A.y) * sg.t
          const a = Math.sin(sg.t * Math.PI)
          ctx.fillStyle = e.stage === 0 ? e.color : '#bff6ff'
          ctx.globalAlpha = a
          ctx.shadowColor = e.color
          ctx.shadowBlur = 10
          ctx.beginPath()
          ctx.arc(x, y, e.stage === 0 ? 1.6 : 2.2, 0, Math.PI * 2)
          ctx.fill()
        }
        ctx.shadowBlur = 0
        ctx.globalAlpha = 1
      }

      // nodes, back to front
      const order = nodes.map((_, i) => i).sort((a, b) => P[b].d - P[a].d)
      for (const i of order) {
        const n = nodes[i]
        const p = P[i]
        const v = nodeVis[i]
        if (v < 0.03) continue
        const base = n.kind === 'core' ? 13 : n.kind === 'hub' ? 9 : n.kind === 'shared' ? 6 : 3.2
        const pulse = n.kind === 'shared' || n.kind === 'core' ? 1 + Math.sin(t * 2.2 + n.phase) * 0.08 : 1
        const r = base * p.s * pulse * (n.kind === 'shared' ? 0.6 + v * 0.4 : 1) * (hov === i ? 1.35 : 1)
        const depth = Math.max(0.3, Math.min(1, (p.s - 0.6) * 1.8))
        const dim = hov >= 0 && hov !== i && !linked.has(i) ? 0.4 : 1
        ctx.globalAlpha = v * depth * dim
        if (n.kind !== 'sat') {
          ctx.shadowColor = n.color
          ctx.shadowBlur = n.kind === 'core' ? 28 : 16
        }
        if (n.kind === 'core') {
          const g = ctx.createRadialGradient(p.x - r * 0.3, p.y - r * 0.3, 0, p.x, p.y, r)
          g.addColorStop(0, '#e0fbff')
          g.addColorStop(0.45, C.cyan)
          g.addColorStop(1, C.violet)
          ctx.fillStyle = g
        } else if (n.kind === 'hub') {
          const g = ctx.createRadialGradient(p.x - r * 0.3, p.y - r * 0.3, 0, p.x, p.y, r)
          g.addColorStop(0, '#ffffff')
          g.addColorStop(0.35, n.color)
          g.addColorStop(1, `${n.color}88`)
          ctx.fillStyle = g
        } else ctx.fillStyle = n.color
        ctx.beginPath()
        ctx.arc(p.x, p.y, r, 0, Math.PI * 2)
        ctx.fill()
        ctx.shadowBlur = 0
        if (n.kind === 'shared' || n.kind === 'core') {
          ctx.strokeStyle = n.kind === 'core' ? C.cyan : '#bff6ff'
          ctx.globalAlpha = v * depth * dim * 0.45
          ctx.lineWidth = 1
          ctx.beginPath()
          ctx.arc(p.x, p.y, r + 4 + Math.sin(t * 2 + n.phase) * 1.5, 0, Math.PI * 2)
          ctx.stroke()
        }
        // persistent labels only for hubs and the core
        if ((n.kind === 'hub' || (n.kind === 'core' && v > 0.6)) && hov !== i) {
          ctx.globalAlpha = (n.kind === 'core' ? v : 1) * Math.max(0.5, depth) * dim
          ctx.font = `600 ${n.kind === 'core' ? 12.5 : 12}px Inter Variable, ui-sans-serif, sans-serif`
          ctx.textAlign = 'center'
          ctx.fillStyle = labelColor
          ctx.fillText(n.label, p.x, p.y + r + 17)
        }
      }
      ctx.globalAlpha = 1
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
    }
  }, [reduced])

  const onMove = (ev: React.PointerEvent) => {
    const r = wrap.current!.getBoundingClientRect()
    const x = ev.clientX - r.left
    const y = ev.clientY - r.top
    st.current.mouse = [(x / r.width - 0.5) * 2, (y / r.height - 0.5) * 2]
    let best = -1
    let bd = 18 * 18
    st.current.proj.forEach((p, i) => {
      const n = graph.current.nodes[i]
      if ((n.kind === 'shared' && st.current.stage < 1) || (n.kind === 'core' && st.current.stage < 2)) return
      const d = (p.x - x) ** 2 + (p.y - y) ** 2
      if (d < bd) {
        bd = d
        best = i
      }
    })
    st.current.hover = best
    setHover(best >= 0 ? { n: graph.current.nodes[best], x: st.current.proj[best].x, y: st.current.proj[best].y } : null)
  }

  return (
    <div className={cn('relative', className)}>
      <div
        ref={wrap}
        className={cn('absolute inset-0', hover && 'cursor-pointer')}
        onPointerMove={onMove}
        onPointerLeave={() => {
          st.current.mouse = [0, 0]
          st.current.hover = -1
          setHover(null)
        }}
      >
        <canvas ref={canvas} className="block" aria-label="Animated network: email, voice and document intelligence correlate through shared entities into one unified fraud-intelligence core" role="img" />
        {hover && (
          <div className="pointer-events-none absolute z-10 w-max max-w-[220px] -translate-x-1/2 rounded-xl border border-line-strong bg-surface/95 px-3 py-2 shadow-xl backdrop-blur" style={{ left: hover.x, top: hover.y + 16 }}>
            <div className="flex items-center gap-1.5 text-[12px] font-semibold text-tx">
              <span className="size-2 rounded-full" style={{ background: hover.n.color }} />
              {hover.n.label}
            </div>
            <div className="mt-0.5 text-[11px] leading-snug text-tx-3">{hover.n.sub}</div>
          </div>
        )}
      </div>
      <div className="absolute inset-x-0 bottom-2 flex justify-center">
        <div className="flex items-center gap-1 rounded-full border border-line bg-surface/70 p-1 backdrop-blur">
          {STAGES.map((s, i) => (
            <button
              key={s}
              onClick={() => {
                setAuto(false)
                setStage(i)
              }}
              className={cn('relative h-7 rounded-full px-3 text-[11.5px] font-medium transition-colors', i === stage ? 'bg-cyan/15 text-cyan' : i < stage ? 'text-tx-2' : 'text-tx-3 hover:text-tx-2')}
            >
              {i + 1}. {s}
            </button>
          ))}
          <button onClick={() => setAuto(!auto)} className="h-7 rounded-full px-2.5 text-[11px] text-tx-3 hover:text-tx" aria-label={auto ? 'Pause' : 'Play'}>
            {auto ? '❚❚' : '▶'}
          </button>
        </div>
      </div>
    </div>
  )
}
