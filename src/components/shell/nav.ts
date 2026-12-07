import { Archive, BarChart3, Gauge, Home, Network, ScanSearch, Settings2, Share2, Sparkles, type LucideIcon } from 'lucide-react'

export interface NavItem {
  to: string
  label: string
  icon: LucideIcon
  keywords?: string
  /** route prefixes that also activate this item */
  match?: string[]
}

export const NAV: NavItem[] = [
  { to: '/', label: 'Home', icon: Home, keywords: 'overview start' },
  { to: '/detect/voice', label: 'Detection Studio', icon: ScanSearch, keywords: 'voice email document deepfake phishing forgery upload', match: ['/detect'] },
  { to: '/investigations', label: 'Investigations', icon: Network, keywords: 'cases campaigns evidence entities threat intelligence', match: ['/investigations'] },
  { to: '/graph', label: 'Correlation Graph', icon: Share2, keywords: 'graph nodes links entities campaign cluster', match: ['/graph'] },
  { to: '/risk/assessment', label: 'Risk Intelligence', icon: Gauge, keywords: 'expected loss noisy-or fuzzy what-if optimizer genetic nsga', match: ['/risk'] },
  { to: '/response', label: 'AI Response', icon: Sparkles, keywords: 'agent actions approvals tier verify', match: ['/response'] },
  { to: '/evidence', label: 'Evidence Vault', icon: Archive, keywords: 'ledger hash chain custody sha-256' },
  { to: '/reports', label: 'Reports & Analytics', icon: BarChart3, keywords: 'metrics evaluation roc confusion export' },
]
export const SETTINGS_NAV: NavItem = { to: '/settings', label: 'Settings', icon: Settings2, keywords: 'profile theme notifications motion model policy integrations' }

export const SUB_NAV: { to: string; label: string; section: string }[] = [
  { to: '/detect/voice', label: 'Voice Intelligence', section: 'Detection Studio' },
  { to: '/detect/email', label: 'Email Intelligence', section: 'Detection Studio' },
  { to: '/detect/document', label: 'Document Intelligence', section: 'Detection Studio' },
  { to: '/investigations/new', label: 'Create investigation', section: 'Investigations' },
  { to: '/risk/assessment', label: 'Risk assessment', section: 'Risk Intelligence' },
  { to: '/risk/whatif', label: 'What-if analysis', section: 'Risk Intelligence' },
  { to: '/risk/optimizer', label: 'Investment optimizer', section: 'Risk Intelligence' },
]

export const ALL_NAV = [...NAV, SETTINGS_NAV]

export const isActive = (it: NavItem, path: string) => (it.to === '/' ? path === '/' : (it.match ?? [it.to]).some((m) => path === m || path.startsWith(m + '/') || path.startsWith(m + '?')))
