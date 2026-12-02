'use client'

/**
 * Pure presentation layer:
 * - Standard themes (Light / Dark / System / Cewek): flowing abstract curved gradient ribbons (.hm-non-hacker)
 * - Cyber Hacker theme: futuristic PCB circuit traces, glowing nodes, matrix grid, and subtle cyber silhouette (.hm-hacker-only)
 */
export function SidebarAmbientRibbons() {
  return (
    <div
      className="pointer-events-none absolute inset-0 z-0 overflow-hidden select-none"
      aria-hidden="true"
    >
      {/* ── Standard Themes: Flowing Curved Ribbons ── */}
      <div className="hm-non-hacker absolute inset-0">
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

      {/* ── Cyber Hacker Theme: PCB Circuit Board & Emerald Glow ── */}
      <div className="hm-hacker-only absolute inset-0">
        {/* Top sidebar PCB circuit trace */}
        <svg viewBox="0 0 260 220" className="absolute top-0 left-0 w-full h-56 opacity-55">
          <defs>
            <linearGradient id="hmCyberSidebarTop" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#10d6a0" stopOpacity="0.7" />
              <stop offset="100%" stopColor="#38bdf8" stopOpacity="0.05" />
            </linearGradient>
          </defs>
          <g fill="none" stroke="url(#hmCyberSidebarTop)" strokeWidth="1.2">
            <path d="M18,0 L18,46 L48,76 L112,76 L136,52 L210,52" />
            <path d="M44,0 L44,32 L68,56 L104,56" />
            <path d="M240,18 L184,18 L158,44 L158,92 L124,126" />
          </g>
          <g className="hm-circuit-pulse" fill="#10d6a0">
            <circle cx="48" cy="76" r="2.5" />
            <circle cx="210" cy="52" r="2.5" />
            <circle cx="104" cy="56" r="2" />
            <circle cx="124" cy="126" r="2.5" />
          </g>
        </svg>

        {/* Bottom sidebar PCB circuit trace + subtle telemetry */}
        <svg viewBox="0 0 260 220" className="absolute bottom-0 left-0 w-full h-56 opacity-60">
          <defs>
            <linearGradient id="hmCyberSidebarBot" x1="0%" y1="100%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#10d6a0" stopOpacity="0.85" />
              <stop offset="100%" stopColor="#059669" stopOpacity="0.05" />
            </linearGradient>
          </defs>
          <g fill="none" stroke="url(#hmCyberSidebarBot)" strokeWidth="1.2">
            <path d="M0,196 L64,196 L94,166 L168,166 L198,136 L248,136" />
            <path d="M22,220 L22,172 L56,138 L128,138" />
            <path d="M140,220 L140,188 L178,150 L232,150" />
          </g>
          <g className="hm-circuit-pulse" fill="#10d6a0">
            <circle cx="94" cy="166" r="2.5" />
            <circle cx="248" cy="136" r="2.5" />
            <circle cx="128" cy="138" r="2" />
            <circle cx="232" cy="150" r="2" />
          </g>
        </svg>
      </div>
    </div>
  )
}

export function MainAmbientRibbons() {
  return (
    <div
      className="pointer-events-none fixed inset-y-0 right-0 left-0 md:left-64 z-0 overflow-hidden select-none"
      aria-hidden="true"
    >
      {/* ── Standard Themes: Flowing Abstract Curved Ribbons ── */}
      <div className="hm-non-hacker absolute inset-0">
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

          <path
            d="M340,-20 C560,115 740,20 960,110 C1145,186 1295,60 1460,120 L1460,-20 Z"
            fill="url(#hmMainTopRibbonA)"
          />
          <path
            d="M520,-10 C710,165 895,48 1110,155 C1260,230 1370,125 1460,175 L1460,35 C1320,95 1175,180 990,100 C795,16 645,105 460,-10 Z"
            fill="url(#hmMainTopRibbonB)"
          />
          <path
            d="M460,40 C675,165 860,55 1085,150 C1245,218 1365,120 1460,168"
            fill="none"
            stroke="url(#hmMainTopStroke)"
            strokeWidth="1.5"
          />
        </svg>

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

      {/* ── Cyber Hacker Theme: Futuristic Command Center Circuits & Matrix ── */}
      <div className="hm-hacker-only absolute inset-0">
        {/* Slow ambient emerald aura */}
        <div
          className="hm-ambient-drift absolute -top-24 -right-24 w-[520px] h-[420px] rounded-full opacity-25 blur-3xl"
          style={{ background: 'radial-gradient(circle, rgba(16,214,160,0.45) 0%, rgba(6,182,212,0.18) 50%, transparent 75%)' }}
        />

        {/* Top-right & behind-header PCB circuit traces */}
        <svg viewBox="0 0 1200 320" className="absolute top-0 right-0 w-[92%] md:w-[75%] h-[280px] opacity-55">
          <defs>
            <linearGradient id="hmCyberMainTop" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#10d6a0" stopOpacity="0" />
              <stop offset="45%" stopColor="#10d6a0" stopOpacity="0.55" />
              <stop offset="85%" stopColor="#38bdf8" stopOpacity="0.45" />
              <stop offset="100%" stopColor="#10d6a0" stopOpacity="0.15" />
            </linearGradient>
          </defs>
          <g fill="none" stroke="url(#hmCyberMainTop)" strokeWidth="1.3">
            <path d="M360,28 L520,28 L568,76 L790,76 L836,30 L1080,30 L1130,80 L1200,80" />
            <path d="M460,0 L460,54 L512,106 L710,106 L750,146 L940,146" />
            <path d="M880,0 L880,58 L924,102 L1110,102 L1155,147 L1200,147" />
            <path d="M620,18 L660,58 L760,58" />
          </g>
          <g className="hm-circuit-pulse" fill="#10d6a0">
            <circle cx="568" cy="76" r="3" />
            <circle cx="836" cy="30" r="3" />
            <circle cx="710" cy="106" r="2.5" />
            <circle cx="940" cy="146" r="3" />
            <circle cx="1110" cy="102" r="2.5" />
            <circle cx="760" cy="58" r="2" fill="#38bdf8" />
          </g>
        </svg>

        {/* Bottom-right PCB circuit cluster + subtle hooded cyber silhouette */}
        <svg viewBox="0 0 640 340" className="absolute bottom-0 right-0 w-[85%] md:w-[52%] h-[280px] opacity-55">
          <defs>
            <linearGradient id="hmCyberMainBot" x1="0%" y1="100%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#10d6a0" stopOpacity="0" />
              <stop offset="50%" stopColor="#10d6a0" stopOpacity="0.6" />
              <stop offset="100%" stopColor="#38bdf8" stopOpacity="0.45" />
            </linearGradient>
          </defs>
          {/* Subtle hooded cybersecurity silhouette in far bottom-right background */}
          <path
            d="M470,340 C475,285 495,252 518,236 C512,216 516,184 536,168 C550,156 574,156 588,168 C608,184 612,216 606,236 C629,252 645,285 650,340 Z"
            fill="#10d6a0"
            fillOpacity="0.06"
          />
          <g fill="none" stroke="url(#hmCyberMainBot)" strokeWidth="1.25">
            <path d="M120,315 L250,315 L292,273 L430,273 L474,229 L610,229" />
            <path d="M210,340 L210,290 L256,244 L375,244 L415,204 L520,204" />
            <path d="M350,340 L390,300 L540,300 L586,254 L640,254" />
          </g>
          <g className="hm-circuit-pulse" fill="#10d6a0">
            <circle cx="292" cy="273" r="3" />
            <circle cx="474" cy="229" r="3" />
            <circle cx="610" cy="229" r="2.5" fill="#38bdf8" />
            <circle cx="375" cy="244" r="2.5" />
            <circle cx="520" cy="204" r="2.5" />
          </g>
        </svg>
      </div>
    </div>
  )
}
