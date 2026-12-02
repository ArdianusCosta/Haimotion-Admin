'use client'

import { useState, useMemo } from 'react'
import { useRouter } from 'next/navigation'
import { useLanguage } from '@/components/language-provider'
import {
  useMeetings,
  useStartInstantMeeting,
  useUpdateMeetingStatus,
} from '@/hooks/use-meetings'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import {
  Search,
  Plus,
  Calendar,
  Clock,
  Video,
  Play,
  Globe,
  Lock,
  ShieldCheck,
  Copy,
  ChevronRight,
  Zap,
  FolderKanban,
  Share2,
  Loader2,
} from 'lucide-react'
import { ScheduleMeetingDialog } from '@/components/meetings/dialogs/schedule-meeting-dialog'
import { MeetingDetailSheet } from '@/components/meetings/dialogs/meeting-detail-sheet'
import { MeetingRoom } from '@/components/meetings/meeting-room'
import { CreateMeetingPage } from '@/components/meetings/create-meeting-page'
import { toast } from 'sonner'

function getMeetingUrl(meetingCode: string) {
  if (typeof window !== 'undefined') {
    return `${window.location.origin}/meet/${meetingCode}`
  }
  return `/meet/${meetingCode}`
}

function StatusBadge({ status }: { status: string }) {
  const { language } = useLanguage()
  const isId = language === 'id'
  const map: Record<string, { label: string; variant: 'default' | 'secondary' | 'destructive' | 'outline' }> = {
    SCHEDULED: { label: isId ? 'Terjadwal' : 'Scheduled', variant: 'default' },
    LIVE: { label: '● Live', variant: 'destructive' },
    ENDED: { label: isId ? 'Selesai' : 'Ended', variant: 'secondary' },
    CANCELLED: { label: isId ? 'Dibatalkan' : 'Cancelled', variant: 'outline' },
  }
  const config = map[status] || { label: status, variant: 'outline' }
  return (
    <Badge variant={config.variant} className="text-xs">
      {config.label}
    </Badge>
  )
}

function MeetingCardSkeleton() {
  return (
    <div className="border bg-card rounded-xl p-5 space-y-3">
      <div className="flex justify-between">
        <Skeleton className="h-5 w-20 rounded-full" />
        <Skeleton className="h-5 w-24 rounded-full" />
      </div>
      <Skeleton className="h-5 w-3/4" />
      <Skeleton className="h-4 w-1/2" />
      <div className="flex gap-2 pt-2">
        <Skeleton className="h-7 w-7 rounded-full" />
        <Skeleton className="h-7 w-7 rounded-full" />
      </div>
    </div>
  )
}

function EmptyState({ tab, onSchedule }: { tab: string; onSchedule: () => void }) {
  const { language, t } = useLanguage()
  const isId = language === 'id'
  const messages: Record<string, { title: string; desc: string; showCta: boolean }> = {
    live: {
      title: isId ? 'Tidak ada rapat berlangsung' : 'No live meetings right now',
      desc: isId ? 'Mulai rapat instan atau gabung rapat terjadwal.' : 'Start an instant meeting or join a scheduled one.',
      showCta: true,
    },
    upcoming: {
      title: isId ? 'Tidak ada rapat mendatang' : 'No upcoming meetings',
      desc: isId ? 'Jadwalkan rapat untuk memulai kolaborasi.' : 'Schedule a meeting to get started.',
      showCta: true,
    },
    today: {
      title: isId ? 'Tidak ada rapat hari ini' : 'No meetings today',
      desc: isId ? 'Jadwal Anda kosong hari ini.' : 'You have no meetings scheduled for today.',
      showCta: true,
    },
    past: {
      title: isId ? 'Tidak ada riwayat rapat' : 'No past meetings',
      desc: isId ? 'Riwayat rapat Anda akan muncul di sini.' : 'Your completed and cancelled meetings will appear here.',
      showCta: false,
    },
  }
  const { title, desc, showCta } = messages[tab] || messages.upcoming
  return (
    <div className="col-span-full py-16 text-center border border-dashed rounded-xl">
      <div className="size-12 rounded-full bg-muted flex items-center justify-center mx-auto mb-4">
        <Video className="size-5 text-muted-foreground" />
      </div>
      <h3 className="font-semibold text-foreground mb-1">{title}</h3>
      <p className="text-sm text-muted-foreground mb-4">{desc}</p>
      {showCta && (
        <Button size="sm" onClick={onSchedule}>
          <Plus className="size-4 mr-1" /> {t('Schedule Meeting')}
        </Button>
      )}
    </div>
  )
}

function MeetingCard({
  meeting,
  onJoin,
  onDetail,
  onCopyLink,
  onShare,
}: {
  meeting: any
  onJoin: () => void
  onDetail: () => void
  onCopyLink: () => void
  onShare: () => void
}) {
  const { language } = useLanguage()
  const isId = language === 'id'
  const isLive = meeting.status === 'LIVE'
  const isEnded = meeting.status === 'ENDED' || meeting.status === 'CANCELLED'

  const dateStr = new Date(meeting.date).toLocaleDateString('id-ID', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Jakarta',
  })
  const timeStr = new Date(meeting.start_time).toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'Asia/Jakarta',
  })

  const hostName = `${meeting.organizer?.firstname || ''} ${meeting.organizer?.lastname || ''}`.trim() || 'Host'
  const participants = meeting.participants || []

  return (
    <div
      className={`group border bg-card rounded-xl p-5 flex flex-col gap-3 hover:border-primary/40 hover:shadow-sm transition-all cursor-pointer ${
        isLive ? 'border-destructive/40 shadow-destructive/5 shadow-sm' : ''
      }`}
      onClick={onDetail}
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-1.5 flex-wrap">
          <StatusBadge status={meeting.status} />
          {meeting.meeting_code && (
            <span className="font-mono text-[11px] bg-muted px-1.5 py-0.5 rounded text-muted-foreground">
              {meeting.meeting_code}
            </span>
          )}
        </div>
        <div className="flex items-center gap-1 opacity-70 group-hover:opacity-100 transition-opacity">
          <button
            className="p-1.5 rounded hover:bg-muted transition-colors"
            onClick={(e) => {
              e.stopPropagation()
              onCopyLink()
            }}
            title={isId ? 'Salin tautan' : 'Copy link'}
          >
            <Copy className="size-3.5 text-muted-foreground" />
          </button>
          <button
            className="p-1.5 rounded hover:bg-muted transition-colors"
            onClick={(e) => {
              e.stopPropagation()
              onShare()
            }}
            title="Copy WhatsApp Invitation"
          >
            <Share2 className="size-3.5 text-muted-foreground" />
          </button>
          <button
            className="p-1.5 rounded hover:bg-muted transition-colors"
            onClick={(e) => {
              e.stopPropagation()
              onDetail()
            }}
            title={isId ? 'Lihat detail' : 'View detail'}
          >
            <ChevronRight className="size-3.5 text-muted-foreground" />
          </button>
        </div>
      </div>

      {/* Title */}
      <div>
        <h3 className="font-semibold text-base line-clamp-1">{meeting.title}</h3>
        {meeting.description && (
          <p className="text-sm text-muted-foreground mt-0.5 line-clamp-2">{meeting.description}</p>
        )}
      </div>

      {/* Info */}
      <div className="space-y-1.5 text-xs text-muted-foreground">
        <div className="flex items-center gap-1.5">
          <Calendar className="size-3.5 shrink-0" />
          <span>{dateStr}</span>
          <span>·</span>
          <Clock className="size-3.5 shrink-0" />
          <span>
            {timeStr} WIB ({meeting.duration} {isId ? 'menit' : 'min'})
          </span>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <span className="flex items-center gap-1">
            {meeting.join_policy === 'INVITED_ONLY' ? (
              <Lock className="size-3.5 shrink-0" />
            ) : (
              <Globe className="size-3.5 shrink-0" />
            )}
            {meeting.join_policy === 'INVITED_ONLY'
              ? isId
                ? 'Hanya yang diundang'
                : 'Invited only'
              : isId
                ? 'Siapa pun dengan tautan'
                : 'Anyone with link'}
          </span>
          {meeting.waiting_room && (
            <span className="flex items-center gap-1 text-amber-500">
              <ShieldCheck className="size-3" /> {isId ? 'Ruang tunggu' : 'Waiting room'}
            </span>
          )}
        </div>
        {meeting.project && (
          <div className="flex items-center gap-1.5 text-primary/90">
            <FolderKanban className="size-3.5 shrink-0" />
            <span className="truncate">
              {meeting.project.name}
              {meeting.task ? ` · ${meeting.task.task}` : ''}
            </span>
          </div>
        )}
        <div className="text-[11px]">Host: {hostName}</div>
      </div>

      {/* Footer */}
      <div className="flex items-center justify-between mt-auto pt-2 border-t border-border/50">
        <div className="flex items-center gap-2">
          <div className="flex -space-x-2">
            {participants.slice(0, 4).map((p: any, i: number) => (
              <Avatar key={i} className="size-6 border-2 border-background">
                <AvatarImage src={p.user?.avatar || undefined} />
                <AvatarFallback className="text-[9px]">
                  {(p.user?.firstname || p.guest_name || '?')[0]}
                </AvatarFallback>
              </Avatar>
            ))}
            {participants.length > 4 && (
              <div className="size-6 rounded-full bg-muted flex items-center justify-center text-[9px] border-2 border-background font-medium">
                +{participants.length - 4}
              </div>
            )}
          </div>
          <span className="text-xs text-muted-foreground">
            {participants.length} {participants.length === 1 ? 'participant' : 'participants'}
          </span>
        </div>

        {!isEnded && (
          <Button
            size="sm"
            variant={isLive ? 'destructive' : 'default'}
            className="h-7 text-xs gap-1"
            onClick={(e) => {
              e.stopPropagation()
              onJoin()
            }}
          >
            <Play className="size-3" />
            {isLive ? (isId ? 'Gabung Live' : 'Join Live') : isId ? 'Gabung' : 'Join'}
          </Button>
        )}
      </div>
    </div>
  )
}

export function MeetingsPage({ slug }: { slug?: string[] }) {
  const router = useRouter()
  const { t, language } = useLanguage()
  const isId = language === 'id'

  const [activeTab, setActiveTab] = useState<'upcoming' | 'live' | 'today' | 'past'>('upcoming')
  const [searchQuery, setSearchQuery] = useState('')
  const [isScheduleOpen, setIsScheduleOpen] = useState(false)
  const [editingMeeting, setEditingMeeting] = useState<any>(null)
  const [selectedMeeting, setSelectedMeeting] = useState<any>(null)
  const [isDetailOpen, setIsDetailOpen] = useState(false)
  const [activeMeeting, setActiveMeeting] = useState<any>(null)

  const { data: meetings = [], isLoading } = useMeetings()
  const { mutate: startInstant, isPending: isStartingInstant } = useStartInstantMeeting()
  const { mutate: updateStatus } = useUpdateMeetingStatus()

  const todayKey = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' })

  const categorized = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    const matchesSearch = (m: any) => {
      if (!q) return true
      return (
        m.title?.toLowerCase().includes(q) ||
        m.description?.toLowerCase().includes(q) ||
        m.meeting_code?.toLowerCase().includes(q) ||
        m.project?.name?.toLowerCase().includes(q)
      )
    }

    const list = (meetings || []).filter(matchesSearch)
    const live = list.filter((m: any) => m.status === 'LIVE')
    const past = list.filter((m: any) => m.status === 'ENDED' || m.status === 'CANCELLED')
    const today = list.filter((m: any) => {
      if (m.status === 'ENDED' || m.status === 'CANCELLED') return false
      const mKey = new Date(m.date).toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' })
      return mKey === todayKey
    })
    const upcoming = list.filter((m: any) => m.status === 'SCHEDULED')

    return { live, upcoming, today, past }
  }, [meetings, searchQuery, todayKey])

  const filteredMeetings = categorized[activeTab]

  const handleJoin = (meeting: any) => {
    if (meeting.status === 'SCHEDULED') {
      updateStatus({ id: meeting.id, status: 'LIVE' })
    }
    setActiveMeeting(meeting)
  }

  const handleStartInstant = () => {
    startInstant(undefined, {
      onSuccess: (meeting) => {
        if (meeting) {
          setActiveMeeting(meeting)
        }
      },
    })
  }

  const handleLeave = () => {
    // Leaving a meeting does not end it for other participants; only the host's End Meeting ends it.
    setActiveMeeting(null)
  }

  const handleCopyLink = (meeting: any) => {
    if (!meeting.meeting_code) return
    const url = getMeetingUrl(meeting.meeting_code)
    navigator.clipboard.writeText(url).then(() => {
      toast.success(isId ? 'Tautan rapat berhasil disalin!' : 'Meeting link copied!', { description: url })
    })
  }

  const handleShareWhatsApp = (meeting: any) => {
    if (!meeting.meeting_code) return
    const url = getMeetingUrl(meeting.meeting_code)
    const dateStr = new Date(meeting.date).toLocaleDateString('id-ID', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone: 'Asia/Jakarta',
    })
    const timeStr = new Date(meeting.start_time).toLocaleTimeString('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
      timeZone: 'Asia/Jakarta',
    })
    const text = [
      `*HAI Motion Meetings Invitation*`,
      ``,
      `*Topic:* ${meeting.title}`,
      `*Meeting ID:* ${meeting.meeting_code}`,
      `*Time:* ${dateStr}, ${timeStr} WIB (${meeting.duration} min)`,
      ``,
      `*Join Meeting:* ${url}`,
    ].join('\n')
    navigator.clipboard.writeText(text).then(() => {
      toast.success('WhatsApp invitation copied to clipboard!')
    })
  }

  const handleDetail = (meeting: any) => {
    setSelectedMeeting(meeting)
    setIsDetailOpen(true)
  }

  const tabs = [
    { key: 'upcoming', label: isId ? 'Mendatang' : 'Upcoming', count: categorized.upcoming.length },
    { key: 'live', label: isId ? 'Berlangsung' : 'Ongoing', count: categorized.live.length },
    { key: 'today', label: isId ? 'Hari Ini' : 'Today', count: categorized.today.length },
    { key: 'past', label: isId ? 'Riwayat' : 'Past', count: categorized.past.length },
  ] as const

  const isCreating = slug && slug[1] === 'create'
  if (isCreating) {
    return <CreateMeetingPage onBack={() => router.push('/meetings')} />
  }

  return (
    <>
      {activeMeeting && <MeetingRoom meeting={activeMeeting} onLeave={handleLeave} />}

      <div className="flex h-full flex-col">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 px-6 py-5 border-b bg-background/80 backdrop-blur-sm sticky top-0 z-10">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">{t('Meetings')}</h1>
            <p className="text-sm text-muted-foreground mt-0.5">
              {t('Manage your scheduled meetings and video conferences.')}
            </p>
          </div>
          <div className="flex items-center gap-2.5">
            <Button variant="outline" onClick={handleStartInstant} disabled={isStartingInstant}>
              {isStartingInstant ? (
                <Loader2 className="size-4 mr-1.5 animate-spin" />
              ) : (
                <Zap className="size-4 mr-1.5 text-orange-500" />
              )}
              {isId ? 'Rapat Instan' : 'Instant Meeting'}
            </Button>
            <Button onClick={() => router.push('/meetings/create')}>
              <Plus className="size-4 mr-1.5" />
              {t('Schedule Meeting')}
            </Button>
          </div>
        </div>

        {/* Filters */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 px-6 py-3 border-b bg-muted/30">
          <div className="flex bg-background border rounded-lg p-1 gap-0.5 overflow-x-auto">
            {tabs.map((tab) => (
              <button
                key={tab.key}
                onClick={() => setActiveTab(tab.key)}
                className={`px-3 py-1 text-sm font-medium rounded-md transition-colors flex items-center gap-1.5 whitespace-nowrap ${
                  activeTab === tab.key
                    ? 'bg-primary text-primary-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground hover:bg-muted'
                }`}
              >
                {tab.label}
                <span
                  className={`text-[11px] px-1.5 py-0.2 rounded-full ${
                    activeTab === tab.key ? 'bg-primary-foreground/20 text-primary-foreground' : 'bg-muted text-muted-foreground'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            ))}
          </div>

          <div className="relative sm:ml-auto w-full sm:w-72">
            <Search className="size-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={isId ? 'Cari judul, kode, atau proyek...' : 'Search title, code, or project...'}
              className="pl-9 h-9 bg-background"
            />
          </div>
        </div>

        {/* Grid */}
        <div className="flex-1 overflow-y-auto p-6">
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {isLoading ? (
              Array.from({ length: 6 }).map((_, i) => <MeetingCardSkeleton key={i} />)
            ) : filteredMeetings.length === 0 ? (
              <EmptyState tab={activeTab} onSchedule={() => router.push('/meetings/create')} />
            ) : (
              filteredMeetings.map((meeting: any) => (
                <MeetingCard
                  key={meeting.id}
                  meeting={meeting}
                  onJoin={() => handleJoin(meeting)}
                  onDetail={() => handleDetail(meeting)}
                  onCopyLink={() => handleCopyLink(meeting)}
                  onShare={() => handleShareWhatsApp(meeting)}
                />
              ))
            )}
          </div>
        </div>
      </div>

      <ScheduleMeetingDialog
        open={isScheduleOpen}
        onOpenChange={(open) => {
          setIsScheduleOpen(open)
          if (!open) setEditingMeeting(null)
        }}
        editMeeting={editingMeeting}
      />

      <MeetingDetailSheet
        meeting={selectedMeeting}
        open={isDetailOpen}
        onOpenChange={setIsDetailOpen}
        onJoin={() => {
          setIsDetailOpen(false)
          if (selectedMeeting) handleJoin(selectedMeeting)
        }}
        onEdit={(m) => {
          setIsDetailOpen(false)
          setEditingMeeting(m)
          setIsScheduleOpen(true)
        }}
      />
    </>
  )
}
