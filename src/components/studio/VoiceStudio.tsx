import { useMemo, useState } from 'react'
import { motion } from 'motion/react'
import { AudioLines, Boxes, FileAudio, Play, UserRound, Waves } from 'lucide-react'
import { Dropzone } from '@/components/ui/Dropzone'
import { VoicePlayer, type Clip } from '@/components/detect/VoicePlayer'
import { decodeFile, synthSpeech } from '@/components/voice/audio'
import { useAnalyze } from '@/services/queries'
import type { DetectionResult } from '@/domain/types'
import type { UploadedFile } from '@/lib/upload'
import { C, MOD_COLOR } from '@/lib/theme'
import { cn, formatBytes, truncHash } from '@/lib/utils'
import { AnalysisProgress, Collapsible, EmptyCanvas, MetricBar, Pane, ResultsPlaceholder, SampleMenu, ScoreHeadline, AddToInvestigation, Intake, useAnalysis, useSamples, type Source } from './StudioKit'

const COLOR = MOD_COLOR.voice
const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

export function VoiceStudio() {
  const samples = useSamples('voice')
  const analyze = useAnalyze('voice')
  const { phase, steps, run, reset } = useAnalysis()
  const [src, setSrc] = useState<Source | null>(null)
  const [ref, setRef] = useState<UploadedFile | null>(null)
  const [clip, setClip] = useState<Clip | null>(null)
  const [result, setResult] = useState<DetectionResult | null>(null)
  const [sel, setSel] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)

  const ev = src?.kind === 'sample' ? src.event : null
  const v = ev?.voice
  const regions = useMemo(() => v?.regions ?? [], [v])

  const loadSample = (e: NonNullable<typeof ev>) => {
    setSrc({ kind: 'sample', event: e })
    setResult(null)
    setClip(null)
    setSel(null)
    setErr(null)
    const va = e.voice!
    run([
      { label: 'Hash recording (SHA-256)', work: async () => 'ledger record' },
      { label: 'Decode audio · 16 kHz mono', work: async () => setClip({ samples: synthSpeech(va.seed, va.durationSec, va.sampleRate, va.regions), sampleRate: va.sampleRate }) },
      { label: 'Short-time Fourier transform', work: async () => '512-pt' },
      { label: 'Spectro-temporal CNN-LSTM' },
      { label: 'Speaker-embedding comparison', work: async () => setResult(e.detection) },
    ])
  }

  const loadUpload = (u: UploadedFile | null) => {
    if (!u) {
      setSrc(null)
      reset()
      setClip(null)
      setResult(null)
      return
    }
    setSrc({ kind: 'upload', file: u })
    setResult(null)
    setClip(null)
    setSel(null)
    setErr(null)
    run([
      { label: 'Hash recording (SHA-256)', work: async () => truncHash(u.sha256, 6) },
      {
        label: 'Decode audio in your browser',
        work: async () => {
          try {
            setClip(await decodeFile(u.file))
          } catch (e) {
            setErr(`Your browser could not decode this audio: ${(e as Error).message}`)
            return 'failed'
          }
        },
      },
      { label: 'Short-time Fourier transform', work: async () => 'local' },
      {
        label: 'Voice-clone model',
        work: async () => {
          try {
            const r = (await analyze.mutateAsync({ input: u.file, reference: ref?.file })).result
            setResult(r)
            return r.status
          } catch (e) {
            setResult({ modality: 'voice', probability: null, status: 'failed', modelId: 'voice-cnn-lstm', modelVersion: 'n/a', origin: 'user-upload', indicators: [{ label: 'Backend error', value: (e as Error).message, severity: 'critical' }], attributions: [] })
            return 'failed'
          }
        },
      },
    ])
  }

  const duration = clip ? clip.samples.length / clip.sampleRate : v?.durationSec ?? 0
  const title = ev ? ev.title : src?.kind === 'upload' ? src.file.name : ''

  if (!src)
    return <Intake m="voice" icon={<AudioLines size={22} />} title="Is this voice real?" detail="Drop a call recording to see its waveform and spectrogram, the segments that sound synthetic, and how closely it matches the claimed speaker." accept="WAV, MP3, M4A, OGG · max 25 MB" onFile={loadUpload} samples={samples} onSample={loadSample} />

  return (
    <div className="space-y-4">
      <div className="grid gap-4 xl:grid-cols-[280px_minmax(0,1fr)_340px]">
        {/* input */}
        <div className="space-y-4">
          <Pane title="Recording">
            <div className="flex items-center gap-3 rounded-xl border p-3" style={{ borderColor: `${COLOR}55`, background: `${COLOR}0d` }}>
              <FileAudio size={16} style={{ color: COLOR }} />
              <div className="min-w-0 flex-1">
                <div className="truncate text-[12.5px] font-medium text-tx">{title}</div>
                <div className="font-mono text-[10.5px] text-tx-3">{ev ? `sample · ${ev.campaignId}${v ? ` · ${v.durationSec}s` : ''}` : src.kind === 'upload' ? formatBytes(src.file.size) : ''}</div>
              </div>
              <button onClick={() => loadUpload(null)} className="text-[11.5px] text-tx-3 hover:text-tx">Change</button>
            </div>
            <div className="mt-4">
              <div className="mb-1.5 flex items-center gap-1.5 text-[12.5px] font-medium text-tx-2">
                <UserRound size={14} /> Reference voice <span className="font-normal text-tx-3">(optional)</span>
              </div>
              <p className="mb-2 text-[11.5px] leading-snug text-tx-3">A known genuine recording of the claimed speaker, used for speaker comparison.</p>
              <Dropzone m="voice" value={ref} onChange={setRef} hint="Enrolled sample of the real speaker" />
            </div>
            <div className="mt-4">
              <SampleMenu samples={samples} onPick={loadSample} label="Try another sample" />
            </div>
          </Pane>
        </div>

        {/* waveform + spectrogram */}
        <div className="glass min-w-0 overflow-hidden">
          {src ? (
            <>
              <div className="flex flex-wrap items-center gap-3 border-b border-line px-4 py-3">
                <span className="grid size-9 place-items-center rounded-xl" style={{ background: `${COLOR}18`, color: COLOR }}>
                  <AudioLines size={17} />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[14px] font-semibold text-tx">{title}</div>
                  <div className="font-mono text-[11px] text-tx-3">
                    {duration ? `${fmt(duration)} · ` : ''}
                    {clip ? `${clip.sampleRate / 1000} kHz` : '…'}
                    {src.kind === 'upload' && ` · ${formatBytes(src.file.size)}`}
                  </div>
                </div>
                {phase === 'done' && <span className="rounded-full border border-ok/40 bg-ok/10 px-2.5 py-0.5 text-[11.5px] text-ok">Analysed</span>}
                {regions.length > 0 && phase === 'done' && (
                  <div className="flex items-center gap-3 text-[11px] text-tx-3">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="size-2.5 rounded-sm border border-critical bg-critical/20" /> Suspicious
                    </span>
                  </div>
                )}
              </div>
              {clip ? (
                <VoicePlayer clip={clip} regions={phase === 'done' ? regions : []} selected={sel} onSelect={setSel} transcript={phase === 'done' ? v?.transcript : undefined} />
              ) : err ? (
                <div className="p-6 text-[12.5px] text-critical">{err}</div>
              ) : (
                <div className="p-6">
                  <AnalysisProgress steps={steps} color={COLOR} />
                </div>
              )}
            </>
          ) : (
            <EmptyCanvas icon={<Waves size={24} />} color={COLOR} title="Upload a call recording or load a sample" detail="The waveform and spectrogram are computed in your browser. Suspicious segments appear only after analysis." />
          )}
        </div>

        {/* results */}
        <div className="space-y-3">
          <Pane title="Results & findings">
            {phase === 'analysing' ? (
              <AnalysisProgress steps={steps} color={COLOR} />
            ) : phase === 'done' && result ? (
              <div className="space-y-3">
                <ScoreHeadline d={result} label="Synthetic-speech probability" sampleNote={src?.kind === 'sample'} />
                <div className="space-y-3 px-0.5 pt-1">
                  <MetricBar label="Speaker similarity" value={v?.speakerSimilarity ?? null} color={C.info} hint="Cosine similarity to the enrolled voice" />
                  <MetricBar label="Embedding drift" value={v?.embeddingDrift ?? null} color={COLOR} />
                  <MetricBar label="Spectral anomaly" value={v?.spectroAnomaly ?? null} color={C.critical} />
                  <MetricBar label="Pitch-jitter anomaly" value={v?.pitchJitter ?? null} color={C.high} />
                </div>
                {v ? (
                  <p className="rounded-xl border border-line bg-surface-2/40 p-3 text-[12px] leading-relaxed text-tx-2">
                    Likely synthetic ({Math.round((result.probability ?? 0) * 100)}%). The caller resembles {v.claimedSpeaker.split(' —')[0]} (similarity {v.speakerSimilarity.toFixed(2)}), but embedding drift and unnaturally stable pitch are consistent with a cloned voice.
                  </p>
                ) : (
                  <p className="rounded-xl border border-line bg-surface-2/40 p-3 text-[12px] leading-relaxed text-tx-3">
                    The waveform and spectrogram are real computations on your file. Clone probability, speaker comparison and suspicious segments need the voice model.
                  </p>
                )}
              </div>
            ) : (
              <ResultsPlaceholder phase={phase} />
            )}
          </Pane>
          {phase === 'done' && result && (
            <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="space-y-2">
              <Collapsible title="Segment analysis" icon={<Waves size={14} />} count={regions.length} defaultOpen={regions.length > 0}>
                {regions.length ? (
                  <ul className="space-y-2">
                    {regions.map((r) => (
                      <li key={r.id} className="text-[12px]">
                        <div className="flex justify-between">
                          <span className="font-medium text-critical">{r.label}</span>
                          <span className="font-mono text-[11px] text-tx-3">+{r.attribution.toFixed(2)}</span>
                        </div>
                        <div className="text-tx-3">{r.evidence}</div>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <div className="text-[12px] text-tx-3">No segments: the model did not run.</div>
                )}
              </Collapsible>
              <Collapsible title="Model evidence" icon={<Boxes size={14} />} count={result.indicators.length}>
                <ul className="space-y-1.5 text-[12px]">
                  {result.indicators.map((i) => (
                    <li key={i.label} className="flex justify-between gap-3">
                      <span className="text-tx-3">{i.label}</span>
                      <span className="text-right text-tx-2">{i.value}</span>
                    </li>
                  ))}
                  {result.attributions.map((a) => (
                    <li key={a.feature} className="flex items-center gap-2 font-mono text-[11px]">
                      <span className="flex-1 truncate text-tx-3">{a.feature}</span>
                      <span style={{ color: a.value >= 0 ? C.critical : C.ok }}>{a.value >= 0 ? '+' : ''}{a.value.toFixed(2)}</span>
                    </li>
                  ))}
                </ul>
              </Collapsible>
              <Collapsible title="Speaker comparison" icon={<UserRound size={14} />}>
                {v ? (
                  <div className="space-y-2 text-[12px]">
                    <div className="flex justify-between"><span className="text-tx-3">Claimed speaker</span><span className="text-right text-tx-2">{v.claimedSpeaker}</span></div>
                    <div className="flex justify-between"><span className="text-tx-3">Caller ID</span><span className="font-mono text-tx-2">{v.callerId}</span></div>
                    <div className="flex justify-between"><span className="text-tx-3">Reference</span><span className="text-tx-2">{ref ? ref.name : 'Enrolled voiceprint (sample)'}</span></div>
                    <p className="pt-1 text-[11.5px] text-tx-3">High similarity alone does not prove authenticity: clones are built to match the target. Drift and spectral cues carry the signal.</p>
                  </div>
                ) : (
                  <div className="text-[12px] text-tx-3">{ref ? `Reference ${ref.name} is hashed (${truncHash(ref.sha256, 6)}). Comparison requires the voice model.` : 'Add a reference voice to compare speakers once a model is connected.'}</div>
                )}
              </Collapsible>
            </motion.div>
          )}
        </div>
      </div>

      {phase === 'done' && (
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="glass flex flex-wrap items-center gap-3 p-3">
          <div className="px-2">
            <div className="text-[13px] font-semibold text-tx">Suspicious segments ({regions.length})</div>
            <div className="text-[11.5px] text-tx-3">{regions.length ? 'Click to jump and play' : 'None: no model output'}</div>
          </div>
          <div className="flex flex-1 flex-wrap gap-2">
            {regions.map((r, i) => (
              <button key={r.id} onClick={() => setSel(r.id)} className={cn('flex items-center gap-2.5 rounded-xl border px-3 py-2 text-left transition-colors', sel === r.id ? 'border-critical/60 bg-critical/10' : 'border-line hover:border-line-strong')}>
                <span className="grid size-7 place-items-center rounded-full border border-line-strong">
                  <Play size={11} />
                </span>
                <span>
                  <span className="block text-[12px] font-medium text-tx">Segment {i + 1} · {r.label}</span>
                  <span className="block font-mono text-[10.5px] text-tx-3">
                    {r.start.toFixed(1)}s – {r.end.toFixed(1)}s
                  </span>
                </span>
                <span className={cn('rounded-full px-1.5 text-[10px] font-semibold', r.attribution > 0.12 ? 'bg-critical/15 text-critical' : 'bg-high/15 text-high')}>{r.attribution > 0.12 ? 'High' : 'Medium'}</span>
              </button>
            ))}
          </div>
          <AddToInvestigation m="voice" src={src} />
        </motion.div>
      )}
    </div>
  )
}
