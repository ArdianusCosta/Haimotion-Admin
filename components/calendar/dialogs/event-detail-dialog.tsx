import React from 'react'
import { useRouter } from 'next/navigation'
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription
} from '@/components/ui/sheet'
import { Button } from '@/components/ui/button'
import {
  Calendar,
  Clock,
  ExternalLink,
  CheckSquare,
  FolderKanban,
  Video,
  PhoneCall,
  Palmtree,
  CalendarDays,
  FileText
} from 'lucide-react'

export function cleanHtmlText(text?: string | null): string {
  if (!text) return ''
  let result = text
  for (let i = 0; i < 4; i++) {
    const prev = result
    result = result
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/&apos;/g, "'")
      .replace(/&#x2019;|&#8217;|&rsquo;|&#2019;/gi, "'")
      .replace(/&#x2018;|&#8216;|&lsquo;|&#2018;/gi, "'")
      .replace(/&#x201C;|&#8220;|&ldquo;|&#201C;/gi, '"')
      .replace(/&#x201D;|&#8221;|&rdquo;|&#201D;/gi, '"')
      .replace(/&mdash;|&#8212;|&#x2014;|&#2014;/gi, ' — ')
      .replace(/&ndash;|&#8211;|&#x2013;|&#2013;/gi, ' – ')
      .replace(/&hellip;|&#8230;|&#x2026;|&#2026;/gi, '...')
      .replace(/&nbsp;|&#160;|&#xa0;/gi, ' ')
      .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => {
        try {
          return String.fromCharCode(parseInt(hex, 16))
        } catch {
          return ''
        }
      })
      .replace(/&#(\d+);/g, (_, dec) => {
        try {
          const code = parseInt(dec, 10)
          if (code === 2019 || code === 8217) return "'"
          if (code === 2018 || code === 8216) return "'"
          if (code === 2014 || code === 8212) return ' — '
          if (code === 2013 || code === 8211) return ' – '
          return String.fromCharCode(code)
        } catch {
          return ''
        }
      })
    if (result === prev) break
  }
  return result
    .replace(/<[^>]*>?/gm, ' ')
    .replace(/&[a-zA-Z0-9#x]+;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

type EventDetailDialogProps = {
  isOpen: boolean
  onOpenChange: (open: boolean) => void
  event: any | null
}

export function EventDetailDialog({
  isOpen,
  onOpenChange,
  event
}: EventDetailDialogProps) {
  const router = useRouter()

  if (!event) return null

  const source = event.source || 'calendar'
  const startDate = new Date(event.start_event)
  const endDate = new Date(event.end_event)
  const isSameDay = startDate.toDateString() === endDate.toDateString()

  const formatTime = (d: Date) =>
    d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })

  const formatDate = (d: Date) =>
    d.toLocaleDateString('id-ID', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    })

  const getSourceConfig = () => {
    switch (source) {
      case 'task':
        return {
          label: 'Task',
          icon: <CheckSquare className="size-4 text-indigo-400" />,
          badgeColor: 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border-indigo-500/30',
          moduleName: 'Tasks',
          actionText: 'Buka di Modul Tasks',
          actionRoute: '/tasks',
          secondaryText: 'Lihat di Kanban',
          secondaryRoute: '/kanban'
        }
      case 'project':
        return {
          label: 'Project Timeline',
          icon: <FolderKanban className="size-4 text-emerald-400" />,
          badgeColor: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30',
          moduleName: 'Project Management',
          actionText: 'Buka Detail Project',
          actionRoute: event.original_id ? `/project/${event.original_id}` : '/project'
        }
      case 'meeting':
        return {
          label: 'Meeting',
          icon: <Video className="size-4 text-cyan-400" />,
          badgeColor: 'bg-cyan-500/10 text-cyan-600 dark:text-cyan-400 border-cyan-500/30',
          moduleName: 'Meetings',
          actionText: 'Buka Jadwal Meetings',
          actionRoute: '/meetings'
        }
      case 'crm':
        return {
          label: 'CRM Follow-up',
          icon: <PhoneCall className="size-4 text-rose-400" />,
          badgeColor: 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/30',
          moduleName: 'CRM',
          actionText: 'Buka Modul CRM',
          actionRoute: '/crm/follow-ups'
        }
      case 'leave':
        return {
          label: 'HR Leave',
          icon: <Palmtree className="size-4 text-amber-400" />,
          badgeColor: 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/30',
          moduleName: 'HR Management',
          actionText: 'Buka HR Leaves',
          actionRoute: '/hr/attendance'
        }
      default:
        return {
          label: 'Calendar Event',
          icon: <CalendarDays className="size-4 text-primary" />,
          badgeColor: 'bg-primary/10 text-primary border-primary/30',
          moduleName: 'Calendar',
          actionText: null,
          actionRoute: null
        }
    }
  }

  const config = getSourceConfig()
  const cleanedDesc = cleanHtmlText(event.description)

  const handleNavigate = (route: string) => {
    onOpenChange(false)
    router.push(route)
  }

  return (
    <Sheet open={isOpen} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="w-full sm:max-w-[540px] p-0 overflow-hidden flex flex-col border-l border-border/60 bg-background/95 backdrop-blur-xl shadow-2xl z-[101]"
      >
        {/* Header Section */}
        <div className="p-6 pb-4 bg-muted/20 border-b border-border/50 shrink-0">
          <SheetHeader className="gap-2.5">
            <div className="flex items-center justify-between pr-6">
              <span
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border ${config.badgeColor}`}
              >
                {config.icon}
                {config.label}
              </span>
              {event.original_id && (
                <span className="text-xs text-muted-foreground font-mono bg-muted/40 px-2 py-0.5 rounded border border-border/40">
                  ID: #{event.original_id}
                </span>
              )}
            </div>
            <SheetTitle className="text-xl font-bold tracking-tight text-foreground text-left mt-1 leading-snug break-words">
              {event.title}
            </SheetTitle>
            <SheetDescription className="text-xs text-muted-foreground text-left">
              Item ini disinkronkan langsung dari modul <span className="font-medium text-foreground">{config.moduleName}</span>.
            </SheetDescription>
          </SheetHeader>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-4 custom-scrollbar">
          {/* Time & Date Card */}
          <div className="rounded-xl border border-border/60 bg-card/60 backdrop-blur-sm p-4 flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between shadow-sm">
            <div className="flex items-center gap-3">
              <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary border border-primary/20">
                <Calendar className="size-5" />
              </div>
              <div className="flex flex-col">
                <span className="text-xs font-medium text-muted-foreground">Tanggal</span>
                <span className="text-sm font-semibold text-foreground">
                  {isSameDay
                    ? formatDate(startDate)
                    : `${startDate.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' })} - ${formatDate(endDate)}`}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-muted text-muted-foreground border border-border/50">
                <Clock className="size-5" />
              </div>
              <div className="flex flex-col">
                <span className="text-xs font-medium text-muted-foreground">Waktu</span>
                <span className="text-sm font-semibold text-foreground">
                  {formatTime(startDate)} - {formatTime(endDate)}
                </span>
              </div>
            </div>
          </div>

          {/* Description Section */}
          <div className="rounded-xl border border-border/60 bg-card/60 backdrop-blur-sm p-4 flex flex-col gap-2.5 shadow-sm">
            <div className="flex items-center gap-2 text-xs font-bold text-muted-foreground uppercase tracking-wider">
              <FileText className="size-3.5 text-primary" />
              Deskripsi & Catatan
            </div>
            {cleanedDesc ? (
              <div className="rounded-lg bg-background/60 border border-border/40 p-3 max-h-[360px] overflow-y-auto overflow-x-hidden custom-scrollbar">
                <p className="text-sm text-foreground/90 leading-relaxed whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
                  {cleanedDesc}
                </p>
              </div>
            ) : (
              <p className="text-xs italic text-muted-foreground py-2">
                Tidak ada deskripsi tambahan untuk item ini.
              </p>
            )}
          </div>

          {/* Module Synchronization Info Box */}
          <div className="rounded-xl border border-primary/20 bg-primary/5 p-3.5 text-xs text-muted-foreground flex items-start gap-3">
            <span className="text-primary text-base">ℹ️</span>
            <div className="space-y-1">
              <p className="font-semibold text-foreground">
                Dikelola di Modul {config.moduleName}
              </p>
              <p className="text-[11px] text-muted-foreground leading-relaxed">
                Perubahan status, deadline, anggota tim, dan detail item ini diatur langsung melalui modul asalnya agar tetap sinkron ke seluruh sistem.
              </p>
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="p-4 bg-background/90 border-t border-border/50 flex flex-col sm:flex-row items-center justify-between gap-2 shrink-0">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            className="w-full sm:w-auto"
          >
            Tutup
          </Button>

          <div className="flex flex-col sm:flex-row items-center gap-2 w-full sm:w-auto">
            {config.secondaryRoute && (
              <Button
                type="button"
                variant="secondary"
                onClick={() => handleNavigate(config.secondaryRoute!)}
                className="w-full sm:w-auto"
              >
                {config.secondaryText}
              </Button>
            )}

            {config.actionRoute && (
              <Button
                type="button"
                onClick={() => handleNavigate(config.actionRoute!)}
                className="w-full sm:w-auto flex items-center justify-center gap-2 bg-primary hover:bg-primary/90 text-primary-foreground font-semibold shadow-sm"
              >
                <ExternalLink className="size-4" />
                {config.actionText}
              </Button>
            )}
          </div>
        </div>
      </SheetContent>
    </Sheet>
  )
}
