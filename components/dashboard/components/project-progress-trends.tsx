'use client'

import { useState } from 'react'
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, ResponsiveContainer, Legend } from 'recharts'
import { TrendingUp, BarChart2 } from 'lucide-react'
import { useLanguage } from '@/components/language-provider'

interface ProjectProgressTrendsProps {
  data: any
  range: string
  setRange: (r: string) => void
}

export function ProjectProgressTrends({ data, range, setRange }: ProjectProgressTrendsProps) {
  const { t } = useLanguage()
  const [activeTab, setActiveTab] = useState<'status' | 'performance'>('status')

  // Line visibility toggles for status mode
  const [hiddenStatusLines, setHiddenStatusLines] = useState<Record<string, boolean>>({
    done: false,
    onProgress: false,
    pending: false,
    hold: false,
    review: false,
    cancelled: false
  })

  // Line visibility toggles for performance mode
  const [hiddenPerfLines, setHiddenPerfLines] = useState<Record<string, boolean>>({
    tasksCompleted: false,
    tasksCreated: false,
    projectsCreated: false
  })

  const toggleStatusLine = (key: string) => {
    setHiddenStatusLines(prev => ({ ...prev, [key]: !prev[key] }))
  }

  const togglePerfLine = (key: string) => {
    setHiddenPerfLines(prev => ({ ...prev, [key]: !prev[key] }))
  }

  const statusTrendData = data.statusTrendData || []
  const perfTrendData = data.trendData || []

  const currentData = activeTab === 'status' ? statusTrendData : perfTrendData

  return (
    <div className="hm-gradient-border rounded-2xl bg-card/80 backdrop-blur-md p-5 sm:p-6 shadow-sm flex flex-col justify-between min-w-0 max-w-full">
      {/* Header with Title and Mode Switcher */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6 min-w-0">
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary shrink-0">
            <TrendingUp className="size-5" />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="font-semibold text-base text-foreground truncate">
              {activeTab === 'status' ? 'Project Progress Trends' : t('Tren Performa')}
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5 line-clamp-1">
              {activeTab === 'status'
                ? 'Pergerakan status task (Pending, Revised, On-Progress, Overdue, Cancelled, Done)'
                : 'Perkembangan project dan task yang diselesaikan'}
            </p>
          </div>
        </div>

        {/* View Mode Toggle: Status Progress vs Tren Performa */}
        <div className="flex items-center gap-1 bg-muted/40 p-1 rounded-xl border border-border/70 self-start md:self-auto shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('status')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
              activeTab === 'status'
                ? 'hm-nav-active text-white shadow-sm'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            Status Progress
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('performance')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
              activeTab === 'performance'
                ? 'hm-nav-active text-white shadow-sm'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            Tren Performa
          </button>
        </div>
      </div>

      {/* Chart Section */}
      {currentData.length > 0 ? (
        <div className="h-[320px] w-full min-w-0 overflow-hidden">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={currentData} margin={{ top: 10, right: 15, left: -10, bottom: 0 }}>
              <defs>
                <filter id="hm-line-glow" x="-10%" y="-10%" width="120%" height="120%">
                  <feGaussianBlur stdDeviation="2.5" result="blur" />
                  <feMerge>
                    <feMergeNode in="blur" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>
                <linearGradient id="hmAreaPending" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#38BDF8" stopOpacity={0.34} />
                  <stop offset="95%" stopColor="#38BDF8" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="hmAreaHold" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#FF9B45" stopOpacity={0.36} />
                  <stop offset="95%" stopColor="#FF9B45" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="hmAreaOnProgress" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#923DCE" stopOpacity={0.34} />
                  <stop offset="95%" stopColor="#923DCE" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="hmAreaReview" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#FF3D91" stopOpacity={0.32} />
                  <stop offset="95%" stopColor="#FF3D91" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="hmAreaCancelled" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#D92675" stopOpacity={0.32} />
                  <stop offset="95%" stopColor="#D92675" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="hmAreaDone" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#10D6A0" stopOpacity={0.38} />
                  <stop offset="95%" stopColor="#10D6A0" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="hmAreaPrimary" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#FF3D91" stopOpacity={0.36} />
                  <stop offset="95%" stopColor="#923DCE" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="hmAreaBlue" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#38BDF8" stopOpacity={0.34} />
                  <stop offset="95%" stopColor="#38BDF8" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" opacity={0.45} />
              <XAxis
                dataKey="date"
                tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }}
                tickLine={false}
                axisLine={false}
                dy={8}
              />
              <YAxis
                tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }}
                tickLine={false}
                axisLine={false}
                dx={-4}
              />
              <RechartsTooltip
                contentStyle={{
                  backgroundColor: 'var(--card)',
                  borderColor: 'var(--border)',
                  borderRadius: '12px',
                  fontSize: '12px',
                  padding: '10px 14px',
                  boxShadow: '0 8px 24px rgba(0,0,0,0.15)'
                }}
                itemStyle={{ padding: '2px 0' }}
                labelStyle={{ fontWeight: 'bold', color: 'var(--foreground)', marginBottom: '4px' }}
              />

              {activeTab === 'status' ? (
                <>
                  <Legend
                    verticalAlign="top"
                    height={40}
                    iconType="circle"
                    iconSize={8}
                    onClick={(e: any) => toggleStatusLine(e.dataKey)}
                    formatter={(value, entry: any) => {
                      const isHidden = hiddenStatusLines[entry.dataKey]
                      return (
                        <span className={`text-xs cursor-pointer select-none px-1.5 transition-opacity ${
                          isHidden ? 'opacity-40 line-through' : 'text-foreground font-medium'
                        }`}>
                          {value}
                        </span>
                      )
                    }}
                  />
                  <Area
                    hide={hiddenStatusLines.pending}
                    type="monotone"
                    dataKey="pending"
                    name="Pending"
                    stroke="#38BDF8"
                    strokeWidth={2.25}
                    fill="url(#hmAreaPending)"
                    fillOpacity={1}
                    filter="url(#hm-line-glow)"
                    dot={false}
                    activeDot={{ r: 5 }}
                  />
                  <Area
                    hide={hiddenStatusLines.hold}
                    type="monotone"
                    dataKey="hold"
                    name="Hold"
                    stroke="#FF9B45"
                    strokeWidth={2.25}
                    fill="url(#hmAreaHold)"
                    fillOpacity={1}
                    filter="url(#hm-line-glow)"
                    dot={false}
                    activeDot={{ r: 5 }}
                  />
                  <Area
                    hide={hiddenStatusLines.onProgress}
                    type="monotone"
                    dataKey="onProgress"
                    name="On-Progress"
                    stroke="#923DCE"
                    strokeWidth={2.25}
                    fill="url(#hmAreaOnProgress)"
                    fillOpacity={1}
                    filter="url(#hm-line-glow)"
                    dot={false}
                    activeDot={{ r: 5 }}
                  />
                  <Area
                    hide={hiddenStatusLines.review}
                    type="monotone"
                    dataKey="review"
                    name="Review"
                    stroke="#FF3D91"
                    strokeWidth={2.25}
                    fill="url(#hmAreaReview)"
                    fillOpacity={1}
                    filter="url(#hm-line-glow)"
                    dot={false}
                    activeDot={{ r: 5 }}
                  />
                  <Area
                    hide={hiddenStatusLines.cancelled}
                    type="monotone"
                    dataKey="cancelled"
                    name="Cancelled"
                    stroke="#D92675"
                    strokeWidth={2.25}
                    fill="url(#hmAreaCancelled)"
                    fillOpacity={1}
                    filter="url(#hm-line-glow)"
                    dot={false}
                    activeDot={{ r: 5 }}
                  />
                  <Area
                    hide={hiddenStatusLines.done}
                    type="monotone"
                    dataKey="done"
                    name="Done"
                    stroke="#10D6A0"
                    strokeWidth={2.5}
                    fill="url(#hmAreaDone)"
                    fillOpacity={1}
                    filter="url(#hm-line-glow)"
                    dot={false}
                    activeDot={{ r: 6 }}
                  />
                </>
              ) : (
                <>
                  <Legend
                    verticalAlign="top"
                    height={40}
                    iconType="circle"
                    iconSize={8}
                    onClick={(e: any) => togglePerfLine(e.dataKey)}
                    formatter={(value, entry: any) => {
                      const isHidden = hiddenPerfLines[entry.dataKey]
                      return (
                        <span className={`text-xs cursor-pointer select-none px-1.5 transition-opacity ${
                          isHidden ? 'opacity-40 line-through' : 'text-foreground font-medium'
                        }`}>
                          {value}
                        </span>
                      )
                    }}
                  />
                  <Area
                    hide={hiddenPerfLines.projectsCreated}
                    type="monotone"
                    dataKey="projectsCreated"
                    name="Project Dibuat"
                    stroke="#FF3D91"
                    strokeWidth={2.25}
                    fill="url(#hmAreaPrimary)"
                    fillOpacity={1}
                    filter="url(#hm-line-glow)"
                    dot={{ r: 3 }}
                    activeDot={{ r: 6 }}
                  />
                  <Area
                    hide={hiddenPerfLines.tasksCompleted}
                    type="monotone"
                    dataKey="tasksCompleted"
                    name="Task Selesai"
                    stroke="#10D6A0"
                    strokeWidth={2.5}
                    fill="url(#hmAreaDone)"
                    fillOpacity={1}
                    filter="url(#hm-line-glow)"
                    dot={{ r: 3 }}
                    activeDot={{ r: 6 }}
                  />
                  <Area
                    hide={hiddenPerfLines.tasksCreated}
                    type="monotone"
                    dataKey="tasksCreated"
                    name="Task Dibuat"
                    stroke="#38BDF8"
                    strokeWidth={2.25}
                    fill="url(#hmAreaBlue)"
                    fillOpacity={1}
                    filter="url(#hm-line-glow)"
                    dot={{ r: 3 }}
                    activeDot={{ r: 6 }}
                  />
                </>
              )}
            </AreaChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <div className="flex h-[320px] flex-col items-center justify-center rounded-lg border border-dashed border-border bg-muted/20">
          <TrendingUp className="size-8 text-muted-foreground mb-2" />
          <p className="text-sm font-medium text-foreground">Belum ada data trend untuk periode ini</p>
          <p className="text-xs text-muted-foreground mt-0.5">Data akan muncul seiring penambahan task dan project</p>
        </div>
      )}
    </div>
  )
}
