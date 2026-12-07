import type { AuthResult } from './types'

/** Minimal, safe RFC 5322 header parser for uploaded .eml / raw text. Never renders HTML. */
export interface ParsedEmail {
  headers: [string, string][]
  get: (name: string) => string | undefined
  getAll: (name: string) => string[]
  body: string
  from?: string
  fromDomain?: string
  replyTo?: string
  returnPath?: string
  subject?: string
  date?: string
  auth: { spf: AuthResult; dkim: AuthResult; dmarc: AuthResult }
  hops: { by: string; from: string; ip: string; at: string }[]
  domains: string[]
  ips: string[]
  emails: string[]
  phones: string[]
  urls: string[]
}

const domainOf = (addr?: string) => addr?.match(/@([A-Za-z0-9.-]+)/)?.[1]?.toLowerCase()

export function parseEmail(raw: string): ParsedEmail {
  const norm = raw.replace(/\r\n/g, '\n')
  const split = norm.indexOf('\n\n')
  const head = split >= 0 ? norm.slice(0, split) : norm
  let body = split >= 0 ? norm.slice(split + 2) : ''
  const headers: [string, string][] = []
  for (const line of head.split('\n')) {
    if (/^\s/.test(line) && headers.length) headers[headers.length - 1][1] += ' ' + line.trim()
    else {
      const i = line.indexOf(':')
      if (i > 0) headers.push([line.slice(0, i).trim(), line.slice(i + 1).trim()])
    }
  }
  const getAll = (n: string) => headers.filter(([k]) => k.toLowerCase() === n.toLowerCase()).map(([, v]) => v)
  const get = (n: string) => getAll(n)[0]
  // strip HTML to text without interpreting it
  if (/<\/?(html|body|div|p|br)/i.test(body)) body = body.replace(/<style[\s\S]*?<\/style>/gi, '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/[ \t]+/g, ' ')
  const authRes = (getAll('Authentication-Results').join(' ') + ' ' + getAll('Received-SPF').join(' ')).toLowerCase()
  const pick = (k: string): AuthResult => {
    const m = authRes.match(new RegExp(`${k}=(pass|fail|softfail|none|neutral)`))
    if (m) return m[1] as AuthResult
    if (k === 'spf') {
      const s = getAll('Received-SPF')[0]?.toLowerCase().match(/^(pass|fail|softfail|none|neutral)/)
      if (s) return s[1] as AuthResult
    }
    return 'none'
  }
  const hops = getAll('Received').map((r) => ({
    from: r.match(/from\s+([^\s(;]+)/i)?.[1] ?? '—',
    by: r.match(/by\s+([^\s(;]+)/i)?.[1] ?? '—',
    ip: r.match(/\[?(\d{1,3}(?:\.\d{1,3}){3})\]?/)?.[1] ?? '—',
    at: r.split(';').pop()?.trim() ?? '',
  }))
  const all = `${head}\n${body}`
  const uniq = (xs: string[]) => [...new Set(xs.map((x) => x.toLowerCase()))]
  const emails = uniq(all.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g) ?? [])
  const urls = uniq(body.match(/https?:\/\/[^\s"'<>]+/g) ?? [])
  const domains = uniq([...emails.map((e) => e.split('@')[1]), ...urls.map((u) => u.replace(/^https?:\/\//, '').split(/[/:?#]/)[0])])
  const ips = uniq(all.match(/\b\d{1,3}(?:\.\d{1,3}){3}\b/g) ?? [])
  const phones = uniq(body.match(/\+?\d[\d\s-]{8,}\d/g) ?? []).map((p) => p.trim())
  const from = get('From')
  return {
    headers, get, getAll, body: body.trim(), from, fromDomain: domainOf(from), replyTo: get('Reply-To'), returnPath: get('Return-Path'), subject: get('Subject'), date: get('Date'),
    auth: { spf: pick('spf'), dkim: pick('dkim'), dmarc: pick('dmarc') }, hops, domains, ips, emails, phones, urls,
  }
}

/** Levenshtein alignment → per-character diff ops for domain comparison. */
export function charDiff(a: string, b: string) {
  const n = a.length, m = b.length
  const d: number[][] = Array.from({ length: n + 1 }, (_, i) => Array.from({ length: m + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)))
  for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
  const ops: { a?: string; b?: string; op: 'eq' | 'sub' | 'del' | 'ins' }[] = []
  let i = n, j = m
  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && d[i][j] === d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)) {
      ops.unshift({ a: a[i - 1], b: b[j - 1], op: a[i - 1] === b[j - 1] ? 'eq' : 'sub' }); i--; j--
    } else if (i > 0 && d[i][j] === d[i - 1][j] + 1) { ops.unshift({ a: a[i - 1], op: 'del' }); i-- }
    else { ops.unshift({ b: b[j - 1], op: 'ins' }); j-- }
  }
  const distance = d[n][m]
  return { ops, distance, similarity: 1 - distance / Math.max(n, m, 1) }
}
