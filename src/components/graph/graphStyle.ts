import type { EntityType, Modality } from '@/domain/types'
import { C, ENTITY_COLOR, MOD_COLOR } from '@/lib/theme'

/* Minimal line icons (24×24, stroke) rendered inside graph nodes. */
const ICON_PATHS: Record<string, string> = {
  person: '<circle cx="12" cy="8" r="4"/><path d="M4 21v-1a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v1"/>',
  organisation: '<rect x="4" y="2" width="16" height="20" rx="2"/><path d="M9 22v-4h6v4M8 6h.01M12 6h.01M16 6h.01M8 10h.01M12 10h.01M16 10h.01M8 14h.01M12 14h.01M16 14h.01"/>',
  domain: '<circle cx="12" cy="12" r="10"/><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20M2 12h20"/>',
  phone: '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8.1 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z"/>',
  account: '<path d="M3 22h18M6 18v-7M10 18v-7M14 18v-7M18 18v-7M12 2l8 5H4z"/>',
  ip: '<rect x="2" y="3" width="20" height="7" rx="2"/><rect x="2" y="14" width="20" height="7" rx="2"/><path d="M6 6.5h.01M6 17.5h.01"/>',
  device: '<rect x="6" y="2" width="12" height="20" rx="2"/><path d="M12 18h.01"/>',
  email_address: '<circle cx="12" cy="12" r="4"/><path d="M16 8v5a3 3 0 0 0 6 0v-1a10 10 0 1 0-4 8"/>',
  email: '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-10 5L2 7"/>',
  voice: '<path d="M2 10v3M6 6v11M10 3v18M14 8v7M18 5v13M22 10v3"/>',
  document: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7z"/><path d="M14 2v5h6M8 13h8M8 17h6"/>',
  campaign: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><circle cx="12" cy="11" r="2.4"/>',
}
const iconCache = new Map<string, string>()
export function iconUri(kind: string, color: string) {
  const key = kind + color
  let v = iconCache.get(key)
  if (!v) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICON_PATHS[kind] ?? ''}</svg>`
    v = `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`
    iconCache.set(key, v)
  }
  return v
}

export const ENTITY_SHAPE: Record<EntityType, string> = {
  person: 'ellipse',
  organisation: 'round-rectangle',
  domain: 'round-diamond',
  phone: 'round-tag',
  account: 'round-hexagon',
  ip: 'round-octagon',
  device: 'round-rectangle',
  email_address: 'round-pentagon',
}

export function nodeColor(d: { kind: string; modality?: Modality; entityType?: EntityType }) {
  if (d.kind === 'event' && d.modality) return MOD_COLOR[d.modality]
  if (d.kind === 'campaign') return C.xmodal
  return d.entityType ? ENTITY_COLOR[d.entityType] : C.text2
}

export interface GraphPalette {
  label: string
  labelMuted: string
  nodeFill: string
  edge: string
  labelBg: string
}
export const PALETTE: Record<'dark' | 'light', GraphPalette> = {
  dark: { label: '#D5DEEC', labelMuted: '#75849E', nodeFill: '#0D1526', edge: '#2A3A57', labelBg: '#080D19' },
  light: { label: '#1D2A3D', labelMuted: '#5E6F87', nodeFill: '#FFFFFF', edge: '#B8C6D8', labelBg: '#F3F6FB' },
}

// cytoscape's typings lag behind its runtime style properties (underlay-*, round-* shapes)
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function buildStylesheet(p: GraphPalette, compact: boolean): any[] {
  return [
    {
      selector: 'node',
      style: {
        'background-color': p.nodeFill,
        'border-width': 1.5,
        'border-color': 'data(color)',
        'background-image': 'data(icon)',
        'background-width': '52%',
        'background-height': '52%',
        'background-clip': 'none',
        width: 'data(size)',
        height: 'data(size)',
        shape: 'ellipse',
        label: compact ? '' : 'data(label)',
        color: p.label,
        'font-family': 'Inter Variable, Inter, sans-serif',
        'font-size': 10,
        'font-weight': 500,
        'text-valign': 'bottom',
        'text-margin-y': 6,
        'text-max-width': '120px',
        'text-wrap': 'ellipsis',
        'text-background-color': p.labelBg,
        'text-background-opacity': 0.82,
        'text-background-padding': '3px',
        'text-background-shape': 'roundrectangle',
        'min-zoomed-font-size': 7,
        'transition-property': 'opacity, border-width, border-color, underlay-opacity',
        'transition-duration': 220,
        'underlay-color': 'data(color)',
        'underlay-padding': 0,
        'underlay-opacity': 0,
        'underlay-shape': 'ellipse',
      },
    },
    {
      selector: 'node[kind = "event"]',
      style: {
        'background-color': 'data(color)',
        'background-opacity': 0.18,
        'border-width': 2.2,
        'font-size': 11.5,
        'font-weight': 600,
        'underlay-padding': 12,
        'underlay-opacity': 0.16,
        label: 'data(label)',
        'text-wrap': 'wrap',
      },
    },
    {
      selector: 'node[kind = "campaign"]',
      style: {
        'background-color': C.xmodal,
        'background-opacity': 0.14,
        'border-width': 2.5,
        'text-valign': 'center',
        'text-margin-y': 22,
        'font-family': 'JetBrains Mono Variable, monospace',
        'font-size': 11,
        'font-weight': 700,
        color: C.xmodal,
        'underlay-padding': 18,
        'underlay-opacity': 0.16,
        label: 'data(label)',
      },
    },
    { selector: 'node[?shared]', style: { 'border-width': 2, 'underlay-padding': 7, 'underlay-opacity': 0.14, 'underlay-color': C.xmodal } },
    { selector: 'node[reputation = "malicious"]', style: { 'border-color': C.critical } },
    { selector: 'node[?ghost]', style: { 'border-style': 'dashed', opacity: 0.75 } },
    {
      selector: 'edge',
      style: {
        width: 'data(width)',
        'line-color': p.edge,
        'curve-style': 'bezier',
        opacity: 0.75,
        'transition-property': 'opacity, width, line-color',
        'transition-duration': 220,
      },
    },
    {
      selector: 'edge[kind = "identifier"], edge[kind = "temporal"]',
      style: {
        'line-color': C.xmodal,
        'curve-style': 'unbundled-bezier',
        'control-point-distances': 150,
        'control-point-weights': 0.5,
        opacity: 0.8,
        label: compact ? '' : 'data(wlabel)',
        'font-family': 'JetBrains Mono Variable, monospace',
        'font-size': 9,
        color: C.xmodal,
        'text-background-color': p.labelBg,
        'text-background-opacity': 0.9,
        'text-background-padding': '2px',
        'text-background-shape': 'roundrectangle',
        'text-rotation': 'autorotate',
        'min-zoomed-font-size': 8,
      },
    },
    { selector: 'edge[kind = "temporal"]', style: { 'line-color': C.blue, color: C.blue } },
    { selector: 'edge[kind = "similarity"]', style: { 'line-color': C.high, 'line-style': 'dashed', 'line-dash-pattern': [5, 4], opacity: 0.85 } },
    { selector: 'edge[kind = "membership"]', style: { 'line-color': C.xmodal, 'line-style': 'dashed', 'line-dash-pattern': [2, 5], opacity: 0.35, width: 1 } },
    { selector: 'edge[kind = "extracted"]', style: { opacity: 0.26 } },
    { selector: 'edge[kind = "extracted"][?shared]', style: { 'line-color': 'data(color)', opacity: 0.34 } },
    { selector: 'edge[kind = "membership"]', style: { 'line-style': 'solid', opacity: 0.5, width: 1.6, 'line-color': 'data(color)' } },
    { selector: 'node.expandable', style: { 'border-style': 'double', 'border-width': 4 } },
    { selector: '.faded', style: { opacity: 0.1 } },
    { selector: 'node.faded', style: { 'underlay-opacity': 0, 'text-opacity': 0.3 } },
    { selector: '.hidden', style: { display: 'none' } },
    { selector: 'node.hl', style: { 'border-width': 3 } },
    { selector: 'edge.hl', style: { opacity: 1 } },
    { selector: '.path', style: { 'line-color': C.cyan, 'border-color': C.cyan, opacity: 1, 'underlay-color': C.cyan, 'underlay-opacity': 0.25, 'underlay-padding': 10 } },
    { selector: 'edge.path', style: { width: 5 } },
    { selector: 'node:selected', style: { 'border-color': C.cyan, 'border-width': 3, 'underlay-color': C.cyan, 'underlay-opacity': 0.22, 'underlay-padding': 12 } },
    { selector: 'edge:selected', style: { 'line-color': C.cyan, opacity: 1, width: 'data(selWidth)', color: C.cyan } },
    { selector: 'node.collapsed', style: { 'border-style': 'double', 'border-width': 4 } },
  ]
}
