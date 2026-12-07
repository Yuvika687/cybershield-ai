import { useMemo } from 'react'
import { useApp } from './app'
import { assessCampaign } from '@/domain/risk'
import { buildCampaignGraph, correlationConfidence } from '@/domain/graph'
import type { Campaign, DetectionEvent, RiskAssessment } from '@/domain/types'
import type { World } from '@/domain/world'

export function campaignEvents(w: World, cid: string): DetectionEvent[] {
  const c = w.campaigns[cid]
  return c ? c.eventIds.map((id) => w.events[id]).filter(Boolean) : []
}

export function useCampaign(cid: string | undefined): Campaign | undefined {
  return useApp((s) => (cid ? s.world.campaigns[cid] : undefined))
}

export function useCampaigns(): Campaign[] {
  const campaigns = useApp((s) => s.world.campaigns)
  return useMemo(() => Object.values(campaigns).sort((a, b) => (a.lastActivity < b.lastActivity ? 1 : -1)), [campaigns])
}

export function useRisk(cid: string | undefined): RiskAssessment | null {
  const campaign = useCampaign(cid)
  const events = useApp((s) => s.world.events)
  const settings = useApp((s) => s.settings)
  return useMemo(() => (campaign ? assessCampaign(campaign, Object.values(events), settings) : null), [campaign, events, settings])
}

/** Risk for every campaign — used by dashboard, lists and analytics. */
export function useAllRisk(): Record<string, RiskAssessment> {
  const campaigns = useApp((s) => s.world.campaigns)
  const events = useApp((s) => s.world.events)
  const settings = useApp((s) => s.settings)
  return useMemo(() => {
    const evs = Object.values(events)
    return Object.fromEntries(Object.values(campaigns).map((c) => [c.id, assessCampaign(c, evs, settings)]))
  }, [campaigns, events, settings])
}

export function useCampaignGraph(cid: string | undefined) {
  const campaign = useCampaign(cid)
  const events = useApp((s) => s.world.events)
  const entities = useApp((s) => s.world.entities)
  const tau = useApp((s) => s.settings.tauHours)
  return useMemo(() => {
    if (!campaign) return null
    const graph = buildCampaignGraph(campaign, Object.values(events), Object.values(entities), tau)
    return { graph, confidence: correlationConfidence(graph) }
  }, [campaign, events, entities, tau])
}

export function useCampaignEvents(cid: string | undefined) {
  const campaign = useCampaign(cid)
  const events = useApp((s) => s.world.events)
  return useMemo(() => (campaign ? campaign.eventIds.map((id) => events[id]).filter(Boolean) : []), [campaign, events])
}

export function usePendingApprovals() {
  const approvals = useApp((s) => s.world.approvals)
  return useMemo(() => Object.values(approvals).filter((a) => a.status === 'requested' || a.status === 'more-evidence').sort((a, b) => (a.requestedAt < b.requestedAt ? 1 : -1)), [approvals])
}

export function useLedger(cid: string | undefined) {
  return useApp((s) => (cid ? s.world.ledger[cid] : undefined)) ?? EMPTY
}
const EMPTY: never[] = []

export function useRun(cid: string | undefined) {
  const campaign = useCampaign(cid)
  const runs = useApp((s) => s.world.runs)
  const actions = useApp((s) => s.world.actions)
  return useMemo(() => {
    const run = campaign?.agentRunId ? runs[campaign.agentRunId] : undefined
    return { run, actions: run ? run.actionIds.map((id) => actions[id]).filter(Boolean) : [] }
  }, [campaign, runs, actions])
}
