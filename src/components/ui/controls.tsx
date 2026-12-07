import type { ReactNode } from 'react'
import * as RSlider from '@radix-ui/react-slider'
import * as RSwitch from '@radix-ui/react-switch'
import * as RTooltip from '@radix-ui/react-tooltip'
import * as RDialog from '@radix-ui/react-dialog'
import { AnimatePresence, motion } from 'motion/react'
import { X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { EASE } from '@/lib/theme'

export function Slider({ value, onChange, min = 0, max = 1, step = 0.01, color = '#22D3EE', className, label, disabled }: {
  value: number
  onChange: (v: number) => void
  min?: number
  max?: number
  step?: number
  color?: string
  className?: string
  label?: string
  disabled?: boolean
}) {
  const pct = ((value - min) / (max - min || 1)) * 100
  return (
    <RSlider.Root
      aria-label={label}
      disabled={disabled}
      className={cn('relative flex h-5 w-full touch-none select-none items-center data-[disabled]:opacity-40', className)}
      value={[value]}
      min={min}
      max={max}
      step={step}
      onValueChange={(v) => onChange(v[0])}
    >
      <RSlider.Track className="relative h-[4px] grow overflow-hidden rounded-full bg-surface-3">
        <RSlider.Range className="absolute h-full rounded-full" style={{ background: `linear-gradient(90deg, color-mix(in oklab, ${color} 45%, transparent), ${color})` }} />
      </RSlider.Track>
      <RSlider.Thumb
        className="block size-3.5 rounded-full border-2 bg-[#0a0f1a] shadow-[0_0_0_4px_rgba(34,211,238,0.08)] transition-transform hover:scale-110 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-cyan/20"
        style={{ borderColor: color }}
        data-pct={pct}
      />
    </RSlider.Root>
  )
}

export function Switch({ checked, onChange, label, disabled }: { checked: boolean; onChange: (v: boolean) => void; label?: string; disabled?: boolean }) {
  return (
    <RSwitch.Root
      aria-label={label}
      checked={checked}
      disabled={disabled}
      onCheckedChange={onChange}
      className="relative inline-flex h-[18px] w-8 shrink-0 items-center rounded-full border border-line-strong bg-surface-3 transition-colors data-[state=checked]:border-cyan/60 data-[state=checked]:bg-cyan/25 disabled:opacity-50"
    >
      <RSwitch.Thumb className="block size-3 translate-x-[2px] rounded-full bg-tx-3 transition-transform data-[state=checked]:translate-x-[15px] data-[state=checked]:bg-cyan" />
    </RSwitch.Root>
  )
}

export function Tip({ content, children, side = 'top' }: { content: ReactNode; children: ReactNode; side?: 'top' | 'bottom' | 'left' | 'right' }) {
  return (
    <RTooltip.Root delayDuration={150}>
      <RTooltip.Trigger asChild>{children}</RTooltip.Trigger>
      <RTooltip.Portal>
        <RTooltip.Content
          side={side}
          sideOffset={6}
          className="z-[100] max-w-xs rounded-lg border border-line-strong bg-[#0d1522]/95 px-2.5 py-1.5 text-[11.5px] leading-snug text-[#c9d5e6] shadow-xl backdrop-blur-md"
        >
          {content}
        </RTooltip.Content>
      </RTooltip.Portal>
    </RTooltip.Root>
  )
}
export const TooltipProvider = RTooltip.Provider

export function Modal({ open, onOpenChange, title, description, children, width = 560, footer }: {
  open: boolean
  onOpenChange: (v: boolean) => void
  title: ReactNode
  description?: ReactNode
  children: ReactNode
  width?: number
  footer?: ReactNode
}) {
  return (
    <RDialog.Root open={open} onOpenChange={onOpenChange}>
      <AnimatePresence>
        {open && (
          <RDialog.Portal forceMount>
            <RDialog.Overlay asChild>
              <motion.div className="fixed inset-0 z-[80] bg-[#03060b]/70 backdrop-blur-[3px]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} />
            </RDialog.Overlay>
            <RDialog.Content asChild>
              <motion.div
                className="panel fixed left-1/2 top-[12vh] z-[81] max-h-[76vh] w-[calc(100vw-32px)] overflow-hidden bg-surface"
                style={{ maxWidth: width, x: '-50%' }}
                initial={{ opacity: 0, y: 14, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 8, scale: 0.98 }}
                transition={{ duration: 0.22, ease: EASE }}
              >
                <div className="flex items-start gap-3 border-b border-line px-5 py-4">
                  <div className="flex-1">
                    <RDialog.Title className="text-[15px] font-semibold text-tx">{title}</RDialog.Title>
                    {description ? <RDialog.Description className="mt-0.5 text-[12.5px] text-tx-3">{description}</RDialog.Description> : <RDialog.Description className="sr-only">Dialog</RDialog.Description>}
                  </div>
                  <RDialog.Close className="grid size-7 place-items-center rounded-md text-tx-3 hover:bg-surface-3 hover:text-tx" aria-label="Close">
                    <X size={15} />
                  </RDialog.Close>
                </div>
                <div className="max-h-[56vh] overflow-y-auto px-5 py-4">{children}</div>
                {footer && <div className="flex justify-end gap-2 border-t border-line bg-bg-2/60 px-5 py-3">{footer}</div>}
              </motion.div>
            </RDialog.Content>
          </RDialog.Portal>
        )}
      </AnimatePresence>
    </RDialog.Root>
  )
}

export function Drawer({ open, onOpenChange, title, children, width = 440 }: { open: boolean; onOpenChange: (v: boolean) => void; title: ReactNode; children: ReactNode; width?: number }) {
  return (
    <RDialog.Root open={open} onOpenChange={onOpenChange}>
      <AnimatePresence>
        {open && (
          <RDialog.Portal forceMount>
            <RDialog.Overlay asChild>
              <motion.div className="fixed inset-0 z-[80] bg-[#03060b]/50" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} />
            </RDialog.Overlay>
            <RDialog.Content asChild>
              <motion.div
                className="fixed inset-y-0 right-0 z-[81] flex w-full flex-col border-l border-line bg-surface shadow-2xl"
                style={{ maxWidth: width }}
                initial={{ x: '100%' }}
                animate={{ x: 0 }}
                exit={{ x: '100%' }}
                transition={{ duration: 0.28, ease: EASE }}
              >
                <div className="flex items-center gap-3 border-b border-line px-5 py-3.5">
                  <RDialog.Title className="flex-1 text-[14px] font-semibold text-tx">{title}</RDialog.Title>
                  <RDialog.Description className="sr-only">Panel</RDialog.Description>
                  <RDialog.Close className="grid size-7 place-items-center rounded-md text-tx-3 hover:bg-surface-3 hover:text-tx" aria-label="Close">
                    <X size={15} />
                  </RDialog.Close>
                </div>
                <div className="flex-1 overflow-y-auto">{children}</div>
              </motion.div>
            </RDialog.Content>
          </RDialog.Portal>
        )}
      </AnimatePresence>
    </RDialog.Root>
  )
}
