import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import { Menu, Moon, Search, Settings2, Sun, UserRound, X } from 'lucide-react'
import { NAV, isActive } from './nav'
import { CommandPalette } from './CommandPalette'
import { CursorFX } from '@/components/fx/CursorFX'
import { Logo } from '@/components/brand/Logo'
import { useApp } from '@/store/app'
import { usePendingApprovals } from '@/store/selectors'
import { API_MODE } from '@/services/api'
import { cn } from '@/lib/utils'
import { EASE } from '@/lib/theme'

function NavItems({ onNavigate, vertical }: { onNavigate?: () => void; vertical?: boolean }) {
  const { pathname } = useLocation()
  const pending = usePendingApprovals().length
  return (
    <>
      {NAV.map((it) => {
        const active = isActive(it, pathname)
        return (
          <NavLink
            key={it.to}
            to={it.to}
            onClick={onNavigate}
            className={cn('relative flex items-center gap-2 whitespace-nowrap rounded-xl text-[13px] font-medium transition-colors', vertical ? 'h-11 px-3' : 'h-9 px-3.5', active ? 'text-tx' : 'text-tx-3 hover:text-tx-2')}
          >
            {active && <motion.span layoutId={vertical ? 'topnav-active-m' : 'topnav-active'} transition={{ type: 'spring', stiffness: 480, damping: 40 }} className="absolute inset-0 rounded-xl bg-[linear-gradient(180deg,rgba(255,255,255,.10),rgba(255,255,255,.03))] shadow-[inset_0_1px_0_rgba(255,255,255,.14),0_0_0_1px_rgba(103,232,249,.22),0_6px_20px_-8px_rgba(34,211,238,.45)] [html:not(.dark)_&]:bg-white [html:not(.dark)_&]:shadow-[0_0_0_1px_rgba(14,127,149,.25),0_4px_14px_-6px_rgba(14,127,149,.35)]" />}
            {vertical && <it.icon size={16} className={cn('relative', active && 'text-cyan')} />}
            <span className="relative">{it.label}</span>
            {it.to === '/response' && pending > 0 && <span className="num relative grid h-[17px] min-w-[17px] place-items-center rounded-full bg-amber px-1 text-[10px] font-bold text-[#1a1004]">{pending}</span>}
          </NavLink>
        )
      })}
    </>
  )
}

function Profile() {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const theme = useApp((s) => s.settings.theme)
  const setSettings = useApp((s) => s.setSettings)
  useEffect(() => {
    if (!open) return
    const h = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false)
    document.addEventListener('mousedown', h)
    return () => document.removeEventListener('mousedown', h)
  }, [open])
  return (
    <div className="relative" ref={ref}>
      <button onClick={() => setOpen(!open)} aria-label="Profile" className="grid size-9 place-items-center rounded-full border border-line bg-surface/60 text-tx-2 hover:border-line-strong hover:text-tx">
        <UserRound size={16} />
      </button>
      <AnimatePresence>
        {open && (
          <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.15 }} className="absolute right-0 top-11 z-50 w-[250px] rounded-2xl border border-line-strong bg-surface p-2 shadow-2xl">
            <div className="flex items-center gap-3 px-2.5 py-2">
              <span className="grid size-9 place-items-center rounded-full bg-cyan/15 text-cyan">
                <UserRound size={16} />
              </span>
              <div className="min-w-0">
                <div className="text-[13px] font-semibold text-tx">Local session</div>
                <div className="text-[11.5px] text-tx-3">{API_MODE === 'live' ? 'Connected to backend' : 'Sign-in not connected yet'}</div>
              </div>
            </div>
            <div className="my-1 h-px bg-line" />
            <button onClick={() => setSettings({ theme: theme === 'dark' ? 'light' : 'dark' })} className="flex h-9 w-full items-center gap-2.5 rounded-lg px-2.5 text-[12.5px] text-tx-2 hover:bg-surface-3">
              {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />} {theme === 'dark' ? 'Light theme' : 'Dark theme'}
            </button>
            <Link to="/settings" onClick={() => setOpen(false)} className="flex h-9 items-center gap-2.5 rounded-lg px-2.5 text-[12.5px] text-tx-2 hover:bg-surface-3">
              <Settings2 size={15} /> Settings
            </Link>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

export function AppShell() {
  const loc = useLocation()
  const setUi = useApp((s) => s.setUi)
  const [mobile, setMobile] = useState(false)
  const fullBleed = /^\/graph(\/|$)/.test(loc.pathname)
  const isHome = loc.pathname === '/'
  const sectionKey = '/' + (loc.pathname.split('/')[1] ?? '')
  const [scrolled, setScrolled] = useState(false)
  useEffect(() => {
    const h = () => setScrolled(window.scrollY > 24)
    h()
    window.addEventListener('scroll', h, { passive: true })
    return () => window.removeEventListener('scroll', h)
  }, [])

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setUi({ commandOpen: !useApp.getState().ui.commandOpen })
      }
    }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [setUi])
  useEffect(() => setMobile(false), [loc.pathname])

  return (
    <div className={cn('app-bg flex min-h-full flex-col', fullBleed && 'h-full')}>
      <div className="aurora" aria-hidden>
        <i />
        <i />
        <i />
        <i />
      </div>
      <CursorFX />
      <motion.div key={loc.pathname} aria-hidden className="route-progress" initial={{ scaleX: 0, opacity: 1 }} animate={{ scaleX: [0, 0.7, 1], opacity: [1, 1, 0] }} transition={{ duration: 0.9, times: [0, 0.5, 1], ease: 'easeOut' }} />
      <header className={cn('sticky top-0 z-40 shrink-0 px-3 pt-3 lg:px-5', isHome && !scrolled && 'force-dark')}>
        <div className={cn('mx-auto flex h-[60px] max-w-[1600px] items-center gap-4 rounded-2xl border px-3 transition-[background,border-color,box-shadow] duration-500 lg:px-4', scrolled || !isHome ? 'border-white/10 bg-[rgba(8,13,26,.55)] shadow-[0_20px_50px_-30px_rgba(0,0,0,.9),inset_0_1px_0_rgba(255,255,255,.08)] backdrop-blur-2xl backdrop-saturate-150 [html:not(.dark)_&]:border-white [html:not(.dark)_&]:bg-white/65 [html:not(.dark)_&]:shadow-[0_14px_40px_-24px_rgba(30,50,90,.35)]' : 'border-transparent bg-transparent')}>
          <button className="grid size-9 place-items-center rounded-lg text-tx-2 xl:hidden" onClick={() => setMobile(true)} aria-label="Open menu">
            <Menu size={18} />
          </button>
          <Link to="/" aria-label="CyberShield AI home" className="shrink-0">
            <Logo />
          </Link>
          <nav className="mx-auto hidden items-center gap-0.5 xl:flex" aria-label="Main">
            <NavItems />
          </nav>
          <div className="ml-auto flex shrink-0 items-center gap-1.5 xl:ml-0">
            <button onClick={() => setUi({ commandOpen: true })} aria-label="Search (⌘K)" title="Search  ⌘K" className="grid size-9 place-items-center rounded-full text-tx-3 hover:bg-surface-2 hover:text-tx">
              <Search size={16} />
            </button>
            <NavLink to="/settings" aria-label="Settings" title="Settings" className={({ isActive: a }) => cn('grid size-9 place-items-center rounded-full hover:bg-surface-2', a ? 'text-cyan' : 'text-tx-3 hover:text-tx')}>
              <Settings2 size={16} />
            </NavLink>
            <Profile />
          </div>
        </div>
      </header>

      <AnimatePresence>
        {mobile && (
          <>
            <motion.div className="fixed inset-0 z-50 bg-black/60 xl:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setMobile(false)} />
            <motion.nav className="fixed inset-y-0 left-0 z-50 flex w-[270px] flex-col gap-1 border-r border-line bg-canvas p-3 xl:hidden" initial={{ x: -280 }} animate={{ x: 0 }} exit={{ x: -280 }} transition={{ duration: 0.25, ease: EASE }}>
              <div className="mb-3 flex items-center justify-between px-1 pt-1">
                <Logo />
                <button className="text-tx-3" onClick={() => setMobile(false)} aria-label="Close menu">
                  <X size={18} />
                </button>
              </div>
              <NavItems vertical onNavigate={() => setMobile(false)} />
            </motion.nav>
          </>
        )}
      </AnimatePresence>

      <main className={cn('relative z-[2] min-h-0 flex-1', fullBleed && 'overflow-hidden')} id="main">
        <AnimatePresence mode="wait">
          <motion.div key={sectionKey} initial={{ opacity: 0, y: 14, filter: 'blur(8px)' }} animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }} exit={{ opacity: 0, y: -6, filter: 'blur(6px)' }} transition={{ duration: 0.32, ease: EASE }} className={cn(fullBleed ? 'h-full' : isHome ? '' : 'mx-auto w-full max-w-[1480px] px-4 py-7 lg:px-6')}>
            <Outlet />
          </motion.div>
        </AnimatePresence>
      </main>
      <CommandPalette />
    </div>
  )
}
