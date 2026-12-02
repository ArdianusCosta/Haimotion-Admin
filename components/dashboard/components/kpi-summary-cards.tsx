'use client'

import { useRouter } from 'next/navigation'
import { Users, FolderKanban, CheckSquare } from 'lucide-react'
import { useLanguage } from '@/components/language-provider'

interface KpiSummaryCardsProps {
  data: any
  user?: any
}

export function KpiSummaryCards({ data, user }: KpiSummaryCardsProps) {
  const router = useRouter()
  const { language } = useLanguage()
  const isId = language === 'id'

  const canAccessUsers = Boolean(
    user?.role_id === 1 ||
    user?.type === 1 ||
    user?.role?.name?.toLowerCase()?.includes('admin') ||
    user?.role?.permissions?.some((p: any) => p.permission === 'users.view')
  )

  const { kpis } = data

  const totalUsers = kpis?.totalUsers?.value ?? 0
  const activeUsers = kpis?.totalUsers?.activeCount ?? 0
  const resignUsers = kpis?.totalUsers?.resignCount ?? kpis?.totalUsers?.inactiveCount ?? 0
  const totalProjects = kpis?.totalProjects?.value ?? 0
  const totalTasks = kpis?.totalTasks?.value ?? 0

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 min-w-0">

      {/* ── Total Users Card (special) ── */}
      <div
        onClick={canAccessUsers ? () => router.push('/user-management') : undefined}
        className={`hm-gradient-border group relative overflow-hidden rounded-2xl bg-gradient-to-br from-amber-500/[0.08] via-card/85 to-card/75 backdrop-blur-md p-5 sm:p-6 shadow-sm transition-all duration-200 flex items-center justify-between min-w-0 gap-3 ${
          canAccessUsers ? 'hover:shadow-lg hover:from-amber-500/[0.12] cursor-pointer' : 'cursor-default'
        }`}
      >
        <div className="flex items-center gap-3.5 min-w-0 flex-1">
          <div className="size-12 rounded-2xl flex items-center justify-center bg-gradient-to-br from-amber-500/25 to-orange-500/10 text-amber-400 border border-amber-500/25 shadow-xs transition-transform group-hover:scale-105 duration-200 shrink-0">
            <Users className="size-5 sm:size-6" />
          </div>
          <div className="min-w-0 flex-1">
            {/* active / resign */}
            <p className="text-2xl sm:text-3xl font-extrabold tracking-tight truncate">
              <span className="text-emerald-500 group-hover:brightness-110 transition-all">
                {activeUsers.toLocaleString()}
              </span>
              <span className="text-muted-foreground/60 mx-0.5">/</span>
              <span className="text-red-500 group-hover:brightness-110 transition-all">
                {resignUsers.toLocaleString()}
              </span>
            </p>
            {/* status label */}
            <p className="text-xs font-medium text-muted-foreground mt-1 leading-relaxed truncate">
              <span className="text-emerald-500 font-semibold">{activeUsers}</span>
              {' '}{isId ? 'Aktif' : 'Active'} ·{' '}
              <span className="text-red-500 font-semibold">{resignUsers}</span>
              {' '}Resign
            </p>
            <p className="text-[10px] text-muted-foreground/60 mt-0.5 font-medium uppercase tracking-wide truncate">
              {isId ? 'Total Pengguna' : 'Total Users'}
            </p>
          </div>
        </div>
        <svg viewBox="0 0 92 38" className="w-20 h-9 shrink-0 opacity-90 group-hover:opacity-100 transition-opacity hidden sm:block drop-shadow-[0_2px_6px_rgba(255,155,69,0.45)]" aria-hidden="true">
          <defs>
            <linearGradient id="hmSparkUsers" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#FF9B45" />
              <stop offset="100%" stopColor="#FF3D91" />
            </linearGradient>
          </defs>
          <path d="M2 31 Q18 22, 32 25 T60 14 T90 6" fill="none" stroke="url(#hmSparkUsers)" strokeWidth="2.5" strokeLinecap="round" />
        </svg>
      </div>

      {/* ── Total Projects Card ── */}
      <div
        onClick={() => router.push('/projects')}
        className="hm-gradient-border group relative overflow-hidden rounded-2xl bg-gradient-to-br from-violet-500/[0.08] via-card/85 to-card/75 backdrop-blur-md p-5 sm:p-6 shadow-sm hover:shadow-lg hover:from-violet-500/[0.12] transition-all duration-200 cursor-pointer flex items-center justify-between min-w-0 gap-3"
      >
        <div className="flex items-center gap-3.5 min-w-0 flex-1">
          <div className="size-12 rounded-2xl flex items-center justify-center bg-gradient-to-br from-violet-500/25 to-fuchsia-500/10 text-violet-400 border border-violet-500/25 shadow-xs transition-transform group-hover:scale-105 duration-200 shrink-0">
            <FolderKanban className="size-5 sm:size-6" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-2xl sm:text-3xl font-extrabold text-foreground tracking-tight group-hover:text-violet-400 transition-colors truncate">
              {totalProjects.toLocaleString()}
            </p>
            <p className="text-xs font-medium text-muted-foreground mt-1 truncate">
              {isId ? 'Total Proyek' : 'Total Projects'}
            </p>
          </div>
        </div>
        <svg viewBox="0 0 92 38" className="w-20 h-9 shrink-0 opacity-90 group-hover:opacity-100 transition-opacity hidden sm:block drop-shadow-[0_2px_6px_rgba(146,61,206,0.45)]" aria-hidden="true">
          <defs>
            <linearGradient id="hmSparkProjects" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#923DCE" />
              <stop offset="100%" stopColor="#FF3D91" />
            </linearGradient>
          </defs>
          <path d="M2 33 Q22 27, 38 20 T68 15 T90 5" fill="none" stroke="url(#hmSparkProjects)" strokeWidth="2.5" strokeLinecap="round" />
        </svg>
      </div>

      {/* ── Total Tasks Card ── */}
      <div
        onClick={() => router.push('/tasks')}
        className="hm-gradient-border group relative overflow-hidden rounded-2xl bg-gradient-to-br from-emerald-500/[0.08] via-card/85 to-card/75 backdrop-blur-md p-5 sm:p-6 shadow-sm hover:shadow-lg hover:from-emerald-500/[0.12] transition-all duration-200 cursor-pointer flex items-center justify-between min-w-0 gap-3 sm:col-span-2 lg:col-span-1"
      >
        <div className="flex items-center gap-3.5 min-w-0 flex-1">
          <div className="size-12 rounded-2xl flex items-center justify-center bg-gradient-to-br from-emerald-500/25 to-teal-500/10 text-emerald-400 border border-emerald-500/25 shadow-xs transition-transform group-hover:scale-105 duration-200 shrink-0">
            <CheckSquare className="size-5 sm:size-6" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-2xl sm:text-3xl font-extrabold text-foreground tracking-tight group-hover:text-emerald-400 transition-colors truncate">
              {totalTasks.toLocaleString()}
            </p>
            <p className="text-xs font-medium text-muted-foreground mt-1 truncate">
              {isId ? 'Total Tugas' : 'Total Tasks'}
            </p>
          </div>
        </div>
        <svg viewBox="0 0 92 38" className="w-20 h-9 shrink-0 opacity-90 group-hover:opacity-100 transition-opacity hidden sm:block drop-shadow-[0_2px_6px_rgba(16,214,160,0.45)]" aria-hidden="true">
          <defs>
            <linearGradient id="hmSparkTasks" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#10D6A0" />
              <stop offset="100%" stopColor="#38BDF8" />
            </linearGradient>
          </defs>
          <path d="M2 31 Q24 25, 44 18 T72 11 T90 4" fill="none" stroke="url(#hmSparkTasks)" strokeWidth="2.5" strokeLinecap="round" />
        </svg>
      </div>

    </div>
  )
}
