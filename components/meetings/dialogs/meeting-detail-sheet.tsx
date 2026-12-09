'use client'

import { useState } from 'react'
import { createPortal } from 'react-dom'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Separator } from '@/components/ui/separator'
import {
  Calendar,
  Clock,
  Copy,
  Globe,
  Lock,
  Play,
  Share2,
  ShieldCheck,
  Users,
  X,
  AlertCircle,
  CheckCircle2,
  Trash2,
  Ban,
  Check,
  Pencil,
  FolderKanban,
  MessageSquare,
} from 'lucide-react'
import {
  useCancelMeeting,
  useDeleteMeeting,
  useAdmitParticipant,
  useRejectParticipant,
} from '@/hooks/use-meetings'
import { toast } from 'sonner'
import { authClient } from '@/lib/auth/client'

interface MeetingDetailSheetProps {
  meeting: any
  open: boolean
  onOpenChange: (open: boolean) => void
  onJoin: () => void
  onEdit?: (meeting: any) => void
}

function getRoleColor(role: string) {
  if (role === 'HOST') return 'bg-primary/10 text-primary'
  if (role === 'CO_HOST') return 'bg-blue-500/10 text-blue-600'
  if (role === 'GUEST') return 'bg-orange-500/10 text-orange-600'
  return 'bg-muted text-muted-foreground'
}

function getStatusIcon(status: string) {
  if (status === 'ADMITTED' || status === 'JOINED') return <CheckCircle2 className="size-3 text-green-500" />
  if (status === 'WAITING') return <Clock className="size-3 text-yellow-500" />
  if (status === 'REJECTED') return <AlertCircle className="size-3 text-destructive" />
  return null
}

export function MeetingDetailSheet({
  meeting,
  open,
  onOpenChange,
  onJoin,
  onEdit,
}: MeetingDetailSheetProps) {
  const { data: session } = authClient.useSession()
  const [showConfirmCancel, setShowConfirmCancel] = useState(false)
  const [showConfirmDelete, setShowConfirmDelete] = useState(false)

  const { mutate: cancelMeeting, isPending: isCancelling } = useCancelMeeting()
  const { mutate: deleteMeeting, isPending: isDeleting } = useDeleteMeeting()
  const { mutate: admitParticipant } = useAdmitParticipant(meeting?.meeting_code)
  const { mutate: rejectParticipant } = useRejectParticipant(meeting?.meeting_code)

  if (!open || !meeting) return null

  const isHost =
    session?.user?.id === String(meeting.organizer_id) ||
    Number(session?.user?.id) === meeting.organizer_id

  const meetingUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/meet/${meeting.meeting_code}`
      : `/meet/${meeting.meeting_code}`

  const startTime = new Date(meeting.start_time)
  const dateStr = new Date(meeting.date).toLocaleDateString('id-ID', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    timeZone: 'Asia/Jakarta',
  })
  const timeStr = startTime.toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'Asia/Jakarta',
  })

  const isEnded = meeting.status === 'ENDED' || meeting.status === 'CANCELLED'
  const isLive = meeting.status === 'LIVE'
  const hostName = `${meeting.organizer?.firstname || ''} ${meeting.organizer?.lastname || ''}`.trim() || 'Host'

  const handleCopyLink = () => {
    navigator.clipboard.writeText(meetingUrl)
    toast.success('Meeting link copied to clipboard!')
  }

  const handleCopyWhatsApp = () => {
    const text = [
      `*HAI Motion Meetings Invitation*`,
      ``,
      `*Topic:* ${meeting.title}`,
      `*Meeting ID:* ${meeting.meeting_code}`,
      `*Host:* ${hostName}`,
      `*Time:* ${dateStr}, ${timeStr} WIB (${meeting.duration} min)`,
      meeting.agenda ? `*Agenda:* ${meeting.agenda}` : '',
      ``,
      `*Join Meeting:* ${meetingUrl}`,
    ]
      .filter(Boolean)
      .join('\n')

    navigator.clipboard.writeText(text)
    toast.success('WhatsApp invitation copied!')
  }

  const handleCancel = () => {
    cancelMeeting(meeting.id, {
      onSuccess: () => {
        onOpenChange(false)
        setShowConfirmCancel(false)
      },
    })
  }

  const handleDelete = () => {
    deleteMeeting(meeting.id, {
      onSuccess: () => {
        onOpenChange(false)
        setShowConfirmDelete(false)
      },
    })
  }

  const participants = meeting.participants || []
  const invitations = meeting.invitations || []

  const sheetNode = (
    <div className="fixed inset-0 z-[100] flex bg-black/50 backdrop-blur-[1px]" onClick={() => onOpenChange(false)}>
      <div className="flex-1" />
      <div
        className="relative w-full max-w-md bg-background border-l shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-sm">Meeting Details</span>
            {meeting.meeting_code && (
              <Badge variant="outline" className="font-mono text-[11px]">
                {meeting.meeting_code}
              </Badge>
            )}
          </div>
          <div className="flex items-center gap-1">
            {isHost && !isEnded && onEdit && (
              <Button
                variant="ghost"
                size="icon"
                className="size-8"
                onClick={() => onEdit(meeting)}
                title="Edit Meeting"
              >
                <Pencil className="size-4" />
              </Button>
            )}
            <button onClick={() => onOpenChange(false)} className="p-1.5 hover:bg-muted rounded-md transition-colors">
              <X className="size-4" />
            </button>
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-auto">
          <div className="px-5 py-4 space-y-5">
            {/* Status + Title */}
            <div className="space-y-2">
              <div className="flex items-center gap-2 flex-wrap">
                {isLive && (
                  <Badge variant="destructive" className="text-xs">
                    ● Live Now
                  </Badge>
                )}
                {meeting.status === 'SCHEDULED' && (
                  <Badge variant="default" className="text-xs">
                    Scheduled
                  </Badge>
                )}
                {meeting.status === 'ENDED' && (
                  <Badge variant="secondary" className="text-xs">
                    Ended
                  </Badge>
                )}
                {meeting.status === 'CANCELLED' && (
                  <Badge variant="outline" className="text-xs">
                    Cancelled
                  </Badge>
                )}
                {meeting.hasPasscode && (
                  <Badge variant="outline" className="text-xs gap-1">
                    <Lock className="size-3" /> Passcode
                  </Badge>
                )}
              </div>
              <h2 className="text-lg font-bold leading-tight">{meeting.title}</h2>
              {meeting.description && <p className="text-sm text-muted-foreground">{meeting.description}</p>}
              {meeting.agenda && (
                <div className="bg-muted/40 border rounded-lg p-3 text-xs space-y-1">
                  <div className="font-semibold text-foreground">Agenda</div>
                  <p className="text-muted-foreground whitespace-pre-line">{meeting.agenda}</p>
                </div>
              )}
            </div>

            <Separator />

            {/* Details */}
            <div className="space-y-3 text-sm">
              <div className="flex gap-3">
                <Calendar className="size-4 text-muted-foreground shrink-0 mt-0.5" />
                <div>
                  <div className="font-medium">{dateStr}</div>
                  <div className="text-muted-foreground">
                    {timeStr} WIB · {meeting.duration} min
                  </div>
                </div>
              </div>
              <div className="flex gap-3">
                <Users className="size-4 text-muted-foreground shrink-0 mt-0.5" />
                <div>
                  <div className="font-medium">Host</div>
                  <div className="text-muted-foreground">{hostName}</div>
                </div>
              </div>
              {(meeting.project || meeting.task) && (
                <div className="flex gap-3">
                  <FolderKanban className="size-4 text-muted-foreground shrink-0 mt-0.5" />
                  <div>
                    <div className="font-medium">Project Context</div>
                    <div className="text-muted-foreground">
                      {meeting.project?.name}
                      {meeting.task ? ` / ${meeting.task.task}` : ''}
                    </div>
                  </div>
                </div>
              )}
              <div className="flex gap-3">
                {meeting.join_policy === 'INVITED_ONLY' ? (
                  <Lock className="size-4 text-muted-foreground shrink-0 mt-0.5" />
                ) : (
                  <Globe className="size-4 text-muted-foreground shrink-0 mt-0.5" />
                )}
                <div>
                  <div className="font-medium">Access Policy</div>
                  <div className="text-muted-foreground">
                    {meeting.join_policy === 'INVITED_ONLY' ? 'Invited participants only' : 'Anyone with the link'}
                    {meeting.allow_guests === false ? ' · Guests disabled' : ''}
                  </div>
                </div>
              </div>
              {meeting.waiting_room && (
                <div className="flex gap-3">
                  <ShieldCheck className="size-4 text-muted-foreground shrink-0 mt-0.5" />
                  <div>
                    <div className="font-medium">Waiting Room</div>
                    <div className="text-muted-foreground">Enabled — host admits participants</div>
                  </div>
                </div>
              )}
            </div>

            <Separator />

            {/* Shareable Link */}
            <div className="space-y-2">
              <div className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Meeting Link</div>
              <div className="flex items-center gap-2 bg-muted/40 border rounded-lg px-3 py-2">
                <span className="text-xs font-mono truncate flex-1">{meetingUrl}</span>
                <Button size="icon" variant="ghost" className="size-7 shrink-0" onClick={handleCopyLink} title="Copy Link">
                  <Copy className="size-3.5" />
                </Button>
              </div>
              <Button variant="outline" size="sm" className="w-full text-xs" onClick={handleCopyWhatsApp}>
                <MessageSquare className="size-3.5 mr-1.5" /> Copy WhatsApp Invitation
              </Button>
            </div>

            <Separator />

            {/* Participants */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold">Participants ({participants.length})</span>
              </div>
              <div className="space-y-2">
                {participants.map((p: any) => {
                  const name = p.user
                    ? `${p.user.firstname || ''} ${p.user.lastname || ''}`.trim()
                    : p.guest_name || p.guest_email || 'Guest'
                  return (
                    <div key={p.id} className="flex items-center justify-between gap-2 py-1">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Avatar className="size-7 shrink-0">
                          <AvatarImage src={p.user?.avatar || undefined} />
                          <AvatarFallback className="text-[10px]">{name[0] || '?'}</AvatarFallback>
                        </Avatar>
                        <div className="min-w-0">
                          <div className="text-xs font-medium truncate flex items-center gap-1.5">
                            {name}
                            {getStatusIcon(p.status)}
                          </div>
                          <div className="flex items-center gap-1 mt-0.5">
                            <span className={`text-[10px] px-1.5 py-0.5 rounded font-medium ${getRoleColor(p.role)}`}>
                              {p.role}
                            </span>
                            <span className="text-[10px] text-muted-foreground">{p.status}</span>
                          </div>
                        </div>
                      </div>
                      {isHost && p.status === 'WAITING' && (
                        <div className="flex items-center gap-1 shrink-0">
                          <Button
                            size="icon"
                            variant="outline"
                            className="size-7 text-emerald-600"
                            onClick={() => admitParticipant(p.id)}
                            title="Admit"
                          >
                            <Check className="size-3.5" />
                          </Button>
                          <Button
                            size="icon"
                            variant="outline"
                            className="size-7 text-destructive"
                            onClick={() => rejectParticipant(p.id)}
                            title="Reject"
                          >
                            <X className="size-3.5" />
                          </Button>
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>

              {invitations.length > 0 && (
                <div className="pt-2 space-y-1.5">
                  <div className="text-xs font-medium text-muted-foreground">
                    External Email Invitations ({invitations.length})
                  </div>
                  {invitations.map((inv: any) => (
                    <div key={inv.id} className="flex items-center justify-between text-xs bg-muted/30 rounded px-2.5 py-1.5">
                      <span className="truncate">{inv.name ? `${inv.name} (${inv.email})` : inv.email}</span>
                      <Badge variant="outline" className="text-[10px]">
                        {inv.status}
                      </Badge>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="p-4 border-t bg-muted/20 space-y-2">
          {!isEnded && (
            <Button className="w-full" variant={isLive ? 'destructive' : 'default'} onClick={onJoin}>
              <Play className="size-4 mr-2" />
              {isLive ? 'Join Live Meeting' : 'Start / Join Meeting'}
            </Button>
          )}

          {isHost && (
            <div className="grid grid-cols-2 gap-2">
              {!isEnded && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setShowConfirmCancel(true)}
                  disabled={isCancelling}
                >
                  <Ban className="size-3.5 mr-1.5" /> Cancel
                </Button>
              )}
              <Button
                variant="outline"
                size="sm"
                className="text-destructive hover:text-destructive"
                onClick={() => setShowConfirmDelete(true)}
                disabled={isDeleting}
              >
                <Trash2 className="size-3.5 mr-1.5" /> Delete
              </Button>
            </div>
          )}

          {showConfirmCancel && (
            <div className="p-3 rounded-lg border border-destructive/30 bg-destructive/5 space-y-2 text-xs">
              <p className="font-medium">Cancel this meeting? Participants will be notified.</p>
              <div className="flex gap-2 justify-end">
                <Button size="sm" variant="ghost" onClick={() => setShowConfirmCancel(false)}>
                  Keep
                </Button>
                <Button size="sm" variant="destructive" onClick={handleCancel} disabled={isCancelling}>
                  Confirm Cancel
                </Button>
              </div>
            </div>
          )}

          {showConfirmDelete && (
            <div className="p-3 rounded-lg border border-destructive/30 bg-destructive/5 space-y-2 text-xs">
              <p className="font-medium">Permanently delete this meeting?</p>
              <div className="flex gap-2 justify-end">
                <Button size="sm" variant="ghost" onClick={() => setShowConfirmDelete(false)}>
                  Keep
                </Button>
                <Button size="sm" variant="destructive" onClick={handleDelete} disabled={isDeleting}>
                  Confirm Delete
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )

  return typeof document !== 'undefined' ? createPortal(sheetNode, document.body) : sheetNode
}
