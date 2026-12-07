/* ------------------------------------------------------------------ */
/* Typed service layer. Two adapters share one contract:               */
/*  • DemoAdapter — no inference backend. It NEVER fabricates model     */
/*    scores for user uploads; it returns `unavailable` explicitly.    */
/*  • HttpAdapter — calls the real backend. Failures surface as errors */
/*    and are never silently replaced with demo predictions.          */
/* ------------------------------------------------------------------ */
import type { DetectionResult, Modality } from '@/domain/types'

export type ApiMode = 'demo' | 'live'
export type ConnState = 'connected' | 'demo' | 'not-configured' | 'failed'

export const API_MODE: ApiMode = (import.meta.env.VITE_API_MODE as ApiMode) === 'live' ? 'live' : 'demo'
export const API_BASE: string = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, '') ?? ''
export const API_STREAM: string = (import.meta.env.VITE_API_STREAM_URL as string | undefined) ?? ''

export interface ServiceHealth {
  mode: ApiMode
  checkedAt: string
  services: { id: string; label: string; state: ConnState; detail: string }[]
}

export interface AnalyzeResponse {
  result: DetectionResult
  /** module-specific forensic payload as returned by the backend */
  forensic?: unknown
}

export interface StreamEvent {
  type: 'detection' | 'campaign' | 'agent' | 'approval' | 'ledger'
  payload: unknown
}

export interface CyberShieldApi {
  mode: ApiMode
  health(): Promise<ServiceHealth>
  analyze(modality: Modality, file: File | string, reference?: File): Promise<AnalyzeResponse>
  /** WebSocket/SSE compatible event subscription. Returns an unsubscribe function. */
  subscribe(onEvent: (e: StreamEvent) => void): () => void
}

export class ApiError extends Error {
  status: number
  constructor(message: string, status = 0) {
    super(message)
    this.status = status
  }
}

const MODULES: { id: string; label: string; modality?: Modality }[] = [
  { id: 'email', label: 'Email intelligence', modality: 'email' },
  { id: 'voice', label: 'Voice intelligence', modality: 'voice' },
  { id: 'document', label: 'Document intelligence', modality: 'document' },
  { id: 'graph', label: 'Correlation engine' },
  { id: 'risk', label: 'Risk engine' },
  { id: 'agent', label: 'Agent runtime' },
  { id: 'ledger', label: 'Evidence ledger' },
]

class DemoAdapter implements CyberShieldApi {
  mode: ApiMode = 'demo'
  async health(): Promise<ServiceHealth> {
    return {
      mode: 'demo',
      checkedAt: new Date().toISOString(),
      services: MODULES.map((m) => ({
        id: m.id,
        label: m.label,
        state: 'demo' as const,
        detail: m.modality ? 'Synthetic specimen outputs only — no inference backend' : 'Runs in-browser on synthetic campaign data',
      })),
    }
  }
  async analyze(modality: Modality): Promise<AnalyzeResponse> {
    await new Promise((r) => setTimeout(r, 400))
    return {
      result: {
        modality,
        probability: null,
        status: 'unavailable',
        modelId: `${modality}-detector`,
        modelVersion: 'n/a',
        origin: 'user-upload',
        indicators: [{ label: 'Inference', value: 'No model backend connected in demo mode', severity: 'info' }],
        attributions: [],
      },
    }
  }
  subscribe() {
    return () => {}
  }
}

class HttpAdapter implements CyberShieldApi {
  mode: ApiMode = 'live'
  private async req<T>(path: string, init?: RequestInit): Promise<T> {
    if (!API_BASE) throw new ApiError('VITE_API_BASE_URL is not configured')
    let res: Response
    try {
      res = await fetch(`${API_BASE}${path}`, { credentials: 'include', ...init })
    } catch (e) {
      throw new ApiError(`Network error: ${(e as Error).message}`)
    }
    if (!res.ok) throw new ApiError(`${res.status} ${res.statusText}`, res.status)
    return (await res.json()) as T
  }
  async health(): Promise<ServiceHealth> {
    try {
      return await this.req<ServiceHealth>('/api/v1/health')
    } catch (e) {
      return {
        mode: 'live',
        checkedAt: new Date().toISOString(),
        services: MODULES.map((m) => ({ id: m.id, label: m.label, state: API_BASE ? ('failed' as const) : ('not-configured' as const), detail: (e as Error).message })),
      }
    }
  }
  async analyze(modality: Modality, input: File | string, reference?: File): Promise<AnalyzeResponse> {
    const body = new FormData()
    if (typeof input === 'string') body.append('raw', input)
    else body.append('file', input)
    if (reference) body.append('reference', reference)
    return this.req<AnalyzeResponse>(`/api/v1/detect/${modality}`, { method: 'POST', body })
  }
  subscribe(onEvent: (e: StreamEvent) => void) {
    if (!API_STREAM || typeof EventSource === 'undefined') return () => {}
    const es = new EventSource(API_STREAM, { withCredentials: true })
    es.onmessage = (m) => {
      try {
        onEvent(JSON.parse(m.data) as StreamEvent)
      } catch {
        /* malformed event ignored */
      }
    }
    return () => es.close()
  }
}

export const api: CyberShieldApi = API_MODE === 'live' ? new HttpAdapter() : new DemoAdapter()
