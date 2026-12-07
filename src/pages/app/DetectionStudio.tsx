import { NavLink, Navigate, useParams } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import { AudioLines, FileText, Mail } from 'lucide-react'
import { VoiceStudio } from '@/components/studio/VoiceStudio'
import { EmailStudio } from '@/components/studio/EmailStudio'
import { DocumentStudio } from '@/components/studio/DocumentStudio'
import { MOD_COLOR } from '@/lib/theme'
import { cn } from '@/lib/utils'
import type { Modality } from '@/domain/types'

const TABS: { m: Modality; label: string; icon: typeof Mail; sub: string }[] = [
  { m: 'voice', label: 'Voice Intelligence', icon: AudioLines, sub: 'Cloned & synthetic speech' },
  { m: 'email', label: 'Email Intelligence', icon: Mail, sub: 'BEC, phishing, spoofing' },
  { m: 'document', label: 'Document Intelligence', icon: FileText, sub: 'Forged & synthetic IDs' },
]

export default function DetectionStudio() {
  const { tab } = useParams()
  if (!TABS.some((t) => t.m === tab)) return <Navigate to="/detect/voice" replace />
  const m = tab as Modality
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-[26px] font-bold tracking-[-0.02em]">Detection Studio</h1>
          <p className="mt-0.5 text-[13px] text-tx-3">Analyse a call, an email or an identity document.</p>
        </div>
        <div className="flex max-w-full overflow-x-auto rounded-2xl border border-line bg-surface/50 p-1" role="tablist">
          {TABS.map((t) => (
            <NavLink key={t.m} to={`/detect/${t.m}`} role="tab" aria-selected={t.m === m} className={cn('relative flex h-10 shrink-0 items-center gap-2 whitespace-nowrap rounded-xl px-3 text-[13px] font-medium transition-colors sm:px-4', t.m === m ? 'text-tx' : 'text-tx-3 hover:text-tx-2')}>
              {t.m === m && <motion.span layoutId="studio-tab" className="absolute inset-0 rounded-xl" style={{ background: `${MOD_COLOR[t.m]}1c`, boxShadow: `inset 0 0 0 1px ${MOD_COLOR[t.m]}55` }} />}
              <t.icon size={16} className="relative" style={{ color: t.m === m ? MOD_COLOR[t.m] : undefined }} />
              <span className="relative">{t.label.split(' ')[0]}<span className="hidden sm:inline"> Intelligence</span></span>
            </NavLink>
          ))}
        </div>
      </div>
      <AnimatePresence mode="wait">
        <motion.div key={m} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.2 }}>
          {m === 'voice' ? <VoiceStudio /> : m === 'email' ? <EmailStudio /> : <DocumentStudio />}
        </motion.div>
      </AnimatePresence>
    </div>
  )
}
