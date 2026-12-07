import { lazy, Suspense, useEffect, type ReactNode } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useLocation, useParams } from 'react-router-dom'
import { Toaster, toast } from 'sonner'
import { AppShell } from '@/components/shell/AppShell'
import { TooltipProvider } from '@/components/ui/controls'
import { useApp } from '@/store/app'
import { api } from '@/services/api'

const Home = lazy(() => import('@/pages/public/Home'))
const DetectionStudio = lazy(() => import('@/pages/app/DetectionStudio'))
const Investigations = lazy(() => import('@/pages/app/Investigations'))
const InvestigationDetail = lazy(() => import('@/pages/app/InvestigationWorkspace'))
const NewInvestigation = lazy(() => import('@/pages/app/NewInvestigation'))
const CorrelationGraphPage = lazy(() => import('@/pages/app/CorrelationGraphPage'))
const RiskIntelligence = lazy(() => import('@/pages/app/RiskIntelligence'))
const AIResponse = lazy(() => import('@/pages/app/AIResponse'))
const EvidenceVault = lazy(() => import('@/pages/app/EvidenceVault'))
const Reports = lazy(() => import('@/pages/app/Reports'))
const SettingsPage = lazy(() => import('@/pages/app/Settings'))

function ThemeSync() {
  const { theme, reducedMotion, density } = useApp((s) => s.settings)
  useEffect(() => {
    const el = document.documentElement
    el.classList.toggle('dark', theme === 'dark')
    el.classList.toggle('reduce-motion', reducedMotion)
    el.classList.toggle('density-compact', density === 'compact')
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#060910' : '#eef2f8')
  }, [theme, reducedMotion, density])
  return null
}

/** Live mode only: surfaces backend stream events. Demo mode subscribes to nothing. */
function LiveStream() {
  useEffect(
    () =>
      api.subscribe((e) => {
        toast(`Live ${e.type} event received from backend`)
      }),
    [],
  )
  return null
}

function Redirect({ to }: { to: (p: Record<string, string | undefined>) => string }) {
  const params = useParams()
  return <Navigate to={to(params)} replace />
}

function PageFallback() {
  return (
    <div className="space-y-4 p-1">
      <div className="skeleton h-7 w-64" />
      <div className="grid grid-cols-4 gap-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="skeleton h-24" />
        ))}
      </div>
      <div className="skeleton h-[420px]" />
    </div>
  )
}

function ScrollTop() {
  const { pathname } = useLocation()
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])
  return null
}

export default function App() {
  const theme = useApp((s) => s.settings.theme)
  return (
    <TooltipProvider>
      <BrowserRouter>
        <ThemeSync />
        <LiveStream />
        <ScrollTop />
        <Suspense fallback={<div className="h-full bg-canvas" />}>
          <Routes>
            <Route element={<AppShell />}>
              <Route index element={<S><Home /></S>} />
              <Route path="detect" element={<Navigate to="/detect/voice" replace />} />
              <Route path="detect/:tab" element={<S><DetectionStudio /></S>} />
              <Route path="investigations" element={<S><Investigations /></S>} />
              <Route path="investigations/new" element={<S><NewInvestigation /></S>} />
              <Route path="investigations/:id" element={<S><InvestigationDetail /></S>} />
              <Route path="graph" element={<S><CorrelationGraphPage /></S>} />
              <Route path="graph/:id" element={<S><CorrelationGraphPage /></S>} />
              <Route path="risk" element={<Navigate to="/risk/assessment" replace />} />
              <Route path="risk/:tab" element={<S><RiskIntelligence /></S>} />
              <Route path="response" element={<S><AIResponse /></S>} />
              <Route path="evidence" element={<S><EvidenceVault /></S>} />
              <Route path="reports" element={<S><Reports /></S>} />
              <Route path="settings" element={<S><SettingsPage /></S>} />
            </Route>
            {/* earlier URLs */}
            <Route path="/app" element={<Navigate to="/" replace />} />
            <Route path="/app/detect/:tab" element={<Redirect to={(p) => `/detect/${p.tab}`} />} />
            <Route path="/app/investigations/:id" element={<Redirect to={(p) => `/investigations/${p.id}`} />} />
            <Route path="/app/campaigns/:id" element={<Redirect to={(p) => `/investigations/${p.id}`} />} />
            <Route path="/app/risk/:tab" element={<Redirect to={(p) => `/risk/${p.tab}`} />} />
            <Route path="/app/graph" element={<Navigate to="/graph" replace />} />
            <Route path="/app/response/*" element={<Navigate to="/response" replace />} />
            <Route path="/app/approvals" element={<Navigate to="/response" replace />} />
            <Route path="/app/agents" element={<Navigate to="/response" replace />} />
            <Route path="/app/optimizer" element={<Navigate to="/risk/optimizer" replace />} />
            <Route path="/app/:page" element={<Redirect to={(p) => ({ evidence: '/evidence', reports: '/reports', settings: '/settings', investigations: '/investigations', campaigns: '/investigations', new: '/investigations/new', intel: '/investigations?view=intel', detect: '/detect/voice', risk: '/risk/assessment' })[p.page ?? ''] ?? '/'} />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </BrowserRouter>
      <Toaster theme={theme} position="bottom-right" toastOptions={{ className: '!bg-surface !border-line-strong !text-tx !text-[12.5px]' }} />
    </TooltipProvider>
  )
}

function S({ children }: { children: ReactNode }) {
  return <Suspense fallback={<PageFallback />}>{children}</Suspense>
}
