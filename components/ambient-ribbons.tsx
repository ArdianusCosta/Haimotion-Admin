'use client'

/**
 * Pure presentation layer: flowing abstract curved gradient ribbons
 * and soft ambient lighting behind the sidebar and main workspace.
 * Colors adapt automatically via CSS variables (--hm-ribbon-1/2/3).
 */
export function SidebarAmbientRibbons() {
  return (
    <div
      className="pointer-events-none absolute inset-0 z-0 overflow-hidden select-none"
      aria-hidden="true"
    >
      {/* Upper sidebar flowing curved ribbon */}
      <svg
        viewBox="0 0 280 260"
        preserveAspectRatio="none"
        className="absolute -top-6 -left-10 w-[135%] h-64 opacity-80 blur-[1px]"
      >
        <defs>
          <linearGradient id="hmSidebarTopRibbon" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="var(--hm-ribbon-2)" stopOpacity="0.85" />
            <stop offset="55%" stopColor="var(--hm-ribbon-1)" stopOpacity="0.45" />
            <stop offset="100%" stopColor="var(--hm-ribbon-3)" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path
          d="M-20,30 C45,10 110,95 190,65 C245,44 275,90 300,130 L300,0 L-20,0 Z"
          fill="url(#hmSidebarTopRibbon)"
        />
        <path
          d="M-15,92 C58,42 135,135 225,88 C265,68 288,105 300,145"
          fill="none"
          stroke="var(--hm-ribbon-1)"
          strokeWidth="1.5"
          strokeOpacity="0.45"
        />
      </svg>

      {/* Bottom-left sidebar ambient ribbon & glow */}
      <svg
        viewBox="0 0 280 240"
        preserveAspectRatio="none"
        className="absolute -bottom-8 -left-8 w-[135%] h-60 opacity-90 blur-[2px]"
      >
        <defs>
          <linearGradient id="hmSidebarBottomRibbon" x1="0%" y1="100%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="var(--hm-ribbon-1)" stopOpacity="0.95" />
            <stop offset="60%" stopColor="var(--hm-ribbon-2)" stopOpacity="0.4" />
            <stop offset="100%" stopColor="var(--hm-ribbon-3)" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path
          d="M-20,240 L-20,135 C40,95 105,175 185,130 C235,102 270,135 300,165 L300,240 Z"
          fill="url(#hmSidebarBottomRibbon)"
        />
        <path
          d="M-10,165 C55,115 125,188 215,138 C255,116 285,148 300,180"
          fill="none"
          stroke="var(--hm-ribbon-1)"
          strokeWidth="1.5"
          strokeOpacity="0.5"
        />
      </svg>
    </div>
  )
}

export function MainAmbientRibbons() {
  return (
    <div
      className="pointer-events-none fixed inset-y-0 right-0 left-0 md:left-64 z-0 overflow-hidden select-none"
      aria-hidden="true"
    >
      {/* Top area & behind-header sweeping abstract curved ribbons */}
      <svg
        viewBox="0 0 1440 420"
        preserveAspectRatio="none"
        className="absolute -top-12 right-0 w-full h-[380px] md:h-[440px] opacity-90"
      >
        <defs>
          <linearGradient id="hmMainTopRibbonA" x1="15%" y1="0%" x2="95%" y2="85%">
            <stop offset="0%" stopColor="var(--hm-ribbon-1)" stopOpacity="0" />
            <stop offset="40%" stopColor="var(--hm-ribbon-1)" stopOpacity="0.55" />
            <stop offset="75%" stopColor="var(--hm-ribbon-2)" stopOpacity="0.65" />
            <stop offset="100%" stopColor="var(--hm-ribbon-3)" stopOpacity="0.15" />
          </linearGradient>
          <linearGradient id="hmMainTopRibbonB" x1="0%" y1="20%" x2="100%" y2="70%">
            <stop offset="0%" stopColor="var(--hm-ribbon-2)" stopOpacity="0" />
            <stop offset="45%" stopColor="var(--hm-ribbon-3)" stopOpacity="0.45" />
            <stop offset="85%" stopColor="var(--hm-ribbon-1)" stopOpacity="0.6" />
            <stop offset="100%" stopColor="var(--hm-ribbon-1)" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="hmMainTopStroke" x1="25%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="var(--hm-ribbon-1)" stopOpacity="0" />
            <stop offset="50%" stopColor="var(--hm-ribbon-1)" stopOpacity="0.55" />
            <stop offset="100%" stopColor="var(--hm-ribbon-2)" stopOpacity="0.2" />
          </linearGradient>
        </defs>

        {/* Primary sweeping S-ribbon behind header & top dashboard */}
        <path
          d="M340,-20 C560,115 740,20 960,110 C1145,186 1295,60 1460,120 L1460,-20 Z"
          fill="url(#hmMainTopRibbonA)"
        />
        {/* Secondary translucent layered ribbon */}
        <path
          d="M520,-10 C710,165 895,48 1110,155 C1260,230 1370,125 1460,175 L1460,35 C1320,95 1175,180 990,100 C795,16 645,105 460,-10 Z"
          fill="url(#hmMainTopRibbonB)"
        />
        {/* Crisp luminous edge highlight along the curve */}
        <path
          d="M460,40 C675,165 860,55 1085,150 C1245,218 1365,120 1460,168"
          fill="none"
          stroke="url(#hmMainTopStroke)"
          strokeWidth="1.5"
        />
      </svg>

      {/* Bottom-right flowing curved ribbon & ambient glow */}
      <svg
        viewBox="0 0 900 380"
        preserveAspectRatio="none"
        className="absolute -bottom-12 -right-12 w-[85%] md:w-[65%] h-[300px] md:h-[360px] opacity-85 blur-[1px]"
      >
        <defs>
          <linearGradient id="hmMainBottomRibbon" x1="0%" y1="100%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="var(--hm-ribbon-2)" stopOpacity="0" />
            <stop offset="45%" stopColor="var(--hm-ribbon-3)" stopOpacity="0.48" />
            <stop offset="85%" stopColor="var(--hm-ribbon-1)" stopOpacity="0.72" />
            <stop offset="100%" stopColor="var(--hm-ribbon-2)" stopOpacity="0.35" />
          </linearGradient>
        </defs>
        <path
          d="M140,390 C280,290 420,330 580,210 C710,112 815,160 920,70 L920,390 Z"
          fill="url(#hmMainBottomRibbon)"
        />
        <path
          d="M190,375 C325,275 465,315 620,198 C740,108 830,152 920,82"
          fill="none"
          stroke="var(--hm-ribbon-1)"
          strokeWidth="1.5"
          strokeOpacity="0.38"
        />
      </svg>
    </div>
  )
}
