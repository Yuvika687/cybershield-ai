import { useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { toast } from 'sonner'
import { Bell, Bot, BrainCircuit, Lock, Palette, Plug, RefreshCw, RotateCcw, ShieldCheck, UserRound, Wind } from 'lucide-react'
import { Badge, Button, Segmented } from '@/components/ui/primitives'
import { Slider, Switch } from '@/components/ui/controls'
import { ModalityIcon } from '@/components/ui/data'
import { useApp } from '@/store/app'
import { useHealth } from '@/services/queries'
import { API_BASE, API_MODE, API_STREAM, type ConnState } from '@/services/api'
import { MODALITIES } from '@/domain/types'
import { C, MOD_COLOR, MOD_LABEL } from '@/lib/theme'
import { cn, formatDateTime, formatINR } from '@/lib/utils'
import { PageHero } from '@/components/ui/PageTabs'

const STATE: Record<ConnState, { c: string; l: string }> = { connected: { c: C.ok, l: 'Connected' }, demo: { c: C.info, l: 'Sample mode' }, 'not-configured': { c: C.text3, l: 'Not configured' }, failed: { c: C.critical, l: 'Failed' } }

const SECTIONS = [
  { k: 'profile', label: 'Profile', icon: UserRound },
  { k: 'appearance', label: 'Appearance & theme', icon: Palette },
  { k: 'notifications', label: 'Notifications', icon: Bell },
  { k: 'motion', label: 'Motion', icon: Wind },
  { k: 'model', label: 'Model configuration', icon: BrainCircuit },
  { k: 'policy', label: 'Risk & response policies', icon: Bot },
  { k: 'integrations', label: 'Backend integrations', icon: Plug },
] as const
type Section = (typeof SECTIONS)[number]['k']

function Row({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line py-4 last:border-0">
      <div className="min-w-0">
        <div className="text-[13px] text-tx">{label}</div>
        {hint && <div className="mt-0.5 text-[11.5px] text-tx-3">{hint}</div>}
      </div>
      <div className="flex items-center gap-3">{children}</div>
    </div>
  )
}

function Num({ v, set, min, max, step, fmt, color }: { v: number; set: (n: number) => void; min: number; max: number; step: number; fmt: (n: number) => string; color?: string }) {
  return (
    <div className="flex w-[280px] items-center gap-3">
      <Slider value={v} onChange={set} min={min} max={max} step={step} color={color} label="value" />
      <span className="num w-24 text-right font-mono text-[12px] text-tx">{fmt(v)}</span>
    </div>
  )
}

function Advanced({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="mt-2">
      <button onClick={() => setOpen(!open)} className="text-[12px] text-cyan hover:underline">
        {open ? 'Hide advanced' : 'Show advanced'}
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
            {children}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

export default function Settings() {
  const [sec, setSec] = useState<Section>('profile')
  const s = useApp((x) => x.settings)
  const { setSettings, resetSettings, resetDemo } = useApp.getState()
  const health = useHealth()
  const cur = SECTIONS.find((x) => x.k === sec)!

  return (
    <div className="mx-auto max-w-[1120px]">
      <PageHero className="mb-6" icon={cur.icon} accent="#22d3ee" eyebrow={`Settings · ${cur.label}`} title="Settings" sub="Profile, appearance, motion, models, risk policies and backend integrations." right={
        <Button variant="ghost" icon={<RotateCcw size={14} />} onClick={() => { resetSettings(); toast.success('Settings restored to defaults') }}>
          Restore defaults
        </Button>
        } />
      <div className="grid gap-6 md:grid-cols-[230px_minmax(0,1fr)]">
        <nav className="flex gap-1 overflow-x-auto md:flex-col" aria-label="Settings sections">
          {SECTIONS.map((x) => (
            <button key={x.k} onClick={() => setSec(x.k)} className={cn('relative flex h-10 shrink-0 items-center gap-2.5 rounded-xl px-3 text-left text-[13px]', sec === x.k ? 'text-tx' : 'text-tx-3 hover:text-tx-2')}>
              {sec === x.k && <motion.span layoutId="settings-sec" className="absolute inset-0 rounded-xl bg-surface-3" />}
              <x.icon size={15} className={cn('relative', sec === x.k && 'text-cyan')} />
              <span className="relative whitespace-nowrap">{x.label}</span>
            </button>
          ))}
        </nav>

        <AnimatePresence mode="wait">
          <motion.section key={sec} initial={{ opacity: 0, x: 8 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }} className="glass min-h-[420px] px-6 py-5">
            <h2 className="mb-1 flex items-center gap-2 text-[16px] font-semibold">
              <cur.icon size={17} className="text-cyan" /> {cur.label}
            </h2>

            {sec === 'profile' && (
              <>
                <div className="flex items-center gap-4 border-b border-line py-5">
                  <span className="grid size-14 place-items-center rounded-full bg-cyan/12 text-cyan">
                    <UserRound size={24} />
                  </span>
                  <div>
                    <div className="text-[15px] font-semibold">Local session</div>
                    <div className="text-[12.5px] text-tx-3">Sign-in and user accounts will connect here once authentication is added.</div>
                  </div>
                </div>
                <Row label="Display name" hint="Recorded on approval decisions and ledger entries">
                  <span className="font-mono text-[12.5px] text-tx-2">Analyst</span>
                </Row>
                <Row label="Currency · timezone">
                  <span className="font-mono text-[12.5px] text-tx-2">
                    {s.currency} · {s.timezone}
                  </span>
                </Row>
                <Row label="Evidence storage" hint="Held in memory only and cleared when you close the tab">
                  <Badge color={C.ok}>
                    <ShieldCheck size={10} /> Not persisted
                  </Badge>
                </Row>
                <Row label="Reset workspace" hint="Clears your investigations and restores the single sample case">
                  <Button size="sm" variant="danger" icon={<RotateCcw size={13} />} onClick={() => { resetDemo(); toast.success('Workspace reset') }}>
                    Reset
                  </Button>
                </Row>
              </>
            )}

            {sec === 'appearance' && (
              <>
                <Row label="Theme">
                  <Segmented size="sm" value={s.theme} onChange={(theme) => setSettings({ theme })} options={[{ value: 'dark', label: 'Dark' }, { value: 'light', label: 'Light' }]} />
                </Row>
                <Row label="Density" hint="Compact fits more rows in tables and lists">
                  <Segmented size="sm" value={s.density} onChange={(density) => setSettings({ density })} options={[{ value: 'comfortable', label: 'Comfortable' }, { value: 'compact', label: 'Compact' }]} />
                </Row>
              </>
            )}

            {sec === 'notifications' && (
              <>
                {(
                  [
                    ['approvals', 'Approval requests', 'When the agent needs a human decision on a Tier 2 action'],
                    ['highRisk', 'High-risk investigations', 'When a campaign crosses the alert probability threshold'],
                    ['verification', 'Verification results', 'When an executed action passes or fails its post-conditions'],
                    ['sound', 'Sound', 'Play a short tone with high-priority alerts'],
                  ] as const
                ).map(([k, l, h]) => (
                  <Row key={k} label={l} hint={h}>
                    <Switch checked={s.notifications[k]} onChange={(v) => setSettings({ notifications: { ...s.notifications, [k]: v } })} label={l} />
                  </Row>
                ))}
              </>
            )}

            {sec === 'motion' && (
              <>
                <Row label="Reduce motion" hint="Stops graph signals, waveform motion and decorative transitions. Also follows your OS preference.">
                  <Switch checked={s.reducedMotion} onChange={(reducedMotion) => setSettings({ reducedMotion })} label="Reduce motion" />
                </Row>
              </>
            )}

            {sec === 'model' && (
              <>
                {MODALITIES.map((m) => (
                  <Row key={m} label={`${MOD_LABEL[m]} reliability`} hint="How much this detector is trusted in fusion">
                    <ModalityIcon m={m} size={14} />
                    <Num v={s.weights[m]} set={(v) => setSettings({ weights: { ...s.weights, [m]: v } })} min={0} max={1} step={0.01} fmt={(v) => v.toFixed(2)} color={MOD_COLOR[m]} />
                  </Row>
                ))}
                <Advanced>
                  <Row label="Corroboration factor λ" hint="P* = min(1, P꜀ · (1 + λ(m − 1)))">
                    <Num v={s.lambda} set={(lambda) => setSettings({ lambda })} min={0} max={0.3} step={0.01} fmt={(v) => v.toFixed(2)} color={C.xmodal} />
                  </Row>
                  <Row label="Temporal decay τ" hint="Link weight w = s · exp(−|Δt| / τ)">
                    <Num v={s.tauHours} set={(tauHours) => setSettings({ tauHours })} min={6} max={240} step={1} fmt={(v) => `${v} h`} color={C.xmodal} />
                  </Row>
                  <p className="pt-3 text-[11.5px] text-tx-3">Defaults (0.63 / 0.60 / 0.60, λ 0.05) reproduce the patent's worked example. In production they are learned from labelled data.</p>
                </Advanced>
              </>
            )}

            {sec === 'policy' && (
              <>
                <Row label="Alert probability threshold" hint="Campaigns above this are flagged high-risk">
                  <Num v={s.thresholds.alertProbability} set={(v) => setSettings({ thresholds: { ...s.thresholds, alertProbability: v } })} min={0.2} max={0.95} step={0.01} fmt={(v) => v.toFixed(2)} color={C.high} />
                </Row>
                <Row label="Tier 0 — run automatically" hint="Read-only and reversible: forensic packages, alerts, report drafts">
                  <Switch checked={s.agentPolicy.tier0Auto} onChange={(v) => setSettings({ agentPolicy: { ...s.agentPolicy, tier0Auto: v } })} label="Tier 0 auto" />
                </Row>
                <Row label="Tier 1 — run automatically above confidence" hint="Reversible containment: quarantine, payment hold">
                  <Switch checked={s.agentPolicy.tier1Auto} onChange={(v) => setSettings({ agentPolicy: { ...s.agentPolicy, tier1Auto: v } })} label="Tier 1 auto" />
                </Row>
                <Row label="Tier 2 — always requires human approval" hint="Irreversible actions such as account freeze or payee block">
                  <Badge color={C.critical}>
                    <Lock size={10} /> Always on
                  </Badge>
                </Row>
                <Advanced>
                  <Row label="Tier 1 confidence threshold">
                    <Num v={s.thresholds.tier1Confidence} set={(v) => setSettings({ thresholds: { ...s.thresholds, tier1Confidence: v } })} min={0.5} max={0.99} step={0.01} fmt={(v) => `P* ≥ ${v.toFixed(2)}`} color={C.warn} />
                  </Row>
                  <Row label="Hold-transaction loss threshold">
                    <Num v={s.thresholds.holdLoss} set={(v) => setSettings({ thresholds: { ...s.thresholds, holdLoss: v } })} min={10_000} max={1_000_000} step={5_000} fmt={formatINR} color={C.high} />
                  </Row>
                  <Row label="Block loss threshold">
                    <Num v={s.thresholds.blockLoss} set={(v) => setSettings({ thresholds: { ...s.thresholds, blockLoss: v } })} min={10_000} max={2_000_000} step={5_000} fmt={formatINR} color={C.critical} />
                  </Row>
                  <Row label="Default false-positive cost">
                    <Num v={s.defaultFalsePositiveCost} set={(defaultFalsePositiveCost) => setSettings({ defaultFalsePositiveCost })} min={0} max={200_000} step={1_000} fmt={formatINR} color={C.text2} />
                  </Row>
                  <Row label="Verify every action’s post-conditions">
                    <Switch checked={s.agentPolicy.verificationRequired} onChange={(v) => setSettings({ agentPolicy: { ...s.agentPolicy, verificationRequired: v } })} label="Verification required" />
                  </Row>
                </Advanced>
              </>
            )}

            {sec === 'integrations' && (
              <>
                <div className="flex items-center justify-between py-3">
                  <span className="text-[12.5px] text-tx-3">
                    Mode: <span className="text-tx">{API_MODE === 'live' ? 'Live backend' : 'Frontend only — sample results'}</span>
                  </span>
                  <Button size="xs" variant="ghost" icon={<RefreshCw size={12} className={health.isFetching ? 'animate-spin' : ''} />} onClick={() => health.refetch()}>
                    Check now
                  </Button>
                </div>
                <div className="grid gap-2 md:grid-cols-2">
                  {(health.data?.services ?? []).map((svc) => (
                    <div key={svc.id} className="flex items-start gap-3 rounded-xl border border-line p-3">
                      <span className="mt-1.5 size-2 shrink-0 rounded-full" style={{ background: STATE[svc.state].c }} />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[12.5px] font-medium">{svc.label}</span>
                          <Badge color={STATE[svc.state].c}>{STATE[svc.state].l}</Badge>
                        </div>
                        <div className="mt-0.5 text-[11px] leading-snug text-tx-3">{svc.detail}</div>
                      </div>
                    </div>
                  ))}
                  {[
                    ['Payment system', 'Hold / release transactions'],
                    ['Mail platform', 'Quarantine messages'],
                    ['Core banking', 'Freeze beneficiary accounts'],
                    ['Threat-intel provider', 'Domain, IP and phone reputation'],
                  ].map(([l, d]) => (
                    <div key={l} className="flex items-start gap-3 rounded-xl border border-dashed border-line-strong p-3">
                      <span className="mt-1.5 size-2 shrink-0 rounded-full bg-tx-3/50" />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[12.5px] font-medium">{l}</span>
                          <Badge color={C.text3}>Not configured</Badge>
                        </div>
                        <div className="mt-0.5 text-[11px] text-tx-3">{d}</div>
                      </div>
                    </div>
                  ))}
                </div>
                <Advanced>
                  <div className="mt-2 rounded-xl border border-line bg-bg-2/50 p-3 font-mono text-[11.5px] leading-[1.9] text-tx-3">
                    <div>VITE_API_MODE=<span className="text-tx-2">{API_MODE}</span></div>
                    <div>VITE_API_BASE_URL=<span className="text-tx-2">{API_BASE || '(unset)'}</span></div>
                    <div>VITE_API_STREAM_URL=<span className="text-tx-2">{API_STREAM || '(unset)'}</span></div>
                    {health.data && <div>last checked {formatDateTime(health.data.checkedAt)}</div>}
                  </div>
                  <p className="pt-2 text-[11.5px] text-tx-3">A failed live call is shown as Failed. It is never replaced with sample predictions.</p>
                </Advanced>
              </>
            )}
          </motion.section>
        </AnimatePresence>
      </div>
    </div>
  )
}
