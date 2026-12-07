/* ------------------------------------------------------------------ */
/* Audio utilities: synthetic specimen generator, WAV encoder, STFT.   */
/* The demo call is generated deterministically from a seed so the     */
/* waveform and spectrogram are real signal processing outputs; the    */
/* forensic *findings* overlaid on it are labelled synthetic demo data.*/
/* ------------------------------------------------------------------ */
import { rng } from '@/lib/utils'
import type { AudioRegion } from '@/domain/types'

export function synthSpeech(seed: number, durationSec: number, sampleRate: number, regions: AudioRegion[]) {
  const n = Math.floor(durationSec * sampleRate)
  const out = new Float32Array(n)
  const rand = rng(seed)
  const hf = regions.find((r) => /HF/i.test(r.label))
  const flat = regions.find((r) => /pitch/i.test(r.label))
  const phase = regions.find((r) => /phase/i.test(r.label))
  // syllable plan
  type Syl = { t0: number; t1: number; f0: number; slope: number; formants: [number, number, number]; fric: boolean }
  const syls: Syl[] = []
  let t = 0.25
  while (t < durationSec - 0.3) {
    const words = 2 + Math.floor(rand() * 4)
    for (let w = 0; w < words && t < durationSec - 0.3; w++) {
      const len = 0.11 + rand() * 0.16
      const vowels: [number, number, number][] = [
        [730, 1090, 2440],
        [270, 2290, 3010],
        [530, 1840, 2480],
        [570, 840, 2410],
        [440, 1020, 2240],
        [300, 870, 2240],
      ]
      syls.push({ t0: t, t1: t + len, f0: 175 + rand() * 45, slope: (rand() - 0.5) * 60, formants: vowels[Math.floor(rand() * vowels.length)], fric: rand() < 0.45 })
      t += len + 0.02 + rand() * 0.05
    }
    t += 0.18 + rand() * 0.35
  }
  let ph = 0
  let jitterState = 0
  let amps = new Float32Array(0)
  let ampSyl: Syl | null = null
  let si = 0
  const noise = rng(seed + 1)
  for (let i = 0; i < n; i++) {
    const time = i / sampleRate
    while (si < syls.length - 1 && time >= syls[si].t1) si++
    const s = time >= syls[si].t0 && time < syls[si].t1 ? syls[si] : undefined
    let v = (noise() - 0.5) * 0.004 // channel noise floor
    if (s) {
      const u = (time - s.t0) / (s.t1 - s.t0)
      const env = Math.sin(Math.PI * Math.min(1, u * 1.15)) ** 1.4
      const isFlat = flat && time >= flat.start && time <= flat.end
      jitterState = jitterState * 0.995 + (noise() - 0.5) * (isFlat ? 0.0004 : 0.07)
      const f0 = (isFlat ? 180 : s.f0 + s.slope * u) * (1 + jitterState * 0.08)
      ph += (2 * Math.PI * f0) / sampleRate
      const smooth = hf && time >= hf.start && time <= hf.end
      const maxH = Math.floor((smooth ? 3600 : 7600) / f0)
      if (i % 96 === 0 || s !== ampSyl || maxH !== amps.length) {
        ampSyl = s
        amps = new Float32Array(maxH)
        for (let h = 1; h <= maxH; h++) {
          const fh = f0 * h
          let a = 0.03 / h
          for (let k = 0; k < 3; k++) {
            const F = s.formants[k]
            a += Math.exp(-(((fh - F) / (90 + F * 0.08)) ** 2)) * (k === 0 ? 1 : k === 1 ? 0.7 : 0.45)
          }
          amps[h - 1] = a
        }
      }
      let voiced = 0
      for (let h = 1; h <= maxH; h++) voiced += amps[h - 1] * Math.sin(h * ph)
      v += voiced * env * 0.09
      if (s.fric && u > 0.72 && !smooth) v += (noise() - 0.5) * 0.18 * Math.sin(Math.PI * ((u - 0.72) / 0.28)) * (0.6 + 0.4 * Math.sin(time * 9000))
    }
    if (phase && Math.abs(time - (phase.start + phase.end) / 2 - 0.09) < 0.0025) v += (noise() - 0.5) * 0.9
    out[i] = v
  }
  // normalise
  let peak = 0
  for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(out[i]))
  const g = 0.85 / (peak || 1)
  for (let i = 0; i < n; i++) out[i] *= g
  return out
}

export function encodeWav(samples: Float32Array, sampleRate: number): Blob {
  const buf = new ArrayBuffer(44 + samples.length * 2)
  const dv = new DataView(buf)
  const w = (o: number, s: string) => [...s].forEach((c, i) => dv.setUint8(o + i, c.charCodeAt(0)))
  w(0, 'RIFF')
  dv.setUint32(4, 36 + samples.length * 2, true)
  w(8, 'WAVE')
  w(12, 'fmt ')
  dv.setUint32(16, 16, true)
  dv.setUint16(20, 1, true)
  dv.setUint16(22, 1, true)
  dv.setUint32(24, sampleRate, true)
  dv.setUint32(28, sampleRate * 2, true)
  dv.setUint16(32, 2, true)
  dv.setUint16(34, 16, true)
  w(36, 'data')
  dv.setUint32(40, samples.length * 2, true)
  for (let i = 0; i < samples.length; i++) dv.setInt16(44 + i * 2, Math.max(-1, Math.min(1, samples[i])) * 0x7fff, true)
  return new Blob([buf], { type: 'audio/wav' })
}

function fft(re: Float32Array, im: Float32Array) {
  const n = re.length
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1
    for (; j & bit; bit >>= 1) j ^= bit
    j ^= bit
    if (i < j) {
      ;[re[i], re[j]] = [re[j], re[i]]
      ;[im[i], im[j]] = [im[j], im[i]]
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len
    const wr = Math.cos(ang)
    const wi = Math.sin(ang)
    for (let i = 0; i < n; i += len) {
      let cr = 1
      let ci = 0
      for (let k = 0; k < len / 2; k++) {
        const ar = re[i + k + len / 2] * cr - im[i + k + len / 2] * ci
        const ai = re[i + k + len / 2] * ci + im[i + k + len / 2] * cr
        re[i + k + len / 2] = re[i + k] - ar
        im[i + k + len / 2] = im[i + k] - ai
        re[i + k] += ar
        im[i + k] += ai
        const nr = cr * wr - ci * wi
        ci = cr * wi + ci * wr
        cr = nr
      }
    }
  }
}

export interface Spectrogram {
  frames: number
  bins: number
  /** dB values normalised to 0..1, frame-major */
  data: Float32Array
  sampleRate: number
  duration: number
}

/** Short-time Fourier transform (Hann window) → normalised log magnitude. */
export function stft(samples: Float32Array, sampleRate: number, size = 512, maxFrames = 900): Spectrogram {
  const hop = Math.max(64, Math.floor((samples.length - size) / maxFrames))
  const frames = Math.max(1, Math.floor((samples.length - size) / hop))
  const bins = size / 2
  const data = new Float32Array(frames * bins)
  const win = new Float32Array(size).map((_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (size - 1)))
  const re = new Float32Array(size)
  const im = new Float32Array(size)
  for (let f = 0; f < frames; f++) {
    for (let i = 0; i < size; i++) {
      re[i] = (samples[f * hop + i] ?? 0) * win[i]
      im[i] = 0
    }
    fft(re, im)
    for (let b = 0; b < bins; b++) {
      const mag = Math.hypot(re[b], im[b])
      const db = 20 * Math.log10(mag + 1e-6)
      data[f * bins + b] = Math.max(0, Math.min(1, (db + 90) / 90))
    }
  }
  return { frames, bins, data, sampleRate, duration: samples.length / sampleRate }
}

/** Perceptual colour ramp: midnight → violet → cyan → near-white. */
const STOPS: [number, [number, number, number]][] = [
  [0, [6, 9, 16]],
  [0.35, [24, 28, 64]],
  [0.55, [92, 60, 170]],
  [0.72, [167, 139, 250]],
  [0.86, [34, 211, 238]],
  [1, [236, 252, 255]],
]
export function ramp(v: number): [number, number, number] {
  for (let i = 1; i < STOPS.length; i++) {
    if (v <= STOPS[i][0]) {
      const [a, ca] = STOPS[i - 1]
      const [b, cb] = STOPS[i]
      const t = (v - a) / (b - a)
      return [ca[0] + (cb[0] - ca[0]) * t, ca[1] + (cb[1] - ca[1]) * t, ca[2] + (cb[2] - ca[2]) * t]
    }
  }
  return STOPS[STOPS.length - 1][1]
}

export async function decodeFile(file: File): Promise<{ samples: Float32Array; sampleRate: number }> {
  const ctx = new AudioContext()
  try {
    const buf = await ctx.decodeAudioData(await file.arrayBuffer())
    return { samples: buf.getChannelData(0).slice(), sampleRate: buf.sampleRate }
  } finally {
    ctx.close()
  }
}
