'use client'

/**
 * Shows the standard spinner on Light/Dark/System/Cewek themes,
 * and a futuristic rotating Cyber Emerald Portal on Hacker theme (.hm-hacker-only).
 */
export function CyberPortalLoader({ label }: { label?: string }) {
  return (
    <div className="flex flex-col items-center gap-4">
      {/* Standard themes: clean ring spinner */}
      <div className="hm-non-hacker">
        <div className="size-9 animate-spin rounded-full border-4 border-primary border-t-transparent shadow-sm" />
      </div>

      {/* Hacker theme: futuristic multi-ring Cyber Portal */}
      <div className="hm-hacker-only relative size-20 flex items-center justify-center" aria-hidden="true">
        {/* Ambient portal glow */}
        <div
          className="absolute inset-0 rounded-full blur-md opacity-70"
          style={{
            background: 'radial-gradient(circle, rgba(16,214,160,0.45) 0%, rgba(56,189,248,0.2) 55%, transparent 75%)'
          }}
        />
        {/* Outer rotating segmented ring */}
        <svg viewBox="0 0 100 100" className="absolute inset-0 size-full animate-spin" style={{ animationDuration: '4s' }}>
          <defs>
            <linearGradient id="hmPortalOuter" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#10d6a0" />
              <stop offset="50%" stopColor="#38bdf8" />
              <stop offset="100%" stopColor="#923dce" />
            </linearGradient>
          </defs>
          <circle
            cx="50"
            cy="50"
            r="44"
            fill="none"
            stroke="url(#hmPortalOuter)"
            strokeWidth="2.5"
            strokeDasharray="18 8 6 8"
            strokeLinecap="round"
          />
        </svg>
        {/* Middle counter-rotating vortex ring */}
        <svg viewBox="0 0 100 100" className="absolute inset-2 size-[calc(100%-1rem)] hm-portal-spin-rev">
          <circle
            cx="50"
            cy="50"
            r="38"
            fill="none"
            stroke="#10d6a0"
            strokeWidth="2"
            strokeDasharray="28 14"
            strokeOpacity="0.85"
            strokeLinecap="round"
          />
        </svg>
        {/* Inner glowing portal core */}
        <div
          className="size-8 rounded-full animate-pulse border border-emerald-300/60"
          style={{
            background: 'radial-gradient(circle, rgba(167,243,208,0.9) 0%, rgba(16,214,160,0.55) 45%, rgba(6,182,212,0.15) 100%)',
            boxShadow: '0 0 22px rgba(16,214,160,0.85), inset 0 0 10px rgba(255,255,255,0.6)'
          }}
        />
      </div>

      {label && (
        <p className="text-sm font-medium text-muted-foreground animate-pulse">
          {label}
        </p>
      )}
    </div>
  )
}
