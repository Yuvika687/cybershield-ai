import type { EntityType, Modality, Reputation, Severity } from '@/domain/types'

/** Single source of truth for functional colours (kept in sync with index.css). */
export const MOD_COLOR: Record<Modality, string> = {
  email: '#4F8DFF',
  voice: '#9D7CFF',
  document: '#F5B04C',
}
export const MOD_LABEL: Record<Modality, string> = { email: 'Email', voice: 'Voice', document: 'Document' }

export const C = {
  cyan: '#22D3EE',
  teal: '#2DD4BF',
  blue: '#3B82F6',
  violet: '#8B5CF6',
  amber: '#F59E0B',
  xmodal: '#22D3EE',
  critical: '#F4566B',
  high: '#F59E57',
  warn: '#ECCB62',
  ok: '#34D3A0',
  info: '#7AA2FF',
  agent: '#A78BFA',
  text: '#EEF2FA',
  text2: '#A9B6CC',
  text3: '#75849E',
  line: '#1E2A42',
  surface: '#0D1526',
  surface2: '#111A2E',
  canvas: '#060A14',
} as const

export const SEVERITY_COLOR: Record<Severity, string> = {
  critical: C.critical,
  high: C.high,
  medium: C.warn,
  low: C.ok,
  unassessed: C.text3,
}

export const REPUTATION_COLOR: Record<Reputation, string> = {
  malicious: C.critical,
  suspicious: C.high,
  unknown: C.text3,
  trusted: C.ok,
}

export const ENTITY_COLOR: Record<EntityType, string> = {
  person: '#C7D2FE',
  organisation: '#93C5FD',
  domain: '#5EEAD4',
  phone: '#FDE68A',
  account: '#FCA5A5',
  ip: '#A5B4FC',
  device: '#CBD5E1',
  email_address: '#7DD3FC',
}

export const EASE = [0.22, 1, 0.36, 1] as const
export const EASE_IN_OUT = [0.65, 0, 0.35, 1] as const

export const prefersReducedMotion = () =>
  typeof window !== 'undefined' &&
  (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('reduce-motion'))
