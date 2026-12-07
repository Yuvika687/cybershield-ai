/* Home hero, rendered in real 3D (three.js via react-three-fiber).
 *
 * A refractive glass shield in a chrome bezel floats in front of a dotted
 * threat-intelligence globe. Attack arcs pulse across the globe, three orbits
 * carry the email / voice / document signals with comet trails, and packets
 * from all three spiral into the correlated core inside the glass — the
 * Cross-Modal Correlation idea from the report, as one object.
 *
 * Interaction: the camera follows the pointer, the shield grows on hover, a
 * click fires a shockwave, and the scene drifts with scroll. Rendering stops
 * off-screen and drops resolution on slow GPUs. */
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Environment, Float, Lightformer, MeshReflectorMaterial, MeshTransmissionMaterial, PerformanceMonitor, Sparkles, Trail } from '@react-three/drei'
import { Bloom, ChromaticAberration, EffectComposer, Vignette } from '@react-three/postprocessing'
import * as THREE from 'three'
import { MOD_COLOR } from '@/lib/theme'

const CHANNELS = [
  { key: 'email', label: 'Email', p: 0.7, color: MOD_COLOR.email, r: 2.35, tilt: [1.15, 0.25, 0.2], speed: 0.32 },
  { key: 'voice', label: 'Voice', p: 0.65, color: MOD_COLOR.voice, r: 2.75, tilt: [1.35, -0.55, -0.1], speed: -0.26 },
  { key: 'document', label: 'Document', p: 0.6, color: MOD_COLOR.document, r: 3.1, tilt: [1.0, 0.7, 0.35], speed: 0.2 },
] as const

/** Deterministic pseudo-random, so the scene looks the same on every load. */
function prng(seed: number) {
  let s = seed >>> 0
  return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296
}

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
  const glass = new THREE.ExtrudeGeometry(shape, { depth: 0.34, bevelEnabled: true, bevelThickness: 0.14, bevelSize: 0.1, bevelSegments: 12, curveSegments: 64 })
  glass.computeBoundingBox()
  const center = new THREE.Vector3()
  glass.boundingBox!.getCenter(center)
  glass.center()
  // chrome bezel: a tube that follows the outline just outside the glass edge
  const pts = shape.getSpacedPoints(220).map((p) => new THREE.Vector3((p.x - center.x) * 1.04, (p.y - center.y) * 1.04, 0))
  const rim = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 420, 0.055, 18, true)
  return { glass, rim }
}

function Shield({ reduced, onPulse }: { reduced: boolean; onPulse: () => void }) {
  const group = useRef<THREE.Group>(null)
  const core = useRef<THREE.Mesh>(null)
  const wire = useRef<THREE.Mesh>(null)
  const [hover, setHover] = useState(false)
  const { glass, rim } = useMemo(() => buildShield(), [])
  const nodes = useMemo(
    () => [
      { pos: new THREE.Vector3(-0.48, 0.42, 0), c: MOD_COLOR.email },
      { pos: new THREE.Vector3(0.48, 0.42, 0), c: MOD_COLOR.voice },
      { pos: new THREE.Vector3(0, -0.62, 0), c: MOD_COLOR.document },
    ],
    [],
  )
  useEffect(() => {
    document.body.style.cursor = hover ? 'pointer' : ''
    return () => void (document.body.style.cursor = '')
  }, [hover])
  useFrame((st, dt) => {
    const g = group.current
    if (!g) return
    g.scale.setScalar(THREE.MathUtils.damp(g.scale.x, hover ? 1.07 : 1, 6, dt))
    if (reduced) return
    const t = st.clock.elapsedTime
    g.rotation.y = THREE.MathUtils.damp(g.rotation.y, st.pointer.x * 0.6 + Math.sin(t * 0.35) * 0.2, 3, dt)
    g.rotation.x = THREE.MathUtils.damp(g.rotation.x, -st.pointer.y * 0.32, 3, dt)
    core.current?.scale.setScalar(1 + Math.sin(t * 2.2) * 0.07 + (hover ? 0.14 : 0))
    if (wire.current) {
      wire.current.rotation.x = t * 0.4
      wire.current.rotation.y = t * 0.55
    }
  })
  return (
    <group ref={group}>
      <mesh geometry={glass} onPointerOver={(e) => (e.stopPropagation(), setHover(true))} onPointerOut={() => setHover(false)} onClick={(e) => (e.stopPropagation(), onPulse())}>
        <MeshTransmissionMaterial
          backside
          backsideThickness={0.3}
          samples={6}
          resolution={512}
          transmission={1}
          thickness={0.55}
          roughness={0.04}
          ior={1.42}
          chromaticAberration={0.12}
          anisotropy={0.25}
          distortion={0.18}
          distortionScale={0.35}
          temporalDistortion={reduced ? 0 : 0.08}
          clearcoat={1}
          clearcoatRoughness={0.04}
          attenuationDistance={2.2}
          attenuationColor="#bdf3ff"
          color="#eefcff"
          envMapIntensity={1.6}
        />
      </mesh>
      <mesh geometry={rim}>
        <meshStandardMaterial color={hover ? '#f1fcff' : '#c9dcee'} metalness={1} roughness={0.16} envMapIntensity={2.2} />
      </mesh>
      {/* glowing core + correlation links inside the glass */}
      <mesh ref={core}>
        <icosahedronGeometry args={[0.19, 3]} />
        <meshStandardMaterial color="#a5f3fc" emissive="#22d3ee" emissiveIntensity={5} toneMapped={false} />
      </mesh>
      <mesh ref={wire}>
        <icosahedronGeometry args={[0.34, 1]} />
        <meshBasicMaterial color="#67e8f9" wireframe transparent opacity={0.4} toneMapped={false} />
      </mesh>
      {nodes.map((n, i) => (
        <group key={i}>
          <mesh position={n.pos}>
            <sphereGeometry args={[0.075, 24, 24]} />
            <meshStandardMaterial color={n.c} emissive={n.c} emissiveIntensity={4} toneMapped={false} />
          </mesh>
          <LinkLine from={n.pos} color={n.c} />
        </group>
      ))}
    </group>
  )
}

function LinkLine({ from, color }: { from: THREE.Vector3; color: string }) {
  const obj = useMemo(() => {
    const g = new THREE.BufferGeometry().setFromPoints([from, new THREE.Vector3(0, 0, 0)])
    return new THREE.Line(g, new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.9, toneMapped: false }))
  }, [from, color])
  return <primitive object={obj} />
}

/* ------------------------------- globe ------------------------------- */
const R = 2.9
const ATMOSPHERE = {
  vertexShader: /* glsl */ `
    varying vec3 vNormal;
    void main() {
      vNormal = normalize(normalMatrix * normal);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: /* glsl */ `
    varying vec3 vNormal;
    void main() {
      float i = pow(0.62 - dot(vNormal, vec3(0.0, 0.0, 1.0)), 3.0);
      gl_FragColor = vec4(0.25, 0.78, 1.0, 1.0) * i * 0.9;
    }`,
}

/** Smooth pseudo-continents: a few overlapping waves, thresholded. Illustrative, not a real map. */
function landAt(lat: number, lon: number) {
  const v = Math.sin(lat * 2.3 + 0.6) * Math.cos(lon * 1.7) + 0.55 * Math.sin(lon * 3.1 + lat * 1.3) + 0.35 * Math.cos(lat * 5.2 - lon * 2.4)
  return v > 0.32
}

function buildGlobe() {
  const N = 9000
  const pos: number[] = []
  const land: THREE.Vector3[] = []
  for (let i = 0; i < N; i++) {
    const y = 1 - (i / (N - 1)) * 2
    const r = Math.sqrt(1 - y * y)
    const th = i * 2.399963
    const x = Math.cos(th) * r
    const z = Math.sin(th) * r
    if (!landAt(Math.asin(y), Math.atan2(z, x))) continue
    pos.push(x * R, y * R, z * R)
    if (i % 37 === 0) land.push(new THREE.Vector3(x * R, y * R, z * R))
  }
  const points = new THREE.BufferGeometry()
  points.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  const rnd = prng(7)
  const pick = () => land[Math.floor(rnd() * land.length)]
  const colors = [MOD_COLOR.email, MOD_COLOR.voice, MOD_COLOR.document, '#22d3ee']
  const arcs = Array.from({ length: 14 }, (_, i) => {
    const a = pick()
    let b = pick()
    for (let k = 0; k < 8 && a.distanceTo(b) < 2; k++) b = pick()
    const mid = a.clone().add(b).multiplyScalar(0.5).normalize().multiplyScalar(R + 0.35 + a.distanceTo(b) * 0.28)
    const curve = new THREE.QuadraticBezierCurve3(a, mid, b)
    return {
      curve,
      geo: new THREE.TubeGeometry(curve, 64, 0.011, 6, false),
      color: colors[i % 4],
      speed: 0.18 + rnd() * 0.22,
      off: rnd(),
      end: b,
      quat: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), b.clone().normalize()),
    }
  })
  return { points, arcs }
}

function Globe({ reduced }: { reduced: boolean }) {
  const spin = useRef<THREE.Group>(null)
  const { points, arcs } = useMemo(() => buildGlobe(), [])
  const heads = useRef<(THREE.Mesh | null)[]>([])
  const rings = useRef<(THREE.Mesh | null)[]>([])
  useFrame((st, dt) => {
    if (!reduced && spin.current) spin.current.rotation.y += dt * 0.05
    const t = st.clock.elapsedTime
    arcs.forEach((arc, i) => {
      const k = reduced ? 0.6 : (t * arc.speed + arc.off) % 1
      heads.current[i]?.position.copy(arc.curve.getPoint(k))
      const ring = rings.current[i]
      if (ring) {
        ring.scale.setScalar(k > 0.9 ? 1 + (k - 0.9) * 30 : 0.001)
        ;(ring.material as THREE.MeshBasicMaterial).opacity = k > 0.9 ? 1 - (k - 0.9) * 10 : 0
      }
    })
  })
  return (
    <group position={[1.6, 0.6, -8.5]} rotation={[0.35, 0, -0.18]}>
      <group ref={spin}>
        <mesh>
          <sphereGeometry args={[R * 0.985, 64, 64]} />
          <meshStandardMaterial color="#061226" roughness={0.9} metalness={0.1} transparent opacity={0.92} />
        </mesh>
        <points geometry={points}>
          <pointsMaterial size={0.04} color="#7cc8ff" transparent opacity={0.8} sizeAttenuation toneMapped={false} />
        </points>
        {arcs.map((arc, i) => (
          <group key={i}>
            <mesh geometry={arc.geo}>
              <meshBasicMaterial color={arc.color} transparent opacity={0.35} toneMapped={false} />
            </mesh>
            <mesh ref={(m) => void (heads.current[i] = m)}>
              <sphereGeometry args={[0.06, 12, 12]} />
              <meshBasicMaterial color={arc.color} toneMapped={false} />
            </mesh>
            {/* impact ripple where the arc lands */}
            <mesh ref={(m) => void (rings.current[i] = m)} position={arc.end} quaternion={arc.quat}>
              <ringGeometry args={[0.05, 0.065, 32]} />
              <meshBasicMaterial color={arc.color} transparent opacity={0} toneMapped={false} side={THREE.DoubleSide} />
            </mesh>
          </group>
        ))}
      </group>
      <mesh scale={1.14}>
        <sphereGeometry args={[R, 64, 64]} />
        <shaderMaterial args={[ATMOSPHERE]} side={THREE.BackSide} blending={THREE.AdditiveBlending} transparent depthWrite={false} />
      </mesh>
    </group>
  )
}

/* ------------------------------- orbits ------------------------------- */
function Orbit({ ch, index, reduced, label }: { ch: (typeof CHANNELS)[number]; index: number; reduced: boolean; label: RefObject<HTMLDivElement | null> }) {
  const sig = useRef<THREE.Mesh>(null)
  const v = useMemo(() => new THREE.Vector3(), [])
  useFrame((st) => {
    const t = reduced ? 1.2 : st.clock.elapsedTime
    const a = t * ch.speed + index * 2.1
    sig.current?.position.set(Math.cos(a) * ch.r, Math.sin(a) * ch.r, 0)
    const el = label.current
    if (sig.current && el) {
      sig.current.getWorldPosition(v).project(st.camera)
      const x = (v.x * 0.5 + 0.5) * st.size.width
      const y = (-v.y * 0.5 + 0.5) * st.size.height
      el.style.transform = `translate3d(${x}px, ${y}px, 0) translate(-50%, -150%)`
      el.style.opacity = v.z < 1 ? '1' : '0'
    }
  })
  return (
    <group rotation={ch.tilt as unknown as THREE.Euler}>
      <mesh>
        <torusGeometry args={[ch.r, 0.005, 8, 260]} />
        <meshBasicMaterial color={ch.color} transparent opacity={0.32} toneMapped={false} />
      </mesh>
      <Trail width={0.42} length={5} color={ch.color} attenuation={(w) => w * w * w} decay={1.4}>
        <mesh ref={sig}>
          <sphereGeometry args={[0.065, 24, 24]} />
          <meshStandardMaterial color={ch.color} emissive={ch.color} emissiveIntensity={6} toneMapped={false} />
        </mesh>
      </Trail>
    </group>
  )
}

function buildPackets(count: number) {
  const rnd = prng(3)
  return Array.from({ length: count }, (_, i) => {
    const ch = CHANNELS[i % 3]
    return { ch, life: rnd(), speed: 0.06 + rnd() * 0.08, a0: rnd() * Math.PI * 2, tilt: new THREE.Euler(...(ch.tilt as unknown as [number, number, number])) }
  })
}

/** Data packets spiralling from the three orbits into the core. */
function Packets({ reduced, count = 160 }: { reduced: boolean; count?: number }) {
  const mesh = useRef<THREE.InstancedMesh>(null)
  const data = useRef(buildPackets(count))
  const dummy = useMemo(() => new THREE.Object3D(), [])
  const v = useMemo(() => new THREE.Vector3(), [])
  useEffect(() => {
    const m = mesh.current
    if (!m) return
    const col = new THREE.Color()
    data.current.forEach((d, i) => m.setColorAt(i, col.set(d.ch.color).multiplyScalar(2.4)))
    if (m.instanceColor) m.instanceColor.needsUpdate = true
  }, [])
  useFrame((_, dt) => {
    const m = mesh.current
    if (!m) return
    data.current.forEach((d, i) => {
      if (!reduced) d.life = (d.life + dt * d.speed) % 1
      const k = d.life
      const r = d.ch.r * (1 - k) ** 1.6
      const a = d.a0 + k * 5.5
      v.set(Math.cos(a) * r, Math.sin(a) * r, 0).applyEuler(d.tilt)
      dummy.position.copy(v)
      dummy.scale.setScalar(0.02 * (0.4 + (1 - k)) * (k > 0.96 ? (1 - k) * 25 : 1))
      dummy.updateMatrix()
      m.setMatrixAt(i, dummy.matrix)
    })
    m.instanceMatrix.needsUpdate = true
  })
  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, count]}>
      <sphereGeometry args={[1, 10, 10]} />
      <meshBasicMaterial toneMapped={false} />
    </instancedMesh>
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

function Floor() {
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -2.55, 0]}>
      <planeGeometry args={[40, 40]} />
      <MeshReflectorMaterial blur={[320, 90]} resolution={512} mixBlur={1} mixStrength={22} roughness={1} depthScale={1.1} minDepthThreshold={0.4} maxDepthThreshold={1.4} color="#060b17" metalness={0.65} mirror={0.6} />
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
    const base = st.size.width < st.size.height ? 10.5 : 8.4 // portrait screens need a wider view
    c.position.z = THREE.MathUtils.damp(c.position.z, base + k * 3, 2.5, dt)
    c.lookAt(0, k * 0.6, 0)
  })
  return null
}

const CA_OFFSET = new THREE.Vector2(0.0005, 0.0005)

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
      <Globe reduced={reduced} />
      <Float speed={reduced ? 0 : 1.3} rotationIntensity={reduced ? 0 : 0.2} floatIntensity={reduced ? 0 : 0.5}>
        <Shield reduced={reduced} onPulse={() => setPulse((p) => p + 1)} />
        <Shockwave trigger={pulse} />
      </Float>
      {CHANNELS.map((c, i) => (
        <Orbit key={c.key} ch={c} index={i} reduced={reduced} label={labels[i]} />
      ))}
      <Packets reduced={reduced} />
      <Floor />
      <Sparkles count={140} scale={[18, 10, 10]} size={1.4} speed={reduced ? 0 : 0.22} color="#9fdcff" opacity={0.5} />
      <EffectComposer multisampling={0}>
        <Bloom mipmapBlur intensity={1.05} luminanceThreshold={0.6} luminanceSmoothing={0.22} />
        <ChromaticAberration offset={CA_OFFSET} radialModulation={false} modulationOffset={0} />
        <Vignette eskil={false} offset={0.22} darkness={0.75} />
      </EffectComposer>
    </>
  )
}

export default function HeroScene({ reduced = false, className }: { reduced?: boolean; className?: string }) {
  const wrap = useRef<HTMLDivElement>(null)
  const [visible, setVisible] = useState(true)
  const [dpr, setDpr] = useState(1.6)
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
        aria-label="3D scene: a glass shield in front of a threat-intelligence globe; email, voice and document signals orbit and stream into one correlated core. Click the shield to pulse."
      >
        <PerformanceMonitor onDecline={() => setDpr(1)} onIncline={() => setDpr(1.6)} />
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
