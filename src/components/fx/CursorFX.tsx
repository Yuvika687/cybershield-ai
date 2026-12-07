/* Global pointer effects.
 * - A soft glow + trailing ring that follow the pointer (fine pointers only).
 *   The native cursor stays visible, so nothing about clicking changes.
 * - The ring grows over anything clickable and shows a label when an element
 *   carries data-cursor="…".
 * - Any element with the `.spotlight` class receives --mx / --my (pointer position
 *   inside it), which the CSS uses for a light that follows the mouse on glass.
 * Disabled for touch devices and for reduced motion. */
import { useEffect, useRef, useState } from 'react'
import { useApp } from '@/store/app'

const CLICKABLE = 'a,button,[role="button"],[role="tab"],input,select,textarea,label,[data-cursor]'

export function CursorFX() {
  const reduced = useApp((s) => s.settings.reducedMotion)
  const ring = useRef<HTMLDivElement>(null)
  const glow = useRef<HTMLDivElement>(null)
  const [label, setLabel] = useState<string | null>(null)
  const [enabled, setEnabled] = useState(false)

  useEffect(() => {
    const mq = window.matchMedia('(pointer: fine) and (prefers-reduced-motion: no-preference)')
    const set = () => setEnabled(mq.matches && !reduced)
    set()
    mq.addEventListener('change', set)
    return () => mq.removeEventListener('change', set)
  }, [reduced])

  // spotlight vars work even when the cursor ring is off (they are cheap and static-safe)
  useEffect(() => {
    let last: HTMLElement | null = null
    const onMove = (e: PointerEvent) => {
      const t = e.target as Element | null
      const el = t?.closest?.('.spotlight') as HTMLElement | null
      if (last && last !== el) last.style.removeProperty('--spot')
      if (el) {
        const r = el.getBoundingClientRect()
        el.style.setProperty('--mx', `${e.clientX - r.left}px`)
        el.style.setProperty('--my', `${e.clientY - r.top}px`)
        el.style.setProperty('--spot', '1')
      }
      last = el
    }
    window.addEventListener('pointermove', onMove, { passive: true })
    return () => window.removeEventListener('pointermove', onMove)
  }, [])

  useEffect(() => {
    if (!enabled) return
    let x = innerWidth / 2
    let y = innerHeight / 2
    let rx = x
    let ry = y
    let gx = x
    let gy = y
    let raf = 0
    let hover = false
    let down = false
    let visible = false
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return
      x = e.clientX
      y = e.clientY
      if (!visible) {
        visible = true
        rx = gx = x
        ry = gy = y
        ring.current?.style.setProperty('opacity', '1')
        glow.current?.style.setProperty('opacity', '1')
      }
      const t = (e.target as Element | null)?.closest?.(CLICKABLE) as HTMLElement | null
      hover = !!t
      const l = t?.dataset.cursor ?? null
      setLabel((p) => (p === l ? p : l))
    }
    const onDown = () => (down = true)
    const onUp = () => (down = false)
    const onLeave = () => {
      visible = false
      ring.current?.style.setProperty('opacity', '0')
      glow.current?.style.setProperty('opacity', '0')
    }
    const tick = () => {
      rx += (x - rx) * 0.22
      ry += (y - ry) * 0.22
      gx += (x - gx) * 0.08
      gy += (y - gy) * 0.08
      const s = (hover ? 1.9 : 1) * (down ? 0.8 : 1)
      if (ring.current) {
        ring.current.style.transform = `translate3d(${rx}px, ${ry}px, 0) translate(-50%, -50%) scale(${s})`
        ring.current.dataset.hover = hover ? '1' : '0'
      }
      if (glow.current) glow.current.style.transform = `translate3d(${gx}px, ${gy}px, 0) translate(-50%, -50%)`
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    window.addEventListener('pointermove', onMove, { passive: true })
    window.addEventListener('pointerdown', onDown)
    window.addEventListener('pointerup', onUp)
    document.documentElement.addEventListener('mouseleave', onLeave)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerdown', onDown)
      window.removeEventListener('pointerup', onUp)
      document.documentElement.removeEventListener('mouseleave', onLeave)
    }
  }, [enabled])

  if (!enabled) return null
  return (
    <>
      <div ref={glow} aria-hidden className="cursor-glow" />
      <div ref={ring} aria-hidden className="cursor-ring">
        {label && <span className="cursor-label">{label}</span>}
      </div>
    </>
  )
}
