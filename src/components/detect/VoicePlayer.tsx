import { useEffect, useMemo, useRef, useState } from 'react'
import WaveSurfer from 'wavesurfer.js'
import RegionsPlugin from 'wavesurfer.js/plugins/regions'
import { Pause, Play, ScanLine, ZoomIn } from 'lucide-react'
import { Button, Segmented } from '@/components/ui/primitives'
import { Slider } from '@/components/ui/controls'
import { SpectrogramView } from '@/components/voice/SpectrogramView'
import { encodeWav, stft, type Spectrogram } from '@/components/voice/audio'
import type { AudioRegion } from '@/domain/types'
import { MOD_COLOR } from '@/lib/theme'
import { cn } from '@/lib/utils'

export interface Clip {
  samples: Float32Array
  sampleRate: number
}

const label = (t: string) => {
  const el = document.createElement('span')
  el.textContent = t
  el.style.cssText = 'display:block;padding:3px 5px;font:600 10px "JetBrains Mono Variable",monospace;color:#F05265;white-space:nowrap'
  return el
}

/** Waveform (WaveSurfer + regions) and synchronised spectrogram for one clip. */
export function VoicePlayer({ clip, regions, selected, onSelect, transcript }: { clip: Clip; regions: AudioRegion[]; selected: string | null; onSelect: (id: string | null) => void; transcript?: { t: number; text: string }[] }) {
  const waveRef = useRef<HTMLDivElement>(null)
  const ws = useRef<WaveSurfer | null>(null)
  const [time, setTime] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [rate, setRate] = useState('1')
  const [zoom, setZoom] = useState(0)
  const [reveal, setReveal] = useState(0)
  const duration = clip.samples.length / clip.sampleRate
  const spec: Spectrogram = useMemo(() => stft(clip.samples, clip.sampleRate, 512, 700), [clip])
  const blob = useMemo(() => encodeWav(clip.samples, clip.sampleRate), [clip])

  // progressive "scan" reveal
  useEffect(() => {
    setReveal(0)
    const t0 = performance.now()
    let raf = 0
    const tick = (now: number) => {
      const p = Math.min(1, (now - t0) / 1400)
      setReveal(p)
      if (p < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [clip])

  useEffect(() => {
    if (!waveRef.current) return
    const regionsPlugin = RegionsPlugin.create()
    const w = WaveSurfer.create({
      container: waveRef.current,
      height: 88,
      waveColor: 'rgba(167,139,250,0.45)',
      progressColor: MOD_COLOR.voice,
      cursorColor: '#fff',
      cursorWidth: 1.5,
      barWidth: 2,
      barGap: 1,
      barRadius: 2,
      normalize: true,
      plugins: [regionsPlugin],
    })
    ws.current = w
    w.loadBlob(blob).catch(() => {})
    w.on('decode', () => {
      for (const r of regions) regionsPlugin.addRegion({ id: r.id, start: r.start, end: r.end, color: 'rgba(240,82,101,0.16)', drag: false, resize: false, content: label(r.label) })
    })
    regionsPlugin.on('region-clicked', (r, e) => {
      e.stopPropagation()
      onSelect(r.id)
      r.play()
    })
    w.on('timeupdate', (t) => setTime(t))
    w.on('play', () => setPlaying(true))
    w.on('pause', () => setPlaying(false))
    w.on('finish', () => setPlaying(false))
    return () => {
      w.destroy()
      ws.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [blob, regions])

  useEffect(() => ws.current?.setPlaybackRate(+rate), [rate])
  useEffect(() => {
    try {
      ws.current?.zoom(zoom * 300)
    } catch {
      /* not decoded yet */
    }
  }, [zoom])
  useEffect(() => {
    const r = regions.find((x) => x.id === selected)
    if (r && ws.current) ws.current.setTime(r.start)
  }, [selected, regions])

  const pxView: [number, number] | undefined = zoom > 0 ? [Math.max(0, time - duration / (2 + zoom * 6)), Math.min(duration, time + duration / (2 + zoom * 6))] : undefined
  const activeLine = transcript ? [...transcript].reverse().find((l) => l.t <= time) : undefined

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-2.5">
        <Button size="sm" variant="primary" icon={playing ? <Pause size={14} /> : <Play size={14} />} onClick={() => ws.current?.playPause()}>
          {playing ? 'Pause' : 'Play'}
        </Button>
        <span className="num font-mono text-[12px] text-tx-2">
          {time.toFixed(1)}s / {duration.toFixed(1)}s
        </span>
        <div className="ml-auto flex items-center gap-3">
          <Segmented size="xs" value={rate} onChange={setRate} options={['0.5', '0.75', '1', '1.5'].map((v) => ({ value: v, label: `${v}×` }))} />
          <div className="flex w-[130px] items-center gap-2">
            <ZoomIn size={13} className="text-tx-3" />
            <Slider value={zoom} onChange={setZoom} color={MOD_COLOR.voice} label="Zoom" />
          </div>
        </div>
      </div>
      <div className="px-4 pt-3">
        <div className="eyebrow mb-1 text-[9px]">Waveform · click a region to play it</div>
        <div ref={waveRef} className="rounded-lg bg-bg-2/60" />
      </div>
      <div className="px-4 pb-4 pt-3">
        <div className="mb-1 flex items-center justify-between">
          <span className="eyebrow text-[9px]">Spectrogram · STFT 512 · 0–8 kHz</span>
          {reveal < 1 && (
            <span className="inline-flex items-center gap-1 text-[10.5px] text-cyan">
              <ScanLine size={11} /> scanning
            </span>
          )}
        </div>
        <SpectrogramView spec={spec} regions={regions} time={time} selected={selected} onSelect={onSelect} height={190} reveal={reveal} view={pxView} />
      </div>
      {transcript && (
        <div className="border-t border-line px-4 py-3">
          <div className="eyebrow mb-1.5 text-[9px]">Transcript (synthetic)</div>
          <div className="flex flex-wrap gap-x-1 gap-y-1 text-[12.5px] leading-relaxed">
            {transcript.map((l) => (
              <button key={l.t} onClick={() => ws.current?.setTime(l.t)} className={cn('rounded px-1 text-left transition-colors', l === activeLine ? 'bg-voice/15 text-tx' : 'text-tx-3 hover:text-tx-2')}>
                <span className="mr-1 font-mono text-[10px] text-tx-3">{l.t.toFixed(1)}s</span>
                {l.text}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

