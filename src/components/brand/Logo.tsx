import { cn } from '@/lib/utils'

/** Mark: a shield outline whose three modality nodes converge on one correlated core. */
export function LogoMark({ size = 28, className, animated }: { size?: number; className?: string; animated?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" className={className} aria-hidden>
      <defs>
        <linearGradient id="lm-s" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#22D3EE" />
          <stop offset="1" stopColor="#528BFF" />
        </linearGradient>
        <radialGradient id="lm-c">
          <stop offset="0" stopColor="#7ff0e6" />
          <stop offset="1" stopColor="#20D6B5" />
        </radialGradient>
      </defs>
      <path d="M16 2.5 27 6.6v8.2c0 6.9-4.6 12.2-11 14.7C9.6 27 5 21.7 5 14.8V6.6L16 2.5Z" fill="rgba(34,211,238,0.06)" stroke="url(#lm-s)" strokeWidth="1.5" strokeLinejoin="round" />
      <g stroke="rgba(34,211,238,0.65)" strokeWidth="1.1">
        <line x1="10" y1="10.5" x2="16" y2="16" />
        <line x1="22" y1="10.5" x2="16" y2="16" />
        <line x1="16" y1="23" x2="16" y2="16" />
      </g>
      <circle cx="10" cy="10.5" r="2" fill="#60A5FA" />
      <circle cx="22" cy="10.5" r="2" fill="#A78BFA" />
      <circle cx="16" cy="23" r="2" fill="#F5B85C" />
      <circle cx="16" cy="16" r="2.8" fill="url(#lm-c)">
        {animated && <animate attributeName="r" values="2.6;3.1;2.6" dur="2.8s" repeatCount="indefinite" />}
      </circle>
    </svg>
  )
}

export function Logo({ className, compact }: { className?: string; compact?: boolean }) {
  return (
    <span className={cn('inline-flex items-center gap-2.5', className)}>
      <LogoMark size={26} animated />
      {!compact && (
        <span className="font-display text-[15px] font-semibold tracking-[-0.01em] text-tx">
          CyberShield<span className="ml-1 font-medium text-cyan">AI</span>
        </span>
      )}
    </span>
  )
}
