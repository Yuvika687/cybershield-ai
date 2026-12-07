/* Home hero, rendered in real 3D (three.js via react-three-fiber).
 *
 * A refractive glass shield in a chrome bezel. Three orbits carry the
 * email / voice / document signals; each periodically sends a packet into
 * the correlated core inside the glass — the Cross-Modal Correlation idea
 * from the report, kept deliberately minimal.
 *
 * Interaction: the camera follows the pointer, the shield grows on hover, a
 * click fires a shockwave, and the scene drifts with scroll. Rendering stops
 * off-screen and drops resolution on slow GPUs. */
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Environment, Float, Lightformer, PerformanceMonitor, Sparkles, Trail } from '@react-three/drei'
import { Bloom, EffectComposer, Vignette } from '@react-three/postprocessing'
import * as THREE from 'three'
import { MOD_COLOR } from '@/lib/theme'

const CHANNELS = [
  { key: 'email', label: 'Email', p: 0.7, color: MOD_COLOR.email, r: 1.95, tilt: [1.3, 0.14, 0], speed: 0.24 },
  { key: 'voice', label: 'Voice', p: 0.65, color: MOD_COLOR.voice, r: 2.25, tilt: [1.3, -0.14, 0], speed: -0.19 },
  { key: 'document', label: 'Document', p: 0.6, color: MOD_COLOR.document, r: 2.55, tilt: [1.3, 0, 0.16], speed: 0.15 },
] as const

/* ------------------------------- shield ------------------------------- */
function shieldShape() {
  const s = new THREE.Shape()
  s.moveTo(0, 1.42)
  s.bezierCurveTo(0.45, 1.22, 0.8, 1.12, 1.15, 1.08)
  s.lineTo(1.15, 0.2)
  s.bezierCurveTo(1.15, -0.65, 0.6, -1.18, 0, -1.5)
  s.bezierCurveTo(-0.6, -1.18, -1.15, -0.65, -1.15, 0.2)
  s.lineTo(-1.15, 1.08)
  s.bezierCurveTo(-0.8, 1.12, -0.45, 1.22, 0, 1.42)
  return s
}

function buildShield() {
  const shape = shieldShape()
  const body = new THREE.ExtrudeGeometry(shape, { depth: 0.22, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.06, bevelSegments: 10, curveSegments: 96 })
  body.computeBoundingBox()
  const center = new THREE.Vector3()
  body.boundingBox!.getCenter(center)
  body.center()
  const pts = (k: number) => shape.getSpacedPoints(240).map((p) => new THREE.Vector2((p.x - center.x) * k, (p.y - center.y) * k))
  const v3 = (k: number, z: number) => pts(k).map((p) => new THREE.Vector3(p.x, p.y, z))
  const rim = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(v3(1.035, 0), true), 480, 0.03, 16, true)
  const halo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(v3(1.12, -0.05), true), 480, 0.008, 8, true)
  const face = new THREE.ShapeGeometry(new THREE.Shape(pts(0.97)), 64)
  const inset = new THREE.BufferGeometry().setFromPoints(v3(0.86, 0.22))
  return { body, rim, halo, face, inset }
}

/* Face: a soft scan line sweeping down the shield. */
const FACE_VS = /* glsl */ `
varying vec2 vP;
void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`
const FACE_FS = /* glsl */ `
uniform float uTime; uniform float uHover; uniform vec3 uA; uniform vec3 uB;
varying vec2 vP;
void main() {
  float sy = 1.55 - mod(uTime * 0.55, 3.6);
  float scan = exp(-pow((vP.y - sy) * 5.0, 2.0));
  float trail = smoothstep(0.0, 0.9, vP.y - sy) * (1.0 - smoothstep(0.0, 0.9, vP.y - sy)) ;
  float fade = 1.0 - smoothstep(0.3, 1.5, length(vP * vec2(1.0, 0.85)));
  vec3 col = mix(uA, uB, clamp(vP.y * 0.4 + 0.5, 0.0, 1.0));
  float alpha = (scan * 0.1 + trail * 0.025) * (0.4 + fade); // hex grid removed: only a soft scan glow remains
  gl_FragColor = vec4(col * (1.0 + scan * 1.6), alpha);
}`

/* Rim: two bright pulses of light chasing each other round the edge. */
const RIM_VS = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`
const RIM_FS = /* glsl */ `
uniform float uTime; uniform float uHover; uniform vec3 uA; uniform vec3 uB;
varying vec2 vUv;
void main() {
  float u = vUv.x;
  float c1 = pow(smoothstep(0.75, 1.0, fract(u - uTime * 0.12)), 3.0);
  float c2 = pow(smoothstep(0.75, 1.0, fract(u - uTime * 0.12 + 0.5)), 3.0);
  float c = max(c1, c2);
  vec3 base = mix(uA, uB, 0.5 + 0.5 * sin(u * 6.2831 * 2.0 + uTime * 0.4));
  vec3 col = base * (0.75 + 0.35 * uHover) + vec3(1.0) * c * 2.2;
  gl_FragColor = vec4(col, 1.0);
}`

/** Rotating HUD around the core: segmented arcs + tick ring. */
function Hud({ reduced }: { reduced: boolean }) {
  const outer = useRef<THREE.Group>(null)
  const inner = useRef<THREE.Group>(null)
  const ticks = useMemo(() => {
    const pts: THREE.Vector3[] = []
    for (let i = 0; i < 60; i++) {
      const a = (i / 60) * Math.PI * 2
      const l = i % 5 === 0 ? 0.6 : 0.565
      pts.push(new THREE.Vector3(Math.cos(a) * 0.54, Math.sin(a) * 0.54, 0), new THREE.Vector3(Math.cos(a) * l, Math.sin(a) * l, 0))
    }
    return new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: '#67e8f9', transparent: true, opacity: 0.4, toneMapped: false }))
  }, [])
  useFrame((_, dt) => {
    if (reduced) return
    if (outer.current) outer.current.rotation.z -= dt * 0.25
    if (inner.current) inner.current.rotation.z += dt * 0.6
  })
  const arcs = [
    [0.1, 1.3],
    [1.75, 0.9],
    [3.05, 1.5],
    [4.9, 0.95],
  ]
  return (
    <group position={[0, 0.02, 0.23]}>
      <group ref={outer}>
        <primitive object={ticks} />
        {arcs.map(([s, l], i) => (
          <mesh key={i}>
            <ringGeometry args={[0.47, 0.49, 64, 1, s, l]} />
            <meshBasicMaterial color={i % 2 ? '#a78bfa' : '#67e8f9'} transparent opacity={0.85} toneMapped={false} side={THREE.DoubleSide} />
          </mesh>
        ))}
      </group>
      <group ref={inner}>
        {[0, 1, 2].map((i) => (
          <mesh key={i}>
            <ringGeometry args={[0.38, 0.395, 48, 1, (i * Math.PI * 2) / 3, 1.4]} />
            <meshBasicMaterial color="#e0f7ff" transparent opacity={0.6} toneMapped={false} side={THREE.DoubleSide} />
          </mesh>
        ))}
      </group>
      <mesh>
        <circleGeometry args={[0.36, 64]} />
        <meshBasicMaterial color="#06233a" transparent opacity={0.75} />
      </mesh>
    </group>
  )
}

/** Glowing padlock at the core of the shield. */
function Lock({ reduced }: { reduced: boolean }) {
  const ref = useRef<THREE.Group>(null)
  const glow = useRef<THREE.MeshBasicMaterial>(null)
  const body = useMemo(() => {
    const w = 0.3, h = 0.23, r = 0.05
    const s = new THREE.Shape()
    s.moveTo(-w / 2 + r, -h / 2)
    s.lineTo(w / 2 - r, -h / 2); s.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + r)
    s.lineTo(w / 2, h / 2 - r); s.quadraticCurveTo(w / 2, h / 2, w / 2 - r, h / 2)
    s.lineTo(-w / 2 + r, h / 2); s.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - r)
    s.lineTo(-w / 2, -h / 2 + r); s.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + r, -h / 2)
    const hole = new THREE.Path()
    hole.absarc(0, 0.025, 0.035, 0, Math.PI * 2, false)
    s.holes.push(hole)
    const slot = new THREE.Path()
    slot.moveTo(-0.014, 0.0); slot.lineTo(0.014, 0.0); slot.lineTo(0.02, -0.07); slot.lineTo(-0.02, -0.07); slot.lineTo(-0.014, 0)
    s.holes.push(slot)
    return new THREE.ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 3, curveSegments: 24 })
  }, [])
  useFrame((st) => {
    if (reduced) return
    const t = st.clock.elapsedTime
    if (glow.current) glow.current.opacity = 0.25 + Math.sin(t * 2) * 0.12
    if (ref.current) ref.current.rotation.y = Math.sin(t * 0.8) * 0.25
  })
  return (
    <group ref={ref} position={[0, -0.02, 0.26]}>
      <mesh position={[0, 0.115, 0.025]}>
        <torusGeometry args={[0.095, 0.022, 16, 48, Math.PI]} />
        <meshBasicMaterial color="#a5f3fc" toneMapped={false} />
      </mesh>
      {[-0.095, 0.095].map((x) => (
        <mesh key={x} position={[x, 0.09, 0.025]}>
          <cylinderGeometry args={[0.022, 0.022, 0.05, 16]} />
          <meshBasicMaterial color="#a5f3fc" toneMapped={false} />
        </mesh>
      ))}
      <mesh geometry={body} position={[0, -0.05, 0]}>
        <meshBasicMaterial color="#67e8f9" toneMapped={false} />
      </mesh>
      <mesh position={[0, 0, -0.02]}>
        <circleGeometry args={[0.33, 48]} />
        <meshBasicMaterial ref={glow} color="#22d3ee" transparent opacity={0.25} toneMapped={false} />
      </mesh>
    </group>
  )
}

function Shield({ reduced, onPulse }: { reduced: boolean; onPulse: () => void }) {
  const group = useRef<THREE.Group>(null)
  const [hover, setHover] = useState(false)
  const { body, rim, halo, face, inset } = useMemo(() => buildShield(), [])
  const faceMat = useMemo(
    () => new THREE.ShaderMaterial({ vertexShader: FACE_VS, fragmentShader: FACE_FS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: { value: 0 }, uHover: { value: 0 }, uA: { value: new THREE.Color('#22d3ee') }, uB: { value: new THREE.Color('#818cf8') } } }),
    [],
  )
  const rimMat = useMemo(
    () => new THREE.ShaderMaterial({ vertexShader: RIM_VS, fragmentShader: RIM_FS, uniforms: { uTime: { value: 0 }, uHover: { value: 0 }, uA: { value: new THREE.Color('#22d3ee') }, uB: { value: new THREE.Color('#8b5cf6') } } }),
    [],
  )
  const insetLine = useMemo(() => new THREE.LineLoop(inset, new THREE.LineDashedMaterial({ color: '#67e8f9', dashSize: 0.06, gapSize: 0.04, transparent: true, opacity: 0.35, toneMapped: false })).computeLineDistances(), [inset])
  useEffect(() => {
    document.body.style.cursor = hover ? 'pointer' : ''
    return () => void (document.body.style.cursor = '')
  }, [hover])
  useFrame((st, dt) => {
    const g = group.current
    if (!g) return
    const t = reduced ? 2 : st.clock.elapsedTime
    faceMat.uniforms.uTime.value = t
    rimMat.uniforms.uTime.value = t
    const hv = THREE.MathUtils.damp(faceMat.uniforms.uHover.value, hover ? 1 : 0, 6, dt)
    faceMat.uniforms.uHover.value = hv
    rimMat.uniforms.uHover.value = hv
    g.scale.setScalar(THREE.MathUtils.damp(g.scale.x, hover ? 1.05 : 1, 6, dt))
    if (reduced) return
    g.rotation.y = THREE.MathUtils.damp(g.rotation.y, st.pointer.x * 0.45 + Math.sin(t * 0.3) * 0.12, 3, dt)
    g.rotation.x = THREE.MathUtils.damp(g.rotation.x, -st.pointer.y * 0.22, 3, dt)
  })
  return (
    <group ref={group}>
      <mesh geometry={body} onPointerOver={(e) => (e.stopPropagation(), setHover(true))} onPointerOut={() => setHover(false)} onClick={(e) => (e.stopPropagation(), onPulse())}>
        <meshPhysicalMaterial color="#071426" metalness={0.6} roughness={0.35} clearcoat={0.5} clearcoatRoughness={0.2} envMapIntensity={0.45} transparent opacity={0.94} />
      </mesh>
      <mesh geometry={face} position={[0, 0, 0.2]} material={faceMat} />
      <mesh geometry={rim} material={rimMat} />
      <mesh geometry={halo}>
        <meshBasicMaterial color="#67e8f9" transparent opacity={0.25} toneMapped={false} />
      </mesh>
      <primitive object={insetLine} />
      <Hud reduced={reduced} />
      <Lock reduced={reduced} />
    </group>
  )
}

/** Faint rotating HUD ring behind the shield. */
function BackRing({ reduced }: { reduced: boolean }) {
  const ref = useRef<THREE.Group>(null)
  const ticks = useMemo(() => {
    const pts: THREE.Vector3[] = []
    for (let i = 0; i < 120; i++) {
      const a = (i / 120) * Math.PI * 2
      const l = i % 10 === 0 ? 1.98 : 1.93
      pts.push(new THREE.Vector3(Math.cos(a) * 1.9, Math.sin(a) * 1.9, 0), new THREE.Vector3(Math.cos(a) * l, Math.sin(a) * l, 0))
    }
    return new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: '#4fd1e8', transparent: true, opacity: 0.22, toneMapped: false }))
  }, [])
  useFrame((_, dt) => {
    if (!reduced && ref.current) ref.current.rotation.z += dt * 0.05
  })
  return (
    <group ref={ref} position={[0, 0, -0.6]}>
      <primitive object={ticks} />
      {[0, Math.PI].map((s) => (
        <mesh key={s}>
          <ringGeometry args={[1.82, 1.835, 96, 1, s + 0.3, 2.2]} />
          <meshBasicMaterial color="#67e8f9" transparent opacity={0.3} toneMapped={false} side={THREE.DoubleSide} />
        </mesh>
      ))}
    </group>
  )
}

/* ------------------------------- orbits ------------------------------- */
function Orbit({ ch, index, reduced, label }: { ch: (typeof CHANNELS)[number]; index: number; reduced: boolean; label: RefObject<HTMLDivElement | null> }) {
  const sig = useRef<THREE.Mesh>(null)
  const beam = useRef<THREE.Mesh>(null)
  const v = useMemo(() => new THREE.Vector3(), [])
  useFrame((st) => {
    const t = reduced ? 1.2 : st.clock.elapsedTime
    const a = t * ch.speed + index * 2.1
    const x = Math.cos(a) * ch.r
    const y = Math.sin(a) * ch.r
    sig.current?.position.set(x, y, 0)
    // every 4.5 s (staggered per channel) the signal sends a packet into the shield's core
    const b = beam.current
    if (b) {
      const k = reduced ? -1 : ((t + index * 1.5) % 4.5) / 1.2
      b.visible = k >= 0 && k <= 1
      if (b.visible) {
        const e = 1 - (1 - k) * (1 - k)
        b.position.set(x * (1 - e), y * (1 - e), 0)
        b.scale.setScalar(1 - e * 0.6)
      }
    }
    const el = label.current
    if (sig.current && el) {
      sig.current.getWorldPosition(v).project(st.camera)
      const px = (v.x * 0.5 + 0.5) * st.size.width
      const py = (-v.y * 0.5 + 0.5) * st.size.height
      el.style.transform = `translate3d(${px}px, ${py}px, 0) translate(-50%, -150%)`
      el.style.opacity = v.z < 1 ? '1' : '0'
    }
  })
  return (
    <group rotation={ch.tilt as unknown as THREE.Euler}>
      <mesh>
        <torusGeometry args={[ch.r, 0.004, 8, 260]} />
        <meshBasicMaterial color={ch.color} transparent opacity={0.22} toneMapped={false} />
      </mesh>
      <Trail width={0.3} length={3} color={ch.color} attenuation={(w) => w * w * w} decay={1.6}>
        <mesh ref={sig}>
          <sphereGeometry args={[0.07, 24, 24]} />
          <meshStandardMaterial color={ch.color} emissive={ch.color} emissiveIntensity={5} toneMapped={false} />
        </mesh>
      </Trail>
      <mesh ref={beam} visible={false}>
        <sphereGeometry args={[0.045, 16, 16]} />
        <meshBasicMaterial color={ch.color} toneMapped={false} />
      </mesh>
    </group>
  )
}

/** Expanding ring fired on click. */
function Shockwave({ trigger }: { trigger: number }) {
  const ref = useRef<THREE.Mesh>(null)
  const t0 = useRef(-10)
  const { clock } = useThree()
  useEffect(() => {
    if (trigger) t0.current = clock.elapsedTime
  }, [trigger, clock])
  useFrame((st) => {
    const m = ref.current
    if (!m) return
    const k = (st.clock.elapsedTime - t0.current) / 1.1
    m.visible = k >= 0 && k <= 1
    if (!m.visible) return
    m.scale.setScalar(0.6 + k * 4.2)
    ;(m.material as THREE.MeshBasicMaterial).opacity = (1 - k) * 0.85
  })
  return (
    <mesh ref={ref} visible={false}>
      <ringGeometry args={[0.95, 1, 128]} />
      <meshBasicMaterial color="#67e8f9" transparent toneMapped={false} side={THREE.DoubleSide} />
    </mesh>
  )
}

function Rig({ reduced }: { reduced: boolean }) {
  const scroll = useRef(0)
  useEffect(() => {
    const h = () => (scroll.current = Math.min(1, window.scrollY / window.innerHeight))
    h()
    window.addEventListener('scroll', h, { passive: true })
    return () => window.removeEventListener('scroll', h)
  }, [])
  useFrame((st, dt) => {
    const c = st.camera
    const k = scroll.current
    const px = reduced ? 0 : st.pointer.x * 0.6
    const py = reduced ? 0 : st.pointer.y * 0.35
    c.position.x = THREE.MathUtils.damp(c.position.x, px, 2.5, dt)
    c.position.y = THREE.MathUtils.damp(c.position.y, 0.35 + py + k * 1.4, 2.5, dt)
    const base = st.size.width < st.size.height ? 10 : 7.8 // portrait screens need a wider view
    c.position.z = THREE.MathUtils.damp(c.position.z, base + k * 3, 2.5, dt)
    c.lookAt(0, k * 0.6, 0)
  })
  return null
}


/** Calls onReady after the first frames have rendered (shaders compiled), for a clean fade-in. */
function Ready({ onReady }: { onReady: () => void }) {
  const n = useRef(0)
  useFrame(() => {
    if (++n.current === 3) onReady()
  })
  return null
}

function Scene({ reduced, labels, onReady }: { reduced: boolean; labels: RefObject<HTMLDivElement | null>[]; onReady: () => void }) {
  const [pulse, setPulse] = useState(0)
  return (
    <>
      <Ready onReady={onReady} />
      <color attach="background" args={['#040811']} />
      <fog attach="fog" args={['#040811', 12, 28]} />
      <ambientLight intensity={0.2} />
      <pointLight position={[3, 3, 4]} intensity={28} color="#67e8f9" />
      <pointLight position={[-4, -2, 3]} intensity={20} color="#8b5cf6" />
      <spotLight position={[0, 6, 2]} angle={0.5} penumbra={1} intensity={40} color="#dff7ff" />
      <Environment resolution={512} frames={1}>
        <Lightformer form="rect" intensity={4} color="#e0f7ff" position={[0, 5, -1]} scale={[10, 1.5, 1]} />
        <Lightformer form="rect" intensity={3} color="#a78bfa" position={[-5, 0.5, 1]} rotation-y={Math.PI / 2} scale={[8, 2, 1]} />
        <Lightformer form="rect" intensity={3} color="#22d3ee" position={[5, -0.5, 1]} rotation-y={-Math.PI / 2} scale={[8, 2, 1]} />
        <Lightformer form="ring" intensity={5} color="#ffffff" position={[2, 1, 6]} scale={2.5} />
        <Lightformer form="rect" intensity={1.5} color="#3b82f6" position={[0, -4, 2]} rotation-x={-Math.PI / 2} scale={[10, 3, 1]} />
      </Environment>
      <Rig reduced={reduced} />
      <Float speed={reduced ? 0 : 1} rotationIntensity={0} floatIntensity={reduced ? 0 : 0.35}>
        <BackRing reduced={reduced} />
        <Shield reduced={reduced} onPulse={() => setPulse((p) => p + 1)} />
        <Shockwave trigger={pulse} />
      </Float>
      {CHANNELS.map((c, i) => (
        <Orbit key={c.key} ch={c} index={i} reduced={reduced} label={labels[i]} />
      ))}
      <Sparkles count={36} scale={[14, 8, 8]} size={1.1} speed={reduced ? 0 : 0.15} color="#9fdcff" opacity={0.3} />
      <EffectComposer multisampling={8}>
        <Bloom mipmapBlur intensity={0.55} luminanceThreshold={0.75} luminanceSmoothing={0.22} />
        <Vignette eskil={false} offset={0.22} darkness={0.75} />
      </EffectComposer>
    </>
  )
}

export default function HeroScene({ reduced = false, className }: { reduced?: boolean; className?: string }) {
  const wrap = useRef<HTMLDivElement>(null)
  const [visible, setVisible] = useState(true)
  const [dpr, setDpr] = useState(2)
  const [ready, setReady] = useState(false)
  const l0 = useRef<HTMLDivElement>(null)
  const l1 = useRef<HTMLDivElement>(null)
  const l2 = useRef<HTMLDivElement>(null)
  const labels = [l0, l1, l2]
  useEffect(() => {
    const el = wrap.current
    if (!el) return
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { threshold: 0 })
    io.observe(el)
    return () => io.disconnect()
  }, [])
  return (
    <div ref={wrap} className={className} style={{ position: 'absolute', overflow: 'hidden', opacity: ready ? 1 : 0, transform: ready ? 'scale(1)' : 'scale(1.04)', transition: 'opacity 1.4s ease, transform 1.8s cubic-bezier(.22,1,.36,1)' }}>
      <Canvas
        dpr={dpr}
        frameloop={visible ? 'always' : 'never'}
        camera={{ position: [0, 0.35, 8.4], fov: 42 }}
        gl={{ antialias: true, powerPreference: 'high-performance', alpha: false }}
        aria-label="3D scene: a glass shield; email, voice and document signals orbit it and stream into one correlated core. Click the shield to pulse."
      >
        <PerformanceMonitor onDecline={() => setDpr(1)} onIncline={() => setDpr(2)} />
        <Scene reduced={reduced} labels={labels} onReady={() => setReady(true)} />
      </Canvas>
      {CHANNELS.map((c, i) => (
        <div key={c.key} ref={labels[i]} aria-hidden className="hero-chip pointer-events-none absolute left-0 top-0" style={{ ['--c' as string]: c.color, opacity: 0 }}>
          <span className="hero-chip-dot" />
          {c.label}
          <b>{c.p.toFixed(2)}</b>
        </div>
      ))}
    </div>
  )
}
