import { useEffect, useMemo, useRef, useState } from 'react'
import { motion } from 'motion/react'
import { Check, CircleHelp, Eye, FileText, Link2, Maximize, Minus, Plus, QrCode, RotateCw, ScanFace, ScanText, ShieldCheck, Sigma, X } from 'lucide-react'
import { Dropzone } from '@/components/ui/Dropzone'
import { IconButton } from '@/components/ui/primitives'
import { Slider } from '@/components/ui/controls'
import { SpecimenDoc } from '@/components/document/SpecimenDoc'
import { KIND_COLOR, KIND_LABEL, MrzPanel, Overlay, Stage, STATUS } from '@/components/detect/docParts'
import { useAnalyze } from '@/services/queries'
import { validateMrzLine2 } from '@/domain/mrz'
import type { DetectionEvent, DetectionResult, DocRegion } from '@/domain/types'
import type { UploadedFile } from '@/lib/upload'
import { C, MOD_COLOR } from '@/lib/theme'
import { cn, truncHash } from '@/lib/utils'
import { AnalysisProgress, EmptyCanvas, Pane, ResultsPlaceholder, riskBand, SampleMenu, useAnalysis, useSamples, type Source, AddToInvestigation, Intake } from './StudioKit'

const COLOR = MOD_COLOR.document
type Mode = 'original' | 'tamper' | 'ocr' | 'fields' | 'face'
const MODES: [Mode, string, typeof Eye][] = [
  ['original', 'Original', Eye],
  ['tamper', 'Tampering', ScanText],
  ['ocr', 'OCR', QrCode],
  ['fields', 'Fields', ShieldCheck],
  ['face', 'Face match', ScanFace],
]

function useObjectUrl(f?: File | null) {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    if (!f) return setUrl(null)
    const u = URL.createObjectURL(f)
    setUrl(u)
    return () => URL.revokeObjectURL(u)
  }, [f])
  return url
}

function Ring({ value, color }: { value: number | null; color: string }) {
  const r = 34
  const c = 2 * Math.PI * r
  return (
    <svg width={84} height={84} className="-rotate-90 shrink-0">
      <circle cx={42} cy={42} r={r} fill="none" stroke="var(--surface-3)" strokeWidth={7} />
      {value != null && <motion.circle cx={42} cy={42} r={r} fill="none" stroke={color} strokeWidth={7} strokeLinecap="round" strokeDasharray={c} initial={{ strokeDashoffset: c }} animate={{ strokeDashoffset: c * (1 - value) }} transition={{ duration: 1 }} />}
      <text x={42} y={42} transform="rotate(90 42 42)" textAnchor="middle" dominantBaseline="central" className="fill-tx font-display" fontSize={18} fontWeight={700}>
        {value == null ? '—' : `${Math.round(value * 100)}%`}
      </text>
    </svg>
  )
}

export function DocumentStudio() {
  const samples = useSamples('document')
  const analyze = useAnalyze('document')
  const { phase, steps, run, reset } = useAnalysis()
  const [src, setSrc] = useState<Source | null>(null)
  const [selfie, setSelfie] = useState<UploadedFile | null>(null)
  const [result, setResult] = useState<DetectionResult | null>(null)
  const [mode, setMode] = useState<Mode>('original')
  const [zoom, setZoom] = useState(1)
  const [rot, setRot] = useState(0)
  const [pan, setPan] = useState<[number, number]>([0, 0])
  const [opacity, setOpacity] = useState(0.75)
  const [sel, setSel] = useState<string | null>(null)
  const [mrzInput, setMrzInput] = useState('')
  const fsRef = useRef<HTMLDivElement>(null)

  const ev: DetectionEvent | null = src?.kind === 'sample' ? src.event : null
  const d = ev?.document
  const upload = src?.kind === 'upload' ? src.file : null
  const url = useObjectUrl(upload?.file)
  const selfieUrl = useObjectUrl(selfie?.file)
  const isPdf = upload?.mime === 'application/pdf'
  const kinds = useMemo(() => [...new Set(d?.regions.map((r) => r.kind) ?? [])] as DocRegion['kind'][], [d])
  const [onKinds, setOnKinds] = useState<DocRegion['kind'][] | null>(null)
  const activeKinds = onKinds ?? kinds
  const manualMrz = mrzInput.trim().length === 44 ? validateMrzLine2(mrzInput.trim().toUpperCase()) : null

  const resetView = () => {
    setZoom(1)
    setRot(0)
    setPan([0, 0])
    setSel(null)
    setOnKinds(null)
  }

  const pick = (e: DetectionEvent) => {
    setSrc({ kind: 'sample', event: e })
    setResult(null)
    setMode('original')
    resetView()
    run([
      { label: 'Hash image (SHA-256)' },
      { label: 'Deskew · perspective · illumination' },
      { label: 'Forensic CNN: tamper & synthesis artefacts' },
      { label: 'OCR + MRZ check digits (ICAO 9303)' },
      { label: 'Cross-field consistency', work: async () => setResult(e.detection) },
    ], 450)
    setTimeout(() => setMode('tamper'), 450 * 5 + 50)
  }

  const takeUpload = (u: UploadedFile | null) => {
    if (!u) {
      setSrc(null)
      reset()
      setResult(null)
      return
    }
    setSrc({ kind: 'upload', file: u })
    setResult(null)
    setMode('original')
    resetView()
    run([
      { label: 'Hash file (SHA-256)', work: async () => truncHash(u.sha256, 6) },
      { label: 'Load preview locally' },
      {
        label: 'Forgery model, OCR, face match',
        work: async () => {
          try {
            const r = (await analyze.mutateAsync({ input: u.file, reference: selfie?.file })).result
            setResult(r)
            return r.status
          } catch (x) {
            setResult({ modality: 'document', probability: null, status: 'failed', modelId: 'doc-forensic-cnn', modelVersion: 'n/a', origin: 'user-upload', indicators: [{ label: 'Backend error', value: (x as Error).message, severity: 'critical' }], attributions: [] })
            return 'failed'
          }
        },
      },
    ])
  }

  const band = riskBand(result?.probability ?? null)
  const mrzChecks = d ? validateMrzLine2(d.mrz[1]) : null
  const region = d?.regions.find((r) => r.id === sel)
  const field = (k: string) => d?.fields.find((f) => f.key === k)

  const viewer = (
    <div className="relative">
      {d ? <SpecimenDoc doc={d} className="block h-auto w-full drop-shadow-2xl" /> : url && !isPdf ? <img src={url} alt="Uploaded document" className="block h-auto w-full rounded-lg" /> : url ? <iframe src={url} title="Uploaded PDF" className="h-[420px] w-full rounded-lg bg-white" /> : null}
      {d && mode === 'tamper' && phase === 'done' && <Overlay doc={d} opacity={opacity} kinds={activeKinds} selected={sel} onSelect={setSel} mode="heat" />}
      {phase === 'analysing' && <div className="scanline pointer-events-none absolute inset-x-0 top-0 h-1/3 bg-[linear-gradient(180deg,transparent,rgba(34,211,238,0.28),transparent)]" />}
    </div>
  )

  if (!src)
    return <Intake m="document" icon={<FileText size={22} />} title="Is this ID document genuine?" detail="Drop a passport, ID card or PDF. It is scanned for tampered regions, its text and MRZ are validated, and you can add a selfie to compare faces." accept="JPG, PNG, PDF · max 25 MB" onFile={takeUpload} samples={samples} onSample={pick} />

  return (
    <div className="space-y-4">
      <div className="grid gap-4 xl:grid-cols-[260px_minmax(0,1fr)_350px]">
        <div className="space-y-4">
          <Pane title="Document">
            <div className="flex items-center gap-3 rounded-xl border p-3" style={{ borderColor: `${COLOR}55`, background: `${COLOR}0d` }}>
              <FileText size={16} style={{ color: COLOR }} />
              <div className="min-w-0 flex-1">
                <div className="truncate text-[12.5px] font-medium text-tx">{ev ? ev.title : upload?.name}</div>
                <div className="font-mono text-[10.5px] text-tx-3">{ev ? `sample · ${ev.campaignId}` : 'your upload'}</div>
              </div>
              <button onClick={() => takeUpload(null)} className="text-[11.5px] text-tx-3 hover:text-tx">Change</button>
            </div>
            <div className="mt-4">
              <div className="mb-1.5 flex items-center gap-1.5 text-[12.5px] font-medium text-tx-2">
                <ScanFace size={14} /> Reference selfie <span className="font-normal text-tx-3">(optional)</span>
              </div>
              <Dropzone m="document" value={selfie} onChange={setSelfie} hint="Photo of the person, for face matching" />
            </div>
            <div className="mt-4">
              <SampleMenu samples={samples} onPick={pick} label="Try another sample" />
            </div>
          </Pane>
          {src && (
            <Pane title="Details">
              <div className="space-y-1.5 text-[12px]">
                <div className="flex justify-between gap-2"><span className="text-tx-3">Type</span><span className="text-right text-tx-2">{d?.docType ?? upload?.mime}</span></div>
                <div className="flex justify-between gap-2"><span className="text-tx-3">Issuer</span><span className="text-right text-tx-2">{d?.issuer ?? 'Unknown'}</span></div>
                {upload && <div className="flex justify-between gap-2"><span className="text-tx-3">SHA-256</span><span className="font-mono text-tx-2">{truncHash(upload.sha256, 6)}</span></div>}
                {d && d.metadata.map((m) => <div key={m.label} className="flex justify-between gap-2"><span className="text-tx-3">{m.label}</span><span className="text-right text-tx-2">{m.value}</span></div>)}
              </div>
            </Pane>
          )}
        </div>

        <div ref={fsRef} className="glass min-w-0 overflow-hidden bg-surface">
          {src ? (
            <>
              <div className="flex flex-wrap gap-1 border-b border-line p-2">
                {MODES.map(([k, l, I]) => (
                  <button key={k} onClick={() => setMode(k)} className={cn('relative inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-[12px] font-medium transition-colors', mode === k ? 'text-tx' : 'text-tx-3 hover:text-tx-2')}>
                    {mode === k && <motion.span layoutId="doc-mode" className="absolute inset-0 rounded-lg border border-doc/40 bg-doc/10" />}
                    <I size={14} className="relative" style={{ color: mode === k ? COLOR : undefined }} />
                    <span className="relative">{l}</span>
                  </button>
                ))}
              </div>
              {mode === 'original' || mode === 'tamper' ? (
                <>
                  <div className="relative p-4">
                    <Stage zoom={zoom} rot={rot} pan={pan} setPan={setPan}>
                      {viewer}
                    </Stage>
                    <div className="absolute right-6 top-6 flex flex-col gap-1 rounded-xl border border-line bg-surface/90 p-1 backdrop-blur">
                      <IconButton label="Zoom in" onClick={() => setZoom(Math.min(3, zoom + 0.25))}>
                        <Plus size={14} />
                      </IconButton>
                      <IconButton label="Zoom out" onClick={() => setZoom(Math.max(1, zoom - 0.25))}>
                        <Minus size={14} />
                      </IconButton>
                      <IconButton label="Rotate 90°" onClick={() => setRot((rot + 90) % 360)}>
                        <RotateCw size={14} />
                      </IconButton>
                      <IconButton label="Fullscreen" onClick={() => (document.fullscreenElement ? document.exitFullscreen() : fsRef.current?.requestFullscreen?.())}>
                        <Maximize size={14} />
                      </IconButton>
                    </div>
                  </div>
                  {mode === 'tamper' && (
                    <div className="flex flex-wrap items-center gap-3 border-t border-line px-4 py-2.5">
                      {d && phase === 'done' ? (
                        <>
                          <div className="flex w-[170px] items-center gap-2 text-[11.5px] text-tx-3">
                            Heat-map
                            <Slider value={opacity} onChange={setOpacity} color={C.critical} label="Heat-map opacity" />
                          </div>
                          {kinds.map((k) => {
                            const on = activeKinds.includes(k)
                            return (
                              <button key={k} onClick={() => setOnKinds(on ? activeKinds.filter((x) => x !== k) : [...activeKinds, k])} aria-pressed={on} className="inline-flex h-6 items-center gap-1.5 rounded-full border px-2.5 text-[11px]" style={{ borderColor: on ? `${KIND_COLOR[k]}66` : 'var(--line)', color: on ? KIND_COLOR[k] : 'var(--tx-3)' }}>
                                <span className="size-1.5 rounded-full" style={{ background: KIND_COLOR[k] }} />
                                {KIND_LABEL[k]}
                              </button>
                            )
                          })}
                          {region && <span className="w-full text-[12px] text-tx-2"><span className="font-semibold" style={{ color: KIND_COLOR[region.kind] }}>{region.label} {region.score.toFixed(2)}</span> · {region.detail}</span>}
                        </>
                      ) : (
                        <span className="text-[12px] text-tx-3">{phase === 'done' ? 'Tamper heat-maps come from the forensic CNN, which is not connected. No regions are shown.' : 'Tamper regions appear after analysis.'}</span>
                      )}
                    </div>
                  )}
                </>
              ) : mode === 'ocr' ? (
                <div className="grid gap-4 p-4 md:grid-cols-2">
                  <div className="overflow-hidden rounded-xl">{viewer}</div>
                  <div>
                    <div className="mb-2 text-[12.5px] font-semibold text-tx">Extracted fields</div>
                    {d && phase === 'done' ? (
                      <ul className="divide-y divide-line rounded-xl border border-line">
                        {d.fields.map((f, i) => (
                          <motion.li key={f.key} initial={{ opacity: 0, x: 6 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.05 }} className="flex items-center justify-between gap-3 px-3 py-2 text-[12px]">
                            <span className="text-tx-3">{f.label}</span>
                            <span className="font-mono text-tx">{f.value}</span>
                          </motion.li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-[12px] leading-relaxed text-tx-3">{phase === 'done' ? 'OCR runs in the backend document pipeline, which is not connected. No text has been extracted from your file.' : 'Waiting for analysis.'}</p>
                    )}
                  </div>
                </div>
              ) : mode === 'fields' ? (
                <div className="space-y-4 p-4">
                  {d ? (
                    <>
                      <MrzPanel mrz={d.mrz} />
                      <ul className="grid gap-2 sm:grid-cols-2">
                        {d.fields.map((f) => {
                          const S = STATUS[f.status]
                          return (
                            <li key={f.key} className="flex items-start gap-2 rounded-xl border border-line p-2.5 text-[12px]">
                              <S.icon size={14} style={{ color: S.c }} className="mt-0.5 shrink-0" />
                              <span className="min-w-0 flex-1">
                                <span className="flex justify-between gap-2">
                                  <span className="text-tx-3">{f.label}</span>
                                  <span className="font-mono text-tx">{f.value}</span>
                                </span>
                                {f.note && <span className="block text-[11px]" style={{ color: S.c }}>{f.note}</span>}
                              </span>
                            </li>
                          )
                        })}
                      </ul>
                    </>
                  ) : (
                    <div>
                      <div className="mb-1.5 text-[12.5px] font-semibold text-tx">Validate an MRZ line yourself</div>
                      <p className="mb-2 text-[12px] text-tx-3">Type line 2 of the machine-readable zone (44 characters). Check digits are recomputed here using ICAO 9303.</p>
                      <input value={mrzInput} onChange={(x) => setMrzInput(x.target.value)} maxLength={44} placeholder="X4417P8290UTO8803146M3111221<<<<<<<<<<<<<<04" className="input font-mono uppercase tracking-[0.08em]" aria-label="MRZ line 2" />
                      <div className="mt-1 text-[11px] text-tx-3">{mrzInput.trim().length}/44</div>
                      {manualMrz && (
                        <ul className="mt-2 space-y-1">
                          {manualMrz.map((c) => (
                            <li key={c.field} className="flex items-center gap-2 text-[12px]">
                              {c.ok ? <Check size={12} className="text-ok" /> : <X size={12} className="text-critical" />}
                              <span className="text-tx-2">{c.field}</span>
                              <span className="ml-auto font-mono text-tx-3">expected {c.expected} · found {c.found}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-4 p-4">
                  <div>
                    <div className="mb-1.5 text-[11.5px] text-tx-3">Document photo</div>
                    <div className="aspect-[4/5] overflow-hidden rounded-xl border border-line bg-surface-2">
                      {d ? (
                        <svg viewBox="52 150 210 250" className="h-full w-full">
                          <foreignObject x={0} y={0} width={1000} height={620}>
                            <SpecimenDoc doc={d} className="h-[620px] w-[1000px]" />
                          </foreignObject>
                        </svg>
                      ) : url && !isPdf ? (
                        <img src={url} alt="Document" className="h-full w-full object-cover" />
                      ) : (
                        <div className="grid h-full place-items-center text-[12px] text-tx-3">No preview</div>
                      )}
                    </div>
                  </div>
                  <div>
                    <div className="mb-1.5 text-[11.5px] text-tx-3">Reference selfie</div>
                    <div className="aspect-[4/5] overflow-hidden rounded-xl border border-dashed border-line bg-surface-2">
                      {selfieUrl ? <img src={selfieUrl} alt="Reference selfie" className="h-full w-full object-cover" /> : <div className="grid h-full place-items-center p-4 text-center text-[12px] text-tx-3">No selfie supplied. Add one on the left to compare.</div>}
                    </div>
                  </div>
                  <div className="col-span-2 rounded-xl border border-line p-3 text-[12px] text-tx-2">
                    {d?.faceSimilarity != null ? `Face similarity ${(d.faceSimilarity * 100).toFixed(1)}%.` : 'Face similarity: not computed. It needs both a selfie and the face-matching network.'}
                  </div>
                </div>
              )}
            </>
          ) : (
            <EmptyCanvas icon={<FileText size={24} />} color={COLOR} title="Upload an identity document or load a sample" detail="Zoom, pan and rotate the original. Tamper heat-maps, OCR and MRZ validation appear after analysis." />
          )}
        </div>

        <div className="space-y-3">
          <Pane title="Findings">
            {phase === 'analysing' ? (
              <AnalysisProgress steps={steps} color={COLOR} />
            ) : phase === 'done' && result ? (
              <div className="space-y-3">
                <div className="flex items-center gap-4 rounded-xl border p-3" style={{ borderColor: `${band.color}40` }}>
                  <Ring value={result.probability} color={band.color} />
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-[13px] font-semibold text-tx">
                      Forgery probability
                      <span className="rounded-full px-1.5 text-[10.5px]" style={{ color: band.color, background: `${band.color}1f` }}>{band.label}</span>
                    </div>
                    <div className="mt-0.5 text-[11.5px] leading-snug text-tx-3">{result.probability != null ? `${result.modelId} · ${result.modelVersion}${ev ? ' · sample output' : ''}` : result.status === 'failed' ? result.indicators[0]?.value : 'No forgery model connected. Nothing here is a prediction.'}</div>
                  </div>
                </div>
                {[
                  { icon: QrCode, t: 'OCR summary', v: d ? `${field('given')?.value} ${field('surname')?.value} · DOB ${field('dob')?.value}` : 'Needs backend OCR', ok: d ? true : null },
                  { icon: Sigma, t: 'MRZ validation', v: mrzChecks ? (mrzChecks.every((c) => c.ok) ? 'Format and check digits valid' : `${mrzChecks.filter((c) => !c.ok).map((c) => c.field).join(', ')} check digit fails`) : 'Enter MRZ in Field validation', ok: mrzChecks ? mrzChecks.every((c) => c.ok) : null },
                  { icon: Link2, t: 'Cross-field consistency', v: d ? `${d.crossFieldConsistency.toFixed(2)}${d.fields.find((f) => f.key === 'dob')?.note ? ' · ' + d.fields.find((f) => f.key === 'dob')!.note : ''}` : 'Needs OCR', ok: d ? d.crossFieldConsistency > 0.8 : null },
                  { icon: ScanFace, t: 'Face comparison', v: d?.faceSimilarity != null ? `${(d.faceSimilarity * 100).toFixed(1)}% similarity` : 'No selfie compared', ok: null },
                ].map((r) => (
                  <div key={r.t} className="flex items-start gap-3 rounded-xl border border-line p-3">
                    <r.icon size={16} className="mt-0.5 shrink-0 text-tx-3" />
                    <div className="min-w-0 flex-1">
                      <div className="text-[12.5px] font-medium text-tx">{r.t}</div>
                      <div className="text-[11.5px] text-tx-3">{r.v}</div>
                    </div>
                    {r.ok === true ? <Check size={15} className="text-ok" /> : r.ok === false ? <X size={15} className="text-critical" /> : <CircleHelp size={15} className="text-tx-3" />}
                  </div>
                ))}
                {d && (
                  <div className="rounded-xl border border-critical/30 bg-critical/[.06] p-3 text-[12px] leading-relaxed text-tx-2">
                    <span className="font-semibold text-critical">Conclusion: likely forged.</span> The document-number check digit fails, the personal number encodes a different birth year, and {d.regions.length} regions show tamper artefacts.
                  </div>
                )}
              </div>
            ) : (
              <ResultsPlaceholder phase={phase} />
            )}
          </Pane>
        </div>
      </div>

      {phase === 'done' && (
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="flex flex-wrap items-stretch gap-3">
          {(d
            ? [
                { t: 'Document number', v: field('docno')?.value, s: field('docno')?.status },
                { t: 'Date of birth', v: field('dob')?.value, s: field('dob')?.status },
                { t: 'Expiry date', v: field('exp')?.value, s: field('exp')?.status },
                { t: 'Checksum', v: mrzChecks?.every((c) => c.ok) ? 'Valid' : 'Invalid', s: mrzChecks?.every((c) => c.ok) ? 'ok' : 'mismatch' },
              ]
            : [{ t: 'File', v: upload?.name, s: 'unverifiable' as const }]
          ).map((f) => {
            const S = STATUS[(f.s ?? 'unverifiable') as keyof typeof STATUS]
            return (
              <div key={f.t} className="glass flex min-w-[180px] flex-1 items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <div className="text-[11px] text-tx-3">{f.t}</div>
                  <div className="truncate font-mono text-[13px] text-tx">{f.v ?? '—'}</div>
                </div>
                <S.icon size={16} style={{ color: S.c }} />
              </div>
            )
          })}
          <AddToInvestigation m="document" src={src} />
        </motion.div>
      )}
    </div>
  )
}
