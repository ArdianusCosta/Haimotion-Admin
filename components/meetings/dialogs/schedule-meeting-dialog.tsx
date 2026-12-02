'use client'

import { useState, useEffect, useMemo } from 'react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Switch } from '@/components/ui/switch'
import { Separator } from '@/components/ui/separator'
import { useLanguage } from '@/components/language-provider'
import { useCreateMeeting, useUpdateMeeting, useMeetingFormData } from '@/hooks/use-meetings'
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar'
import { Check, Globe, Lock, Clock, Users } from 'lucide-react'
import { toast } from 'sonner'

export function ScheduleMeetingDialog({
  open,
  onOpenChange,
  defaultValues = {},
  editMeeting = null,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  defaultValues?: {
    projectId?: number
    taskId?: number
    moduleFlowId?: number
  }
  editMeeting?: any | null
}) {
  const { t } = useLanguage()
  const { mutate: createMeeting, isPending: isCreating } = useCreateMeeting()
  const { mutate: updateMeeting, isPending: isUpdating } = useUpdateMeeting()
  const { data: formData, isLoading } = useMeetingFormData()

  const isEditing = Boolean(editMeeting?.id)
  const isPending = isCreating || isUpdating

  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [agenda, setAgenda] = useState('')
  const [date, setDate] = useState('')
  const [startTime, setStartTime] = useState('09:00')
  const [duration, setDuration] = useState('60')
  const [selectedParticipants, setSelectedParticipants] = useState<number[]>([])
  const [joinPolicy, setJoinPolicy] = useState<'ANYONE_WITH_LINK' | 'INVITED_ONLY'>('ANYONE_WITH_LINK')
  const [waitingRoom, setWaitingRoom] = useState(false)
  const [passcode, setPasscode] = useState('')
  const [showPasscode, setShowPasscode] = useState(false)
  const [allowGuests, setAllowGuests] = useState(true)
  const [allowScreenSharing, setAllowScreenSharing] = useState(true)
  const [allowChat, setAllowChat] = useState(true)
  const [projectId, setProjectId] = useState<number | undefined>(defaultValues.projectId)
  const [taskId, setTaskId] = useState<number | undefined>(defaultValues.taskId)

  useEffect(() => {
    if (!open) return
    if (editMeeting) {
      setTitle(editMeeting.title || '')
      setDescription(editMeeting.description || '')
      setAgenda(editMeeting.agenda || '')
      const dt = new Date(editMeeting.start_time || editMeeting.date)
      setDate(dt.toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' }))
      setStartTime(
        dt.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' })
      )
      setDuration(String(editMeeting.duration || 60))
      setJoinPolicy(editMeeting.join_policy === 'INVITED_ONLY' ? 'INVITED_ONLY' : 'ANYONE_WITH_LINK')
      setWaitingRoom(Boolean(editMeeting.waiting_room))
      setShowPasscode(Boolean(editMeeting.hasPasscode))
      setPasscode('')
      setAllowGuests(editMeeting.allow_guests ?? true)
      setAllowScreenSharing(editMeeting.allow_screen_sharing ?? true)
      setAllowChat(editMeeting.allow_chat ?? true)
      setProjectId(editMeeting.project_id ?? undefined)
      setTaskId(editMeeting.task_id ?? undefined)
      setSelectedParticipants(
        (editMeeting.participants || [])
          .map((p: any) => p.user_id)
          .filter((id: any) => typeof id === 'number')
      )
    } else {
      setTitle('')
      setDescription('')
      setAgenda('')
      setDate(new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' }))
      setStartTime('09:00')
      setDuration('60')
      setSelectedParticipants([])
      setJoinPolicy('ANYONE_WITH_LINK')
      setWaitingRoom(false)
      setPasscode('')
      setShowPasscode(false)
      setAllowGuests(true)
      setAllowScreenSharing(true)
      setAllowChat(true)
      setProjectId(defaultValues.projectId)
      setTaskId(defaultValues.taskId)
    }
  }, [open, editMeeting, defaultValues.projectId, defaultValues.taskId])

  const filteredTasks = useMemo(() => {
    const allTasks = formData?.tasks || []
    if (!projectId) return allTasks
    return allTasks.filter((tk: any) => tk.project_id === projectId)
  }, [formData?.tasks, projectId])

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!title.trim()) {
      toast.error('Title is required')
      return
    }
    const isoWithTz = `${date}T${startTime}:00+07:00`
    const parsed = new Date(isoWithTz)
    if (isNaN(parsed.getTime())) {
      toast.error('Invalid date or time')
      return
    }

    if (isEditing && editMeeting) {
      updateMeeting(
        {
          id: editMeeting.id,
          data: {
            title: title.trim(),
            description: description.trim() || undefined,
            agenda: agenda.trim() || undefined,
            isoDateTime: parsed.toISOString(),
            duration: parseInt(duration, 10),
            joinPolicy,
            waitingRoom,
            passcode: showPasscode ? (passcode.trim() || undefined) : null,
            allowGuests,
            allowScreenSharing,
            allowChat,
            projectId: projectId ?? null,
            taskId: taskId ?? null,
          },
        },
        { onSuccess: () => onOpenChange(false) }
      )
      return
    }

    createMeeting(
      {
        title: title.trim(),
        description: description.trim() || undefined,
        agenda: agenda.trim() || undefined,
        isoDateTime: parsed.toISOString(),
        duration: parseInt(duration, 10),
        timezone: 'Asia/Jakarta',
        participants: selectedParticipants,
        joinPolicy,
        waitingRoom,
        passcode: showPasscode && passcode.trim() ? passcode.trim() : undefined,
        allowGuests,
        allowScreenSharing,
        allowChat,
        projectId,
        taskId,
      },
      {
        onSuccess: () => onOpenChange(false),
      }
    )
  }

  const toggleParticipant = (id: number) => {
    const numId = Number(id)
    setSelectedParticipants((prev) =>
      prev.includes(numId) ? prev.filter((pId) => pId !== numId) : [...prev, numId]
    )
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[580px] max-h-[90vh] flex flex-col p-0 gap-0">
        <DialogHeader className="px-6 pt-6 pb-4 border-b">
          <DialogTitle className="text-lg font-semibold">
            {isEditing ? 'Edit Meeting' : t('Schedule Meeting')}
          </DialogTitle>
          <DialogDescription className="text-sm text-muted-foreground">
            {isEditing
              ? 'Update meeting details, schedule, or security settings.'
              : 'Create a new meeting and invite participants (Asia/Jakarta WIB).'}
          </DialogDescription>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto min-h-0">
          <form id="meeting-dialog-form" onSubmit={handleSubmit} className="px-6 py-4 space-y-5">
            <div className="space-y-2">
              <Label htmlFor="dlg-mtg-title">
                {t('Title')} <span className="text-destructive">*</span>
              </Label>
              <Input
                id="dlg-mtg-title"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="E.g., Weekly Sync"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="dlg-mtg-description">{t('Description')}</Label>
              <Textarea
                id="dlg-mtg-description"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Optional overview..."
                rows={2}
                className="resize-none"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="dlg-mtg-agenda">Agenda</Label>
              <Textarea
                id="dlg-mtg-agenda"
                value={agenda}
                onChange={(e) => setAgenda(e.target.value)}
                placeholder="Optional agenda points..."
                rows={2}
                className="resize-none"
              />
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-2">
                <Label htmlFor="dlg-mtg-date">
                  {t('Date')} <span className="text-destructive">*</span>
                </Label>
                <Input id="dlg-mtg-date" type="date" required value={date} onChange={(e) => setDate(e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="dlg-mtg-time">
                  {t('Start Time')} <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="dlg-mtg-time"
                  type="time"
                  required
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="dlg-mtg-duration">
                  <span className="flex items-center gap-1">
                    <Clock className="size-3" />
                    {t('Duration')}
                  </span>
                </Label>
                <select
                  id="dlg-mtg-duration"
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs focus:outline-none focus:ring-2 focus:ring-ring"
                  value={duration}
                  onChange={(e) => setDuration(e.target.value)}
                >
                  <option value="15">15 min</option>
                  <option value="30">30 min</option>
                  <option value="45">45 min</option>
                  <option value="60">60 min</option>
                  <option value="90">90 min</option>
                  <option value="120">2 hours</option>
                  <option value="180">3 hours</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label>{t('Project')}</Label>
                <select
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
                  value={projectId?.toString() || ''}
                  onChange={(e) => {
                    const next = e.target.value ? parseInt(e.target.value, 10) : undefined
                    setProjectId(next)
                    setTaskId(undefined)
                  }}
                >
                  <option value="">{t('None')}</option>
                  {(formData?.projects || []).map((p: any) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-2">
                <Label>{t('Task')}</Label>
                <select
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
                  value={taskId?.toString() || ''}
                  onChange={(e) => setTaskId(e.target.value ? parseInt(e.target.value, 10) : undefined)}
                >
                  <option value="">{t('None')}</option>
                  {filteredTasks.map((tk: any) => (
                    <option key={tk.id} value={tk.id}>
                      {tk.task}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <Separator />

            <div className="space-y-4">
              <h3 className="text-sm font-medium text-foreground">Meeting Security</h3>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setJoinPolicy('ANYONE_WITH_LINK')}
                  className={`flex items-center gap-2 p-3 rounded-lg border text-sm transition-colors text-left ${
                    joinPolicy === 'ANYONE_WITH_LINK'
                      ? 'border-primary bg-primary/5 text-primary'
                      : 'border-input hover:bg-muted/50'
                  }`}
                >
                  <Globe className="size-4 shrink-0" />
                  <div>
                    <div className="font-medium">Anyone with link</div>
                    <div className="text-xs text-muted-foreground">No login needed</div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setJoinPolicy('INVITED_ONLY')}
                  className={`flex items-center gap-2 p-3 rounded-lg border text-sm transition-colors text-left ${
                    joinPolicy === 'INVITED_ONLY'
                      ? 'border-primary bg-primary/5 text-primary'
                      : 'border-input hover:bg-muted/50'
                  }`}
                >
                  <Lock className="size-4 shrink-0" />
                  <div>
                    <div className="font-medium">Invited only</div>
                    <div className="text-xs text-muted-foreground">Invited users only</div>
                  </div>
                </button>
              </div>

              <div className="flex items-center justify-between">
                <div>
                  <div className="text-sm font-medium">Waiting Room</div>
                  <div className="text-xs text-muted-foreground">Host admits participants</div>
                </div>
                <Switch checked={waitingRoom} onCheckedChange={setWaitingRoom} />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-sm font-medium">Passcode</div>
                    <div className="text-xs text-muted-foreground">
                      {isEditing && editMeeting?.hasPasscode ? 'Leave blank to keep current passcode' : 'Require passcode to join'}
                    </div>
                  </div>
                  <Switch checked={showPasscode} onCheckedChange={setShowPasscode} />
                </div>
                {showPasscode && (
                  <Input
                    value={passcode}
                    onChange={(e) => setPasscode(e.target.value)}
                    placeholder={isEditing && editMeeting?.hasPasscode ? 'Enter new passcode...' : 'Enter passcode...'}
                  />
                )}
              </div>

              <div className="grid grid-cols-3 gap-2 pt-2 border-t text-xs">
                <label className="flex items-center justify-between gap-2 p-2 rounded border">
                  <span>Guests</span>
                  <Switch checked={allowGuests} onCheckedChange={setAllowGuests} />
                </label>
                <label className="flex items-center justify-between gap-2 p-2 rounded border">
                  <span>Screen Share</span>
                  <Switch checked={allowScreenSharing} onCheckedChange={setAllowScreenSharing} />
                </label>
                <label className="flex items-center justify-between gap-2 p-2 rounded border">
                  <span>Chat</span>
                  <Switch checked={allowChat} onCheckedChange={setAllowChat} />
                </label>
              </div>
            </div>

            {!isEditing && (
              <>
                <Separator />
                <div className="space-y-2">
                  <Label className="flex items-center gap-1.5">
                    <Users className="size-4" />
                    Invite Internal Participants ({selectedParticipants.length})
                  </Label>
                  <div className="border rounded-lg max-h-44 overflow-y-auto divide-y">
                    {isLoading ? (
                      <div className="p-4 text-center text-xs text-muted-foreground">Loading...</div>
                    ) : (
                      (formData?.users || []).map((user: any) => {
                        const uid = Number(user.id)
                        const isSelected = selectedParticipants.includes(uid)
                        return (
                          <div
                            key={user.id}
                            className={`flex items-center justify-between px-3 py-2 cursor-pointer hover:bg-muted/50 ${
                              isSelected ? 'bg-primary/5' : ''
                            }`}
                            onClick={() => toggleParticipant(uid)}
                          >
                            <div className="flex items-center gap-2.5">
                              <Avatar className="size-7">
                                <AvatarImage src={user.avatar} />
                                <AvatarFallback className="text-[10px]">
                                  {(user.firstname || '?')[0]}
                                </AvatarFallback>
                              </Avatar>
                              <div>
                                <div className="text-xs font-medium">
                                  {user.firstname} {user.lastname}
                                </div>
                                <div className="text-[11px] text-muted-foreground">{user.email}</div>
                              </div>
                            </div>
                            {isSelected && <Check className="size-4 text-primary" />}
                          </div>
                        )
                      })
                    )}
                  </div>
                </div>
              </>
            )}
          </form>
        </div>

        <div className="flex items-center justify-end gap-2 px-6 py-4 border-t bg-muted/30">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={isPending}>
            {t('Cancel')}
          </Button>
          <Button type="submit" form="meeting-dialog-form" disabled={isPending}>
            {isPending ? 'Saving...' : isEditing ? 'Save Changes' : t('Schedule Meeting')}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
