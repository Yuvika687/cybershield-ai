import { Command } from 'cmdk'
import { useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import { CornerDownLeft, CornerDownRight, Hash, Moon, Plus, RotateCcw, Waypoints } from 'lucide-react'
import { ALL_NAV, SUB_NAV } from './nav'
import { useApp } from '@/store/app'
import { entityTypeLabel } from '@/domain/graph'
import { REPUTATION_COLOR } from '@/lib/theme'
import { EASE } from '@/lib/theme'

const itemCls =
  'flex h-9 cursor-pointer items-center gap-2.5 rounded-lg px-2.5 text-[12.5px] text-tx-2 data-[selected=true]:bg-surface-3 data-[selected=true]:text-tx'

export function CommandPalette() {
  const open = useApp((s) => s.ui.commandOpen)
  const setUi = useApp((s) => s.setUi)
  const world = useApp((s) => s.world)
  const setSettings = useApp((s) => s.setSettings)
  const theme = useApp((s) => s.settings.theme)
  const resetDemo = useApp((s) => s.resetDemo)
  const setActive = useApp((s) => s.setActiveCampaign)
  const nav = useNavigate()
  const go = (to: string) => {
    setUi({ commandOpen: false })
    nav(to)
  }
  const campaigns = Object.values(world.campaigns)
  const entities = Object.values(world.entities)
  const records = Object.values(world.ledger).flat()

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div className="fixed inset-0 z-[90] bg-[#03060b]/65 backdrop-blur-[3px]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setUi({ commandOpen: false })} />
          <motion.div
            className="fixed left-1/2 top-[14vh] z-[91] w-[calc(100vw-32px)] max-w-[620px] -translate-x-1/2"
            initial={{ opacity: 0, y: -8, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.985 }}
            transition={{ duration: 0.18, ease: EASE }}
          >
            <Command
              label="Command palette"
              className="panel overflow-hidden bg-surface"
              onKeyDown={(e) => {
                if (e.key === 'Escape') setUi({ commandOpen: false })
              }}
            >
              <div className="flex items-center gap-2 border-b border-line px-4">
                <Command.Input autoFocus placeholder="Search pages, campaigns, entities, ledger hashes…" className="h-12 flex-1 bg-transparent text-[14px] text-tx outline-none placeholder:text-tx-3" />
                <span className="font-mono text-[10px] text-tx-3">ESC</span>
              </div>
              <Command.List className="max-h-[54vh] overflow-y-auto p-2">
                <Command.Empty className="px-3 py-8 text-center text-[12.5px] text-tx-3">No matches.</Command.Empty>
                <Command.Group heading="Actions" className="[&_[cmdk-group-heading]]:eyebrow [&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:py-2">
                                    <Command.Item className={itemCls} onSelect={() => go('/investigations/new')}>
                    <Plus size={15} className="text-cyan" /> Start a new investigation
                  </Command.Item>
                  <Command.Item className={itemCls} onSelect={() => setSettings({ theme: theme === 'dark' ? 'light' : 'dark' })}>
                    <Moon size={15} /> Toggle {theme === 'dark' ? 'light' : 'dark'} theme
                  </Command.Item>
                  <Command.Item
                    className={itemCls}
                    onSelect={() => {
                      resetDemo()
                      setUi({ commandOpen: false })
                    }}
                  >
                    <RotateCcw size={15} /> Reset workspace
                  </Command.Item>
                </Command.Group>
                <Command.Group heading="Pages" className="[&_[cmdk-group-heading]]:eyebrow [&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:py-2">
                  {ALL_NAV.map((n) => (
                    <Command.Item key={n.to} value={`${n.label} ${n.keywords ?? ''}`} className={itemCls} onSelect={() => go(n.to)}>
                      <n.icon size={15} /> {n.label}
                    </Command.Item>
                  ))}
                  {SUB_NAV.map((n) => (
                    <Command.Item key={n.to + n.label} value={`${n.label} ${n.section}`} className={itemCls} onSelect={() => go(n.to)}>
                      <CornerDownRight size={14} className="text-tx-3" /> {n.label}
                      <span className="ml-auto text-[11px] text-tx-3">{n.section}</span>
                    </Command.Item>
                  ))}
                </Command.Group>
                <Command.Group heading="Campaigns" className="[&_[cmdk-group-heading]]:eyebrow [&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:py-2">
                  {campaigns.map((c) => (
                    <Command.Item
                      key={c.id}
                      value={`${c.id} ${c.name} ${c.attackType}`}
                      className={itemCls}
                      onSelect={() => {
                        setActive(c.id)
                        go(`/investigations/${c.id}`)
                      }}
                    >
                      <Waypoints size={15} className="text-xmodal" />
                      <span className="font-mono text-[11.5px] text-tx-3">{c.id}</span>
                      <span className="truncate">{c.name}</span>
                    </Command.Item>
                  ))}
                </Command.Group>
                <Command.Group heading="Entities" className="[&_[cmdk-group-heading]]:eyebrow [&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:py-2">
                  {entities.map((e) => (
                    <Command.Item key={e.id} value={`${e.display} ${e.value} ${e.type} ${e.label ?? ''}`} className={itemCls} onSelect={() => go(`/investigations?view=intel&q=${encodeURIComponent(e.display)}`)}>
                      <span className="size-2 rounded-full" style={{ background: REPUTATION_COLOR[e.reputation] }} />
                      <span className="truncate">{e.display}</span>
                      <span className="ml-auto text-[11px] text-tx-3">{entityTypeLabel(e.type)}</span>
                    </Command.Item>
                  ))}
                </Command.Group>
                <Command.Group heading="Ledger records" className="[&_[cmdk-group-heading]]:eyebrow [&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:py-2">
                  {records.slice(0, 200).map((r) => (
                    <Command.Item key={r.id} value={`${r.id} ${r.recordHash} ${r.artifactHash} ${r.summary}`} className={itemCls} onSelect={() => go(`/evidence?c=${r.campaignId}&r=${r.id}`)}>
                      <Hash size={14} className="text-evidence" />
                      <span className="font-mono text-[11px] text-tx-3">{r.id}</span>
                      <span className="truncate">{r.summary}</span>
                    </Command.Item>
                  ))}
                </Command.Group>
              </Command.List>
              <div className="flex items-center gap-3 border-t border-line px-4 py-2 text-[11px] text-tx-3">
                <CornerDownLeft size={12} /> select <span className="ml-2">↑↓</span> navigate
              </div>
            </Command>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  )
}
