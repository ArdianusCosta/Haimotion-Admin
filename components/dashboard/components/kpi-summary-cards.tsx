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
        className={`group relative overflow-hidden rounded-2xl border border-border/80 bg-card/80 backdrop-blur-md p-5 sm:p-6 shadow-xs transition-all duration-200 flex items-center justify-between min-w-0 gap-3 ${
          canAccessUsers ? 'hover:shadow-lg hover:border-amber-500/40 cursor-pointer' : 'cursor-default'
        }`}
      >
        <div className="flex items-center gap-3.5 min-w-0 flex-1">
          <div className="size-12 rounded-2xl flex items-center justify-center bg-amber-500/15 text-amber-500 border border-amber-500/25 shadow-inner transition-transform group-hover:scale-105 duration-200 shrink-0">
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
        <svg viewBox="0 0 92 38" className="w-20 h-9 shrink-0 opacity-85 group-hover:opacity-100 transition-opacity hidden sm:block" aria-hidden="true">
          <path d="M2 31 Q18 22, 32 25 T60 14 T90 6" fill="none" stroke="#f59e0b" strokeWidth="2.5" strokeLinecap="round" />
        </svg>
      </div>

      {/* ── Total Projects Card ── */}
      <div
        onClick={() => router.push('/projects')}
        className="group relative overflow-hidden rounded-2xl border border-border/80 bg-card/80 backdrop-blur-md p-5 sm:p-6 shadow-xs hover:shadow-lg hover:border-violet-500/40 transition-all duration-200 cursor-pointer flex items-center justify-between min-w-0 gap-3"
      >
        <div className="flex items-center gap-3.5 min-w-0 flex-1">
          <div className="size-12 rounded-2xl flex items-center justify-center bg-violet-500/15 text-violet-500 border border-violet-500/25 shadow-inner transition-transform group-hover:scale-105 duration-200 shrink-0">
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
        <svg viewBox="0 0 92 38" className="w-20 h-9 shrink-0 opacity-85 group-hover:opacity-100 transition-opacity hidden sm:block" aria-hidden="true">
          <path d="M2 33 Q22 27, 38 20 T68 15 T90 5" fill="none" stroke="#8b5cf6" strokeWidth="2.5" strokeLinecap="round" />
        </svg>
      </div>

      {/* ── Total Tasks Card ── */}
      <div
        onClick={() => router.push('/tasks')}
        className="group relative overflow-hidden rounded-2xl border border-border/80 bg-card/80 backdrop-blur-md p-5 sm:p-6 shadow-xs hover:shadow-lg hover:border-emerald-500/40 transition-all duration-200 cursor-pointer flex items-center justify-between min-w-0 gap-3 sm:col-span-2 lg:col-span-1"
      >
        <div className="flex items-center gap-3.5 min-w-0 flex-1">
          <div className="size-12 rounded-2xl flex items-center justify-center bg-emerald-500/15 text-emerald-500 border border-emerald-500/25 shadow-inner transition-transform group-hover:scale-105 duration-200 shrink-0">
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
        <svg viewBox="0 0 92 38" className="w-20 h-9 shrink-0 opacity-85 group-hover:opacity-100 transition-opacity hidden sm:block" aria-hidden="true">
          <path d="M2 31 Q24 25, 44 18 T72 11 T90 4" fill="none" stroke="#10b981" strokeWidth="2.5" strokeLinecap="round" />
        </svg>
      </div>

    </div>
  )
}
