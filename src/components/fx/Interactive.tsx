/* Small interaction primitives: 3D tilt cards, magnetic buttons, reveal-on-scroll,
 * and an animated counter. All of them become static under reduced motion. */
import { useEffect, useRef, useState, type HTMLAttributes, type ReactNode } from 'react'
import { animate, motion, useInView, useMotionValue, useSpring, useTransform } from 'motion/react'
import { useApp } from '@/store/app'
import { cn } from '@/lib/utils'

const useReduced = () => useApp((s) => s.settings.reducedMotion)

/** Card that tilts toward the pointer in 3D and carries a moving glare. */
export function Tilt({ children, className, max = 9, glare = true, ...rest }: HTMLAttributes<HTMLDivElement> & { max?: number; glare?: boolean }) {
  const reduced = useReduced()
  const ref = useRef<HTMLDivElement>(null)
  const px = useMotionValue(0.5)
  const py = useMotionValue(0.5)
  const sx = useSpring(px, { stiffness: 220, damping: 22 })
  const sy = useSpring(py, { stiffness: 220, damping: 22 })
  const rotateY = useTransform(sx, [0, 1], [-max, max])
  const rotateX = useTransform(sy, [0, 1], [max, -max])
  const gx = useTransform(sx, (v) => `${v * 100}%`)
  const gy = useTransform(sy, (v) => `${v * 100}%`)
  const glareBg = useTransform([gx, gy] as never, ([x, y]: string[]) => `radial-gradient(420px circle at ${x} ${y}, rgba(255,255,255,.13), transparent 45%)`)

  return (
    <motion.div
      ref={ref}
      onPointerMove={(e) => {
        if (reduced || e.pointerType !== 'mouse') return
        const r = ref.current!.getBoundingClientRect()
        px.set((e.clientX - r.left) / r.width)
        py.set((e.clientY - r.top) / r.height)
      }}
      onPointerLeave={() => {
        px.set(0.5)
        py.set(0.5)
      }}
      style={reduced ? undefined : { rotateX, rotateY, transformPerspective: 900 }}
      className={cn('relative [transform-style:preserve-3d]', className)}
      {...(rest as object)}
    >
      {children}
      {glare && !reduced && <motion.div aria-hidden className="pointer-events-none absolute inset-0 rounded-[inherit]" style={{ background: glareBg }} />}
    </motion.div>
  )
}

/** Pulls its child toward the pointer when the pointer is close (bigger effective target — Fitts's law). */
export function Magnetic({ children, strength = 0.35, className }: { children: ReactNode; strength?: number; className?: string }) {
  const reduced = useReduced()
  const ref = useRef<HTMLDivElement>(null)
  const x = useSpring(0, { stiffness: 260, damping: 18 })
  const y = useSpring(0, { stiffness: 260, damping: 18 })
  return (
    <motion.div
      ref={ref}
      className={cn('inline-block', className)}
      style={{ x, y }}
      onPointerMove={(e) => {
        if (reduced || e.pointerType !== 'mouse') return
        const r = ref.current!.getBoundingClientRect()
        x.set((e.clientX - (r.left + r.width / 2)) * strength)
        y.set((e.clientY - (r.top + r.height / 2)) * strength)
      }}
      onPointerLeave={() => {
        x.set(0)
        y.set(0)
      }}
    >
      {children}
    </motion.div>
  )
}

/** Fades and lifts content in when it scrolls into view. */
export function Reveal({ children, delay = 0, y = 24, className }: { children: ReactNode; delay?: number; y?: number; className?: string }) {
  const reduced = useReduced()
  return (
    <motion.div
      className={className}
      initial={reduced ? false : { opacity: 0, y, filter: 'blur(6px)' }}
      whileInView={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
      viewport={{ once: true, margin: '-80px' }}
      transition={{ duration: 0.75, delay, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </motion.div>
  )
}

/** Counts up to `value` once visible. */
export function CountUp({ value, format = (v) => Math.round(v).toLocaleString('en-IN'), duration = 1.6, className }: { value: number; format?: (v: number) => string; duration?: number; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null)
  const inView = useInView(ref, { once: true })
  const reduced = useReduced()
  const [v, setV] = useState(reduced ? value : 0)
  useEffect(() => {
    if (!inView) return
    if (reduced) return setV(value)
    const c = animate(0, value, { duration, ease: [0.22, 1, 0.36, 1], onUpdate: setV })
    return () => c.stop()
  }, [inView, value, duration, reduced])
  return (
    <span ref={ref} className={cn('num', className)}>
      {format(v)}
    </span>
  )
}

/** Text whose letters rise in one after another. */
export function SplitText({ text, className, delay = 0 }: { text: string; className?: string; delay?: number }) {
  const reduced = useReduced()
  return (
    <span className={className} aria-label={text}>
      {text.split(' ').map((w, wi, arr) => (
        <span key={wi} aria-hidden className="inline-block overflow-hidden pb-[0.08em] align-bottom">
          <motion.span
            className="inline-block"
            initial={reduced ? false : { y: '105%' }}
            animate={{ y: 0 }}
            transition={{ duration: 0.85, delay: delay + wi * 0.06, ease: [0.22, 1, 0.36, 1] }}
          >
            {w}
            {wi < arr.length - 1 ? ' ' : ''}
          </motion.span>
        </span>
      ))}
    </span>
  )
}
