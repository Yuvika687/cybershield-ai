import { Navigate, useParams } from 'react-router-dom'
import { Dna, FlaskConical, Gauge, Scale } from 'lucide-react'
import { RouteTabs, SectionHeader } from '@/components/ui/PageTabs'
import { CampaignPicker } from '@/components/campaign/CampaignPicker'
import { RiskView } from '@/components/risk/RiskView'
import { OptimizerView } from '@/components/risk/OptimizerView'

const TABS = [
  { k: 'assessment', label: 'Risk assessment', icon: Scale },
  { k: 'whatif', label: 'What-if analysis', icon: FlaskConical },
  { k: 'optimizer', label: 'Investment optimizer', icon: Dna },
]

export default function RiskIntelligence() {
  const { tab = 'assessment' } = useParams()
  if (!TABS.some((t) => t.k === tab)) return <Navigate to="/risk/assessment" replace />
  return (
    <div className="space-y-4">
      <SectionHeader icon={Gauge} accent="#f59e57" eyebrow="Noisy-OR fusion · expected loss · fuzzy decision" title="Risk Intelligence" sub="Fused fraud probability, expected loss and the response it justifies." right={<div className="flex flex-wrap items-center gap-2"><RouteTabs base="/risk" tabs={TABS} active={tab} id="risk-tab" />{tab !== 'optimizer' && <CampaignPicker />}</div>} />
      {tab === 'optimizer' ? <OptimizerView /> : <RiskView key={tab} view={tab as 'assessment' | 'whatif'} />}
    </div>
  )
}
