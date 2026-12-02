import { ReactNode } from 'react'

export default function MeetLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-[#0a0a0c] text-zinc-100 flex flex-col antialiased dark">
      <header className="h-14 border-b border-zinc-800/80 flex items-center justify-between px-6 bg-[#111114]/90 backdrop-blur-md shrink-0">
        <div className="flex items-center gap-2.5 font-semibold text-base tracking-tight">
          <div className="size-7 bg-orange-500 rounded-lg flex items-center justify-center shadow-sm shadow-orange-500/20">
            <span className="text-white text-xs font-bold leading-none">H</span>
          </div>
          <span>HAI Motion</span>
          <span className="text-zinc-500 font-normal text-sm">Meetings</span>
        </div>
        <div className="text-xs text-zinc-400 hidden sm:block">
          Enterprise Video Conferencing
        </div>
      </header>
      <main className="flex-1 flex flex-col relative overflow-hidden">
        {children}
      </main>
    </div>
  )
}
