import type { DocumentAnalysis } from '@/domain/types'

/**
 * Synthetic specimen identity document (fictional issuing authority "UTO").
 * Drawn in a 1000×620 coordinate space shared with forensic region boxes.
 */
export function SpecimenDoc({ doc, className }: { doc: DocumentAnalysis; className?: string }) {
  const f = (k: string) => doc.fields.find((x) => x.key === k)?.value ?? '—'
  const guilloche = Array.from({ length: 26 }, (_, i) => {
    const a = 40 + i * 9
    return `M0,${310 + Math.sin(i) * 20} C250,${310 - a} 750,${310 + a} 1000,${310 - Math.cos(i) * 20}`
  })
  return (
    <svg viewBox="0 0 1000 620" className={className} role="img" aria-label="Synthetic specimen identity document">
      <defs>
        <linearGradient id="sd-bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#e9eef2" />
          <stop offset="0.5" stopColor="#dfe8ea" />
          <stop offset="1" stopColor="#e6e2ef" />
        </linearGradient>
        <linearGradient id="sd-hd" x1="0" x2="1">
          <stop offset="0" stopColor="#1d3557" />
          <stop offset="1" stopColor="#2a4d6e" />
        </linearGradient>
        <radialGradient id="sd-face" cx="0.5" cy="0.38" r="0.6">
          <stop offset="0" stopColor="#c9b6a6" />
          <stop offset="1" stopColor="#8f7a6b" />
        </radialGradient>
        <clipPath id="sd-clip">
          <rect width="1000" height="620" rx="26" />
        </clipPath>
      </defs>
      <g clipPath="url(#sd-clip)">
        <rect width="1000" height="620" fill="url(#sd-bg)" />
        <g stroke="#7fa6b5" strokeOpacity="0.18" fill="none" strokeWidth="1">
          {guilloche.map((d, i) => (
            <path key={i} d={d} />
          ))}
        </g>
        <circle cx="820" cy="330" r="120" fill="none" stroke="#7a6aa8" strokeOpacity="0.12" strokeWidth="18" />
        <rect width="1000" height="80" fill="url(#sd-hd)" />
        <text x="40" y="34" fontFamily="Inter Variable, sans-serif" fontSize="15" fontWeight="700" fill="#e8f1f8" letterSpacing="3">
          FICTIONAL REPUBLIC OF UTOPIA
        </text>
        <text x="40" y="58" fontFamily="Inter Variable, sans-serif" fontSize="12" fill="#a9c2d6" letterSpacing="2">
          PASSPORT · PASSEPORT · {doc.docType.includes('TD3') ? 'TYPE P' : 'ID'}
        </text>
        <text x="960" y="50" textAnchor="end" fontFamily="JetBrains Mono Variable, monospace" fontSize="13" fill="#f5b85c" letterSpacing="4">
          SPECIMEN
        </text>
        {/* doc number */}
        <text x="706" y="112" fontFamily="Inter Variable" fontSize="10" fill="#4b5d73" letterSpacing="1">
          DOCUMENT NO.
        </text>
        <text x="706" y="132" fontFamily="JetBrains Mono Variable, monospace" fontSize="19" fontWeight="600" fill="#1c2735">
          {doc.mrz[1].slice(0, 9).replace(/</g, '')}
        </text>
        {/* photo */}
        <rect x="52" y="150" width="210" height="250" rx="8" fill="#cfd7de" stroke="#9fb0bf" />
        <ellipse cx="157" cy="250" rx="58" ry="70" fill="url(#sd-face)" />
        <path d="M70,400 C80,330 120,318 157,318 C194,318 234,330 244,400 Z" fill="#3b4e66" />
        <rect x="52" y="150" width="210" height="250" rx="8" fill="none" stroke="#000" strokeOpacity="0.06" />
        {/* fields */}
        {[
          ['Surname', f('surname'), 300, 168],
          ['Given names', f('given'), 300, 222],
          ['Nationality', f('nat'), 300, 276],
          ['Date of birth', f('dob'), 520, 252],
          ['Sex', f('sex'), 300, 330],
          ['Date of expiry', f('exp'), 520, 330],
          ['Authority', doc.issuer.split('·')[0].trim(), 300, 384],
        ].map(([label, value, x, y]) => (
          <g key={label as string}>
            <text x={x as number} y={(y as number) - 16} fontFamily="Inter Variable" fontSize="10" fill="#4b5d73" letterSpacing="1">
              {(label as string).toUpperCase()}
            </text>
            <text x={x as number} y={(y as number) + 4} fontFamily="Inter Variable" fontSize="18" fontWeight="600" fill="#1c2735">
              {value as string}
            </text>
          </g>
        ))}
        <path d="M770,420 c20,-30 50,10 70,-12 s40,-6 60,10" fill="none" stroke="#2a3b55" strokeWidth="2" />
        <text x="770" y="448" fontFamily="Inter Variable" fontSize="9" fill="#4b5d73" letterSpacing="1">
          HOLDER SIGNATURE
        </text>
        {/* MRZ */}
        <rect x="0" y="480" width="1000" height="140" fill="#f4f6f8" opacity="0.8" />
        <text x="40" y="540" fontFamily="JetBrains Mono Variable, monospace" fontSize="25.5" fill="#1c2735" letterSpacing="1.3">
          {doc.mrz[0]}
        </text>
        <text x="40" y="582" fontFamily="JetBrains Mono Variable, monospace" fontSize="25.5" fill="#1c2735" letterSpacing="1.3">
          {doc.mrz[1]}
        </text>
      </g>
      <rect x="0.5" y="0.5" width="999" height="619" rx="26" fill="none" stroke="#000" strokeOpacity="0.15" />
    </svg>
  )
}
