/* ------------------------------------------------------------------ */
/* Central application store.                                          */
/* One World object drives every page: dashboard, graph, risk, agent,  */
/* approvals, evidence and the simulator all read and write it.        */
/* Evidence is held in memory only — never persisted to browser storage.*/
/* ------------------------------------------------------------------ */
import { create } from 'zustand'
import type { ApprovalDecision, Entity, Settings, User } from '@/domain/types'
import { DEFAULT_SETTINGS } from '@/domain/defaults'
import { buildSteps, removeCampaign, seedWorld, specFromWorld, SPEC_REGISTRY, type Step, type World } from '@/domain/world'
import { SCENARIO_FACTORIES, type EventSpec, type ScenarioId, type ScenarioSpec } from '@/domain/scenarios'

/* ----------------------------- steps cache ------------------------- */
const specCache = new Map<string, ScenarioSpec>()
const stepCache = new Map<string, Step[]>()

export function registerSpec(spec: ScenarioSpec) {
  specCache.set(spec.campaignId, spec)
  stepCache.set(spec.campaignId, buildSteps(spec))
}
export function stepsFor(cid: string): Step[] {
  let s = stepCache.get(cid)
  if (!s) {
    const factory = SPEC_REGISTRY[cid]
    if (!factory) return []
    registerSpec(factory())
    s = stepCache.get(cid)!
  }
  return s
}
export const specFor = (cid: string) => {
  stepsFor(cid)
  return specCache.get(cid)
}

/** Where each seeded campaign sits in its 18-step pipeline. */
const SEED_CURSOR: Record<string, number> = { 'CAM-024': 14 }

export const SIM_CAMPAIGN: Record<ScenarioId, string> = {
  coordinated: 'CAM-024',
  phishing: 'SIM-101',
  voice: 'SIM-102',
  forgery: 'SIM-103',
  legit: 'SIM-104',
  incomplete: 'SIM-105',
}

export type SimStatus = 'idle' | 'running' | 'paused' | 'waiting' | 'complete'
export interface SimState {
  scenarioId: ScenarioId
  campaignId: string | null
  status: SimStatus
  speed: number
  /** index of the step currently being shown (in progress), null when none */
  activeStep: number | null
  startedAt: number | null
}

/** Single local session until authentication is connected. */
export const LOCAL_USER: User = { id: 'u-local', name: 'Analyst', email: '', role: 'Investigator', initials: 'A' }

const SETTINGS_KEY = 'cybershield.settings.v1'
const USER_KEY = 'cybershield.session.v1'

function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY)
    if (raw) return { ...DEFAULT_SETTINGS, ...JSON.parse(raw), agentPolicy: { ...DEFAULT_SETTINGS.agentPolicy, ...JSON.parse(raw).agentPolicy, tier2RequiresApproval: true }, notifications: { ...DEFAULT_SETTINGS.notifications, ...JSON.parse(raw).notifications } }
  } catch {
    /* ignore */
  }
  return DEFAULT_SETTINGS
}

export interface AppState {
  world: World
  settings: Settings
  cursors: Record<string, number>
  sim: SimState
  user: User | null
  activeCampaignId: string
  /** campaigns currently being advanced by the background runner */
  running: Record<string, boolean>
  ui: { commandOpen: boolean; notificationsOpen: boolean; mobileNav: boolean }

  login: (u: User) => void
  logout: () => void
  setSettings: (patch: Partial<Settings>) => void
  resetSettings: () => void
  setActiveCampaign: (id: string) => void
  setUi: (patch: Partial<AppState['ui']>) => void
  markNotificationsRead: () => void

  decide: (approvalId: string, decision: ApprovalDecision['decision'], comment: string, modification?: string) => void
  advance: (cid: string) => boolean
  runCampaign: (cid: string, intervalMs?: number) => void
  createInvestigation: (spec: ScenarioSpec, intervalMs?: number) => void
  /** add an analysed artefact to an existing investigation and re-run correlation */
  addEvidence: (cid: string, event: EventSpec, entities: Entity[]) => void
  /** load one of the bundled sample investigations */
  loadSample: (cid: string) => void
  logLedger: (cid: string, recordId: string, kind: 'access' | 'export', detail: string) => void

  simSelect: (id: ScenarioId) => void
  simStart: () => void
  simPause: () => void
  simResume: () => void
  simNext: () => void
  simReset: () => void
  simSpeed: (x: number) => void
  resetDemo: () => void
}

let simTimer: ReturnType<typeof setTimeout> | null = null
const runTimers = new Map<string, ReturnType<typeof setTimeout>>()
const nowIso = () => new Date().toISOString()

function buildSeed(settings: Settings) {
  const world = seedWorld(settings)
  for (const cid of Object.keys(SEED_CURSOR)) stepsFor(cid)
  return { world, cursors: { ...SEED_CURSOR } }
}

const initialSettings = loadSettings()
const seed = buildSeed(initialSettings)

export const useApp = create<AppState>()((set, get) => {
  /* ---------- simulator loop (lives in the store, survives navigation) ---------- */
  const clearSim = () => {
    if (simTimer) clearTimeout(simTimer)
    simTimer = null
  }
  const simBegin = () => {
    clearSim()
    const { sim, cursors } = get()
    const cid = sim.campaignId
    if (!cid || sim.status !== 'running') return
    const steps = stepsFor(cid)
    const i = cursors[cid] ?? 0
    if (i >= steps.length) {
      set({ sim: { ...get().sim, status: 'complete', activeStep: null } })
      return
    }
    const step = steps[i]
    if (step.ready && !step.ready(get().world)) {
      set({ sim: { ...get().sim, status: 'waiting', activeStep: i } })
      simTimer = setTimeout(pollWaiting, 400)
      return
    }
    if (step.onBegin) set({ world: step.onBegin(get().world) })
    set({ sim: { ...get().sim, activeStep: i } })
    simTimer = setTimeout(() => {
      get().advance(cid)
      simBegin()
    }, step.durationMs / get().sim.speed)
  }
  const pollWaiting = () => {
    const { sim } = get()
    if (sim.status !== 'waiting' || !sim.campaignId) return
    const steps = stepsFor(sim.campaignId)
    const i = get().cursors[sim.campaignId] ?? 0
    if (steps[i]?.ready?.(get().world) ?? true) {
      set({ sim: { ...sim, status: 'running' } })
      simBegin()
    } else simTimer = setTimeout(pollWaiting, 400)
  }

  return {
    world: seed.world,
    settings: initialSettings,
    cursors: seed.cursors,
    sim: { scenarioId: 'coordinated', campaignId: null, status: 'idle', speed: 1, activeStep: null, startedAt: null },
    user: LOCAL_USER,
    activeCampaignId: 'CAM-024',
    running: {},
    ui: { commandOpen: false, notificationsOpen: false, mobileNav: false },

    login: (u) => {
      sessionStorage.setItem(USER_KEY, JSON.stringify(u))
      set({ user: u })
    },
    logout: () => {
      sessionStorage.removeItem(USER_KEY)
      set({ user: LOCAL_USER })
    },
    setSettings: (patch) => {
      const settings = { ...get().settings, ...patch }
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings))
      set({ settings })
    },
    resetSettings: () => {
      localStorage.removeItem(SETTINGS_KEY)
      set({ settings: { ...DEFAULT_SETTINGS, theme: get().settings.theme } })
    },
    setActiveCampaign: (id) => set({ activeCampaignId: id }),
    setUi: (patch) => set({ ui: { ...get().ui, ...patch } }),
    markNotificationsRead: () => {
      const w = get().world
      set({ world: { ...w, notifications: w.notifications.map((n) => ({ ...n, read: true })) } })
    },

    /* ------------------------- human approvals ------------------------ */
    decide: (approvalId, decision, comment, modification) => {
      const { world, user, sim } = get()
      const ap = world.approvals[approvalId]
      if (!ap || !user) return
      if (ap.status !== 'requested' && ap.status !== 'more-evidence') return
      const status = decision === 'approved' || decision === 'modified' ? 'approved' : decision === 'rejected' ? 'rejected' : 'more-evidence'
      const action = world.actions[ap.actionId]
      let w: World = {
        ...world,
        approvals: { ...world.approvals, [approvalId]: { ...ap, status, decision: { decision, by: user.name, at: nowIso(), comment, modification } } },
      }
      if (decision === 'modified' && action && modification) {
        w = { ...w, actions: { ...w.actions, [action.id]: { ...action, input: `${action.input} · modified: ${modification}` } } }
      }
      set({ world: w })
      // resume the campaign pipeline unless the simulator is driving it
      const simDriving = sim.campaignId === ap.campaignId && sim.status !== 'idle' && sim.status !== 'complete'
      if (!simDriving && status !== 'more-evidence') get().runCampaign(ap.campaignId, 900)
    },

    /** Apply the next pipeline step for a campaign if it is ready. */
    advance: (cid) => {
      const steps = stepsFor(cid)
      const i = get().cursors[cid] ?? 0
      const step = steps[i]
      if (!step) return false
      const { world, settings } = get()
      if (step.ready && !step.ready(world)) return false
      const w1 = step.onBegin && get().sim.campaignId !== cid ? step.onBegin(world) : world
      set({ world: step.apply(w1, settings), cursors: { ...get().cursors, [cid]: i + 1 } })
      return true
    },

    runCampaign: (cid, intervalMs = 700) => {
      const prev = runTimers.get(cid)
      if (prev) clearTimeout(prev)
      set({ running: { ...get().running, [cid]: true } })
      const tick = () => {
        const ok = get().advance(cid)
        const done = (get().cursors[cid] ?? 0) >= stepsFor(cid).length
        if (!ok || done) {
          runTimers.delete(cid)
          set({ running: { ...get().running, [cid]: false } })
          return
        }
        runTimers.set(cid, setTimeout(tick, intervalMs))
      }
      runTimers.set(cid, setTimeout(tick, 250))
    },

    createInvestigation: (spec, intervalMs = 650) => {
      registerSpec(spec)
      set({ world: removeCampaign(get().world, spec.campaignId), cursors: { ...get().cursors, [spec.campaignId]: 0 }, activeCampaignId: spec.campaignId })
      get().runCampaign(spec.campaignId, intervalMs)
    },

    addEvidence: (cid, event, entities) => {
      const base = specFor(cid) ?? specFromWorld(get().world, cid)
      const known = new Set(base.entities.map((e) => e.id))
      const spec: ScenarioSpec = {
        ...base,
        events: [...base.events.filter((e) => e.id !== event.id), event].sort((a, b) => (a.timestamp < b.timestamp ? -1 : 1)),
        entities: [...base.entities, ...entities.filter((e) => !known.has(e.id))],
        missing: base.missing.filter((m) => m !== event.modality),
      }
      get().createInvestigation(spec)
    },
    loadSample: (cid) => {
      const f = SPEC_REGISTRY[cid]
      if (f) get().createInvestigation(f())
    },

    logLedger: (cid, recordId, kind, detail) => {
      const { world, user } = get()
      const chain = world.ledger[cid]
      if (!chain) return
      const who = user?.name ?? 'anonymous'
      const at = nowIso()
      // access/export logs are outside the hashed payload, so the chain stays verifiable
      const next = chain.map((r) =>
        r.id === recordId
          ? kind === 'access'
            ? { ...r, access: [...r.access, { at, who, action: detail }] }
            : { ...r, exports: [...r.exports, { at, who, format: detail }] }
          : r,
      )
      set({ world: { ...world, ledger: { ...world.ledger, [cid]: next } } })
    },

    /* ----------------------------- simulator --------------------------- */
    simSelect: (id) => {
      if (get().sim.status === 'running' || get().sim.status === 'waiting') return
      set({ sim: { ...get().sim, scenarioId: id, status: 'idle', activeStep: null, campaignId: null } })
    },
    simStart: () => {
      clearSim()
      const { sim } = get()
      const cid = SIM_CAMPAIGN[sim.scenarioId]
      const t = runTimers.get(cid)
      if (t) clearTimeout(t)
      const spec = sim.scenarioId === 'coordinated' ? SCENARIO_FACTORIES.coordinated() : SCENARIO_FACTORIES[sim.scenarioId]()
      registerSpec({ ...spec, campaignId: cid })
      set({
        world: removeCampaign(get().world, cid),
        cursors: { ...get().cursors, [cid]: 0 },
        activeCampaignId: cid,
        sim: { ...sim, campaignId: cid, status: 'running', activeStep: 0, startedAt: Date.now() },
      })
      simBegin()
    },
    simPause: () => {
      clearSim()
      const s = get().sim
      if (s.status === 'running' || s.status === 'waiting') set({ sim: { ...s, status: 'paused' } })
    },
    simResume: () => {
      const s = get().sim
      if (s.status !== 'paused') return
      set({ sim: { ...s, status: 'running' } })
      simBegin()
    },
    simNext: () => {
      const s = get().sim
      if (!s.campaignId) {
        get().simStart()
        get().simPause()
        return
      }
      clearSim()
      const ok = get().advance(s.campaignId)
      const done = (get().cursors[s.campaignId] ?? 0) >= stepsFor(s.campaignId).length
      const i = get().cursors[s.campaignId] ?? 0
      set({ sim: { ...get().sim, status: done ? 'complete' : ok ? 'paused' : 'waiting', activeStep: done ? null : i } })
      if (!ok && !done) simTimer = setTimeout(pollWaiting, 400)
    },
    simReset: () => {
      clearSim()
      const s = get().sim
      const cid = s.campaignId ?? SIM_CAMPAIGN[s.scenarioId]
      let w = removeCampaign(get().world, cid)
      const cursors = { ...get().cursors }
      delete cursors[cid]
      // seeded campaigns return to their seeded state
      if (SEED_CURSOR[cid] != null) {
        stepCache.delete(cid)
        specCache.delete(cid)
        const steps = stepsFor(cid)
        for (let i = 0; i < SEED_CURSOR[cid]; i++) w = steps[i].apply(w, get().settings)
        cursors[cid] = SEED_CURSOR[cid]
      }
      set({ world: w, cursors, sim: { ...s, status: 'idle', activeStep: null, campaignId: null, startedAt: null } })
    },
    simSpeed: (x) => set({ sim: { ...get().sim, speed: x } }),

    resetDemo: () => {
      clearSim()
      for (const t of runTimers.values()) clearTimeout(t)
      runTimers.clear()
      stepCache.clear()
      specCache.clear()
      const s = buildSeed(get().settings)
      set({ world: s.world, cursors: s.cursors, running: {}, activeCampaignId: 'CAM-024', sim: { ...get().sim, status: 'idle', activeStep: null, campaignId: null } })
    },
  }
})
