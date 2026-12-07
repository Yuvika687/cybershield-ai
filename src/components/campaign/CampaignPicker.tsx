import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Check, ChevronDown, Waypoints } from 'lucide-react'
import { useApp } from '@/store/app'
import { useAllRisk, useCampaigns } from '@/store/selectors'
import { SEVERITY_COLOR } from '@/lib/theme'
import { cn, formatINRCompact } from '@/lib/utils'
import { campaignEvents } from '@/store/selectors'
import { ModalityDots } from '@/components/ui/data'
import type { Modality } from '@/domain/types'

/** Shared campaign selector — changes the active campaign for every page. */
export function CampaignPicker({ value, onChange, className }: { value?: string; onChange?: (id: string) => void; className?: string }) {
  const active = useApp((s) => s.activeCampaignId)
  const setActive = useApp((s) => s.setActiveCampaign)
  const world = useApp((s) => s.world)
  const campaigns = useCampaigns()
  const risk = useAllRisk()
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const id = value ?? active
  const cur = world.campaigns[id]
  useEffect(() => {
    if (!open) return
    const h = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false)
    document.addEventListener('mousedown', h)
    return () => document.removeEventListener('mousedown', h)
  }, [open])
  const mods = (cid: string) => [...new Set(campaignEvents(world, cid).map((e) => e.modality))] as Modality[]
  return (
    <div className={cn('relative', className)} ref={ref}>
      <button onClick={() => setOpen(!open)} className="flex h-9 w-full min-w-0 items-center sm:w-auto sm:min-w-[260px] gap-2.5 rounded-lg border border-line bg-surface px-3 text-left hover:border-line-strong" aria-haspopup="listbox" aria-expanded={open}>
        <Waypoints size={15} className="text-xmodal" />
        {cur ? (
          <span className="min-w-0 flex-1 truncate text-[12.5px]">
            <span className="font-mono text-[11.5px] text-tx-3">{cur.id}</span> <span className="text-tx">{cur.name}</span>
          </span>
        ) : (
          <span className="flex-1 text-[12.5px] text-tx-3">Select campaign</span>
        )}
        <ChevronDown size={14} className="text-tx-3" />
      </button>
      <AnimatePresence>
        {open && (
          <motion.ul initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.15 }} className="panel absolute left-0 top-11 z-40 max-h-[380px] w-[min(420px,calc(100vw-32px))] overflow-y-auto bg-surface p-1.5" role="listbox">
            {campaigns.map((c) => {
              const r = risk[c.id]
              return (
                <li key={c.id}>
                  <button
                    role="option"
                    aria-selected={c.id === id}
                    onClick={() => {
                      if (onChange) onChange(c.id)
                      else setActive(c.id)
                      setOpen(false)
                    }}
                    className={cn('flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left hover:bg-surface-3', c.id === id && 'bg-surface-2')}
                  >
                    <span className="size-1.5 shrink-0 rounded-full" style={{ background: SEVERITY_COLOR[r?.severity ?? 'unassessed'] }} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[12.5px] text-tx">{c.name}</span>
                      <span className="block font-mono text-[10.5px] text-tx-3">
                        {c.id} · {r?.assessed ? `P* ${r.pReported.toFixed(2)} · ${formatINRCompact(r.expectedLoss)}` : 'unassessed'}
                      </span>
                    </span>
                    <ModalityDots present={mods(c.id)} />
                    {c.id === id && <Check size={14} className="text-cyan" />}
                  </button>
                </li>
              )
            })}
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  )
}
