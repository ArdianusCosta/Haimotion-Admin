'use client'

import { useState, useMemo } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Switch } from '@/components/ui/switch'
import { Separator } from '@/components/ui/separator'
import { Badge } from '@/components/ui/badge'
import { useLanguage } from '@/components/language-provider'
import { useCreateMeeting, useMeetingFormData } from '@/hooks/use-meetings'
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar'
import {
  Check,
  Globe,
  Lock,
  Clock,
  Users,
  ArrowLeft,
  Search,
  UserPlus,
  X,
  Copy,
  Share2,
  CheckCircle2,
  Video,
  ShieldCheck,
  Mail,
} from 'lucide-react'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { toast } from 'sonner'

interface ExternalGuest {
  email: string
  name?: string
}

export function CreateMeetingPage({ onBack }: { onBack: () => void }) {
  const { t } = useLanguage()
  const { mutate: createMeeting, isPending } = useCreateMeeting()
  const { data: formData, isLoading } = useMeetingFormData()

  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [agenda, setAgenda] = useState('')
  const [date, setDate] = useState(() => {
    const now = new Date()
    return now.toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' })
  })
  const [startTime, setStartTime] = useState('09:00')
  const [duration, setDuration] = useState('60')

  const [projectId, setProjectId] = useState<number | undefined>()
  const [taskId, setTaskId] = useState<number | undefined>()

  // Security & policies
  const [joinPolicy, setJoinPolicy] = useState<'ANYONE_WITH_LINK' | 'INVITED_ONLY'>('ANYONE_WITH_LINK')
  const [waitingRoom, setWaitingRoom] = useState(false)
  const [showPasscode, setShowPasscode] = useState(false)
  const [passcode, setPasscode] = useState('')
  const [allowGuests, setAllowGuests] = useState(true)
  const [allowScreenSharing, setAllowScreenSharing] = useState(true)
  const [allowChat, setAllowChat] = useState(true)
  const [allowCamera, setAllowCamera] = useState(true)
  const [allowMicrophone, setAllowMicrophone] = useState(true)

  // Participants
  const [userSearch, setUserSearch] = useState('')
  const [selectedParticipants, setSelectedParticipants] = useState<number[]>([])
  const [guestEmailInput, setGuestEmailInput] = useState('')
  const [guestNameInput, setGuestNameInput] = useState('')
  const [externalGuests, setExternalGuests] = useState<ExternalGuest[]>([])

  // Created state
  const [createdMeeting, setCreatedMeeting] = useState<any>(null)

  const filteredTasks = useMemo(() => {
    const allTasks = formData?.tasks || []
    if (!projectId) return allTasks
    return allTasks.filter((tk: any) => tk.project_id === projectId)
  }, [formData?.tasks, projectId])

  const filteredUsers = useMemo(() => {
    const allUsers = formData?.users || []
    if (!userSearch.trim()) return allUsers
    const q = userSearch.toLowerCase()
    return allUsers.filter((u: any) => {
      const fullName = `${u.firstname || ''} ${u.lastname || ''} ${u.name || ''}`.toLowerCase()
      return fullName.includes(q) || (u.email || '').toLowerCase().includes(q)
    })
  }, [formData?.users, userSearch])

  const selectedUsersList = useMemo(() => {
    const allUsers = formData?.users || []
    return allUsers.filter((u: any) => selectedParticipants.includes(Number(u.id)))
  }, [formData?.users, selectedParticipants])

  const toggleParticipant = (id: number) => {
    const numId = Number(id)
    setSelectedParticipants((prev) =>
      prev.includes(numId) ? prev.filter((pId) => pId !== numId) : [...prev, numId]
    )
  }

  const handleAddExternalGuest = () => {
    const email = guestEmailInput.trim().toLowerCase()
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      toast.error('Please enter a valid email address')
      return
    }
    if (externalGuests.some((g) => g.email === email)) {
      toast.error('This email is already invited')
      return
    }
    setExternalGuests((prev) => [
      ...prev,
      { email, name: guestNameInput.trim() || undefined },
    ])
    setGuestEmailInput('')
    setGuestNameInput('')
  }

  const handleRemoveExternalGuest = (email: string) => {
    setExternalGuests((prev) => prev.filter((g) => g.email !== email))
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!title.trim()) {
      toast.error('Meeting title is required')
      return
    }
    if (!date || !startTime) {
      toast.error('Date and start time are required')
      return
    }
    // Construct Asia/Jakarta (+07:00) ISO timestamp
    const isoWithTz = `${date}T${startTime}:00+07:00`
    const parsed = new Date(isoWithTz)
    if (isNaN(parsed.getTime())) {
      toast.error('Invalid date or time')
      return
    }
    if (showPasscode && !passcode.trim()) {
      toast.error('Please enter a meeting passcode or disable passcode protection')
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
        externalGuests,
        joinPolicy,
        waitingRoom,
        passcode: showPasscode && passcode.trim() ? passcode.trim() : undefined,
        allowGuests: joinPolicy === 'INVITED_ONLY' ? allowGuests : allowGuests,
        allowScreenSharing,
        allowChat,
        allowCamera,
        allowMicrophone,
        projectId,
        taskId,
      },
      {
        onSuccess: (data) => {
          setCreatedMeeting(data)
        },
      }
    )
  }

  if (createdMeeting) {
    const meetingUrl =
      typeof window !== 'undefined'
        ? `${window.location.origin}/meet/${createdMeeting.meeting_code}`
        : `/meet/${createdMeeting.meeting_code}`

    const whatsappText = [
      `*HAI Motion Meetings Invitation*`,
      ``,
      `*Topic:* ${createdMeeting.title}`,
      `*Meeting ID:* ${createdMeeting.meeting_code}`,
      `*Time:* ${date} ${startTime} WIB (${duration} min)`,
      agenda ? `*Agenda:* ${agenda}` : '',
      ``,
      `*Join Meeting:* ${meetingUrl}`,
      showPasscode && passcode ? `*Passcode:* ${passcode}` : '',
    ]
      .filter(Boolean)
      .join('\n')

    return (
      <div className="flex flex-col h-full bg-background w-full py-10 px-4 sm:px-6 lg:px-8 items-center justify-center">
        <div className="max-w-lg w-full bg-card border rounded-2xl p-8 shadow-lg space-y-6 text-center">
          <div className="size-14 rounded-full bg-emerald-500/10 text-emerald-500 flex items-center justify-center mx-auto">
            <CheckCircle2 className="size-7" />
          </div>
          <div className="space-y-1.5">
            <h2 className="text-2xl font-bold">Meeting Scheduled!</h2>
            <p className="text-sm text-muted-foreground">
              {createdMeeting.title} is ready. Share the link or meeting ID with participants.
            </p>
          </div>

          <div className="bg-muted/40 border rounded-xl p-4 text-left space-y-2.5 text-sm">
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Meeting ID</span>
              <span className="font-mono font-semibold">{createdMeeting.meeting_code}</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-muted-foreground shrink-0">Meeting URL</span>
              <span className="font-mono text-xs truncate text-primary">{meetingUrl}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Schedule</span>
              <span>{date} · {startTime} WIB ({duration} min)</span>
            </div>
          </div>

          {createdMeeting.externalInviteLinks?.length > 0 && (
            <div className="text-left space-y-2">
              <div className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
                External Guest Invite Links
              </div>
              <div className="space-y-1.5 max-h-32 overflow-y-auto">
                {createdMeeting.externalInviteLinks.map((inv: any) => (
                  <div key={inv.email} className="flex items-center justify-between gap-2 bg-muted/30 rounded-lg px-3 py-2 text-xs">
                    <span className="truncate">{inv.email}</span>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-7 px-2"
                      onClick={() => {
                        navigator.clipboard.writeText(inv.joinUrl)
                        toast.success(`Copied invite link for ${inv.email}`)
                      }}
                    >
                      <Copy className="size-3.5 mr-1" /> Copy
                    </Button>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
            <Button
              variant="outline"
              onClick={() => {
                navigator.clipboard.writeText(meetingUrl)
                toast.success('Meeting link copied!')
              }}
            >
              <Copy className="size-4 mr-2" /> Copy Link
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                navigator.clipboard.writeText(whatsappText)
                toast.success('WhatsApp invitation copied!')
              }}
            >
              <Share2 className="size-4 mr-2" /> Copy Invitation
            </Button>
          </div>

          <div className="flex items-center justify-between gap-3 pt-2 border-t">
            <Button variant="ghost" onClick={onBack}>
              Back to Meetings
            </Button>
            <Button onClick={() => window.open(`/meet/${createdMeeting.meeting_code}`, '_blank')}>
              <Video className="size-4 mr-2" /> Open Meeting Room
            </Button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-col h-full bg-background relative w-full py-6 px-4 sm:px-6 lg:px-8 overflow-y-auto">
      {/* Header */}
      <div className="flex items-center gap-4 mb-6">
        <Button variant="ghost" size="icon" onClick={onBack} className="rounded-full size-10 shrink-0">
          <ArrowLeft className="size-5" />
        </Button>
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{t('Schedule Meeting')}</h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Schedule a video conference, configure security policies, and invite internal or external participants.
          </p>
        </div>
      </div>

      <div className="bg-card border rounded-xl overflow-hidden shadow-sm">
        <form id="meeting-form" onSubmit={handleSubmit} className="p-6 md:p-8 space-y-8">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            {/* Left Column: Basic Info, Schedule, Project Context */}
            <div className="space-y-6">
              <div className="space-y-4">
                <h3 className="text-base font-semibold">Basic Information</h3>
                <div className="space-y-2">
                  <Label htmlFor="mtg-title">
                    {t('Title')} <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    id="mtg-title"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="E.g., Weekly Team Sync"
                    className="h-10"
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="mtg-description">{t('Description')}</Label>
                  <Textarea
                    id="mtg-description"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Meeting overview or context..."
                    rows={2}
                    className="resize-none"
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="mtg-agenda">Meeting Agenda <span className="text-xs text-muted-foreground font-normal">(Optional)</span></Label>
                  <Textarea
                    id="mtg-agenda"
                    value={agenda}
                    onChange={(e) => setAgenda(e.target.value)}
                    placeholder="1. Sprint review&#10;2. Blockers & next steps"
                    rows={3}
                    className="resize-none"
                  />
                </div>
              </div>

              <Separator />

              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-semibold">Schedule</h3>
                  <Badge variant="secondary" className="text-xs font-normal">
                    Timezone: Asia/Jakarta (WIB)
                  </Badge>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="mtg-date">
                      {t('Date')} <span className="text-destructive">*</span>
                    </Label>
                    <Input
                      id="mtg-date"
                      type="date"
                      required
                      value={date}
                      onChange={(e) => setDate(e.target.value)}
                      className="h-10"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="mtg-time">
                      {t('Start Time')} <span className="text-destructive">*</span>
                    </Label>
                    <Input
                      id="mtg-time"
                      type="time"
                      required
                      value={startTime}
                      onChange={(e) => setStartTime(e.target.value)}
                      className="h-10"
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="mtg-duration">
                    <span className="flex items-center gap-1.5">
                      <Clock className="size-4 text-muted-foreground" />
                      {t('Duration')}
                    </span>
                  </Label>
                  <Select value={duration} onValueChange={(val) => val && setDuration(val)}>
                    <SelectTrigger className="w-full bg-background" id="mtg-duration">
                      <SelectValue placeholder="Duration" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="15">15 minutes</SelectItem>
                      <SelectItem value="30">30 minutes</SelectItem>
                      <SelectItem value="45">45 minutes</SelectItem>
                      <SelectItem value="60">60 minutes</SelectItem>
                      <SelectItem value="90">90 minutes</SelectItem>
                      <SelectItem value="120">2 hours</SelectItem>
                      <SelectItem value="180">3 hours</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <Separator />

              <div className="space-y-4">
                <h3 className="text-base font-semibold">
                  Project Context <span className="text-xs text-muted-foreground font-normal ml-1">(Optional)</span>
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label className="text-sm">{t('Project')}</Label>
                    <Select
                      value={projectId?.toString() || 'none'}
                      onValueChange={(val) => {
                        const nextPid = !val || val === 'none' ? undefined : parseInt(val, 10)
                        setProjectId(nextPid)
                        setTaskId(undefined)
                      }}
                    >
                      <SelectTrigger className="w-full bg-transparent">
                        <SelectValue placeholder={t('None')} />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">{t('None')}</SelectItem>
                        {(formData?.projects || []).map((p: any) => (
                          <SelectItem key={p.id} value={p.id.toString()}>
                            {p.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label className="text-sm">{t('Task')}</Label>
                    <Select
                      value={taskId?.toString() || 'none'}
                      onValueChange={(val) => setTaskId(!val || val === 'none' ? undefined : parseInt(val, 10))}
                    >
                      <SelectTrigger className="w-full bg-transparent">
                        <SelectValue placeholder={t('None')} />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">{t('None')}</SelectItem>
                        {filteredTasks.map((tk: any) => (
                          <SelectItem key={tk.id} value={tk.id.toString()}>
                            {tk.task}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </div>
            </div>

            {/* Right Column: Security & Participants */}
            <div className="space-y-6">
              <div className="space-y-4 bg-muted/30 p-5 rounded-xl border">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="size-4 text-primary" />
                  <h3 className="text-base font-semibold">Meeting Security & Permissions</h3>
                </div>

                <div className="space-y-2.5">
                  <Label>Access Policy</Label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => setJoinPolicy('ANYONE_WITH_LINK')}
                      className={`flex items-start gap-2.5 p-3 rounded-lg border text-sm transition-colors text-left ${
                        joinPolicy === 'ANYONE_WITH_LINK'
                          ? 'border-primary bg-primary/10 text-primary'
                          : 'border-input bg-background hover:bg-muted/50'
                      }`}
                    >
                      <Globe className="size-4 shrink-0 mt-0.5" />
                      <div>
                        <div className="font-medium">Anyone with link</div>
                        <div className="text-xs text-muted-foreground">No login required</div>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => setJoinPolicy('INVITED_ONLY')}
                      className={`flex items-start gap-2.5 p-3 rounded-lg border text-sm transition-colors text-left ${
                        joinPolicy === 'INVITED_ONLY'
                          ? 'border-primary bg-primary/10 text-primary'
                          : 'border-input bg-background hover:bg-muted/50'
                      }`}
                    >
                      <Lock className="size-4 shrink-0 mt-0.5" />
                      <div>
                        <div className="font-medium">Invited only</div>
                        <div className="text-xs text-muted-foreground">Members & invited emails</div>
                      </div>
                    </button>
                  </div>
                </div>

                <div className="space-y-3 pt-3 border-t">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-sm font-medium">Waiting Room</div>
                      <div className="text-xs text-muted-foreground">Host must admit participants before joining</div>
                    </div>
                    <Switch checked={waitingRoom} onCheckedChange={setWaitingRoom} id="waiting-room" />
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="text-sm font-medium">Meeting Passcode</div>
                        <div className="text-xs text-muted-foreground">Require a passcode to enter</div>
                      </div>
                      <Switch checked={showPasscode} onCheckedChange={setShowPasscode} id="passcode-toggle" />
                    </div>
                    {showPasscode && (
                      <Input
                        value={passcode}
                        onChange={(e) => setPasscode(e.target.value)}
                        placeholder="Enter meeting passcode..."
                        className="h-9 bg-background"
                      />
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-3 pt-2 border-t text-sm">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-muted-foreground">Allow Guests</span>
                      <Switch checked={allowGuests} onCheckedChange={setAllowGuests} />
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-muted-foreground">Screen Share</span>
                      <Switch checked={allowScreenSharing} onCheckedChange={setAllowScreenSharing} />
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-muted-foreground">Meeting Chat</span>
                      <Switch checked={allowChat} onCheckedChange={setAllowChat} />
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-muted-foreground">Camera</span>
                      <Switch checked={allowCamera} onCheckedChange={setAllowCamera} />
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-muted-foreground">Microphone</span>
                      <Switch checked={allowMicrophone} onCheckedChange={setAllowMicrophone} />
                    </div>
                  </div>
                </div>
              </div>

              {/* Internal Participants */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <Label className="flex items-center gap-1.5 text-base font-semibold">
                    <Users className="size-4" />
                    Internal Participants
                  </Label>
                  {selectedParticipants.length > 0 && (
                    <Badge variant="default" className="text-xs">
                      {selectedParticipants.length} selected
                    </Badge>
                  )}
                </div>

                {selectedUsersList.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {selectedUsersList.map((u: any) => (
                      <Badge key={u.id} variant="secondary" className="gap-1 pr-1">
                        {u.firstname} {u.lastname}
                        <button
                          type="button"
                          onClick={() => toggleParticipant(Number(u.id))}
                          className="rounded-full hover:bg-muted p-0.5"
                        >
                          <X className="size-3" />
                        </button>
                      </Badge>
                    ))}
                  </div>
                )}

                <div className="relative">
                  <Search className="size-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    placeholder="Search team members by name or email..."
                    className="pl-9 h-9"
                  />
                </div>

                <div className="border rounded-lg overflow-hidden bg-background">
                  <div className="h-[200px] overflow-y-auto">
                    {isLoading ? (
                      <div className="p-8 text-center text-sm text-muted-foreground">Loading users...</div>
                    ) : filteredUsers.length === 0 ? (
                      <div className="p-8 text-center text-sm text-muted-foreground">No matching users</div>
                    ) : (
                      <div className="divide-y">
                        {filteredUsers.map((user: any) => {
                          const uid = Number(user.id)
                          const isSelected = selectedParticipants.includes(uid)
                          const cleanName = user.firstname?.replace(/^\[.*?\]\s*/, '') || user.firstname
                          const fallbackChar = cleanName ? cleanName[0] : '?'
                          return (
                            <div
                              key={user.id}
                              className={`flex items-center justify-between px-4 py-2.5 cursor-pointer hover:bg-muted/50 transition-colors ${
                                isSelected ? 'bg-primary/5' : ''
                              }`}
                              onClick={() => toggleParticipant(uid)}
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                <Avatar className="size-8 shrink-0">
                                  <AvatarImage src={user.avatar} />
                                  <AvatarFallback className="text-xs">{fallbackChar}</AvatarFallback>
                                </Avatar>
                                <div className="min-w-0">
                                  <div className="text-sm font-medium truncate">
                                    {user.firstname} {user.lastname}
                                  </div>
                                  <div className="text-xs text-muted-foreground truncate">{user.email}</div>
                                </div>
                              </div>
                              {isSelected ? (
                                <div className="size-5 rounded-full bg-primary flex items-center justify-center shrink-0">
                                  <Check className="size-3 text-primary-foreground" />
                                </div>
                              ) : (
                                <div className="size-5 rounded-full border border-input shrink-0" />
                              )}
                            </div>
                          )
                        })}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* External Guests */}
              <div className="space-y-3">
                <Label className="flex items-center gap-1.5 text-base font-semibold">
                  <Mail className="size-4" />
                  External Guests <span className="text-xs text-muted-foreground font-normal">(No account needed)</span>
                </Label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <Input
                    type="email"
                    value={guestEmailInput}
                    onChange={(e) => setGuestEmailInput(e.target.value)}
                    placeholder="guest@company.com"
                    className="h-9 flex-1"
                  />
                  <Input
                    value={guestNameInput}
                    onChange={(e) => setGuestNameInput(e.target.value)}
                    placeholder="Name (optional)"
                    className="h-9 sm:w-36"
                  />
                  <Button type="button" variant="secondary" size="sm" className="h-9" onClick={handleAddExternalGuest}>
                    <UserPlus className="size-4 mr-1.5" /> Add
                  </Button>
                </div>
                {externalGuests.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {externalGuests.map((g) => (
                      <Badge key={g.email} variant="outline" className="gap-1.5 pr-1 py-1">
                        <span>{g.name ? `${g.name} (${g.email})` : g.email}</span>
                        <button
                          type="button"
                          onClick={() => handleRemoveExternalGuest(g.email)}
                          className="rounded-full hover:bg-muted p-0.5"
                        >
                          <X className="size-3" />
                        </button>
                      </Badge>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </form>

        <div className="flex items-center justify-end gap-3 px-6 py-4 bg-muted/40 border-t">
          <Button type="button" variant="outline" onClick={onBack} disabled={isPending} className="px-6">
            {t('Cancel')}
          </Button>
          <Button type="submit" form="meeting-form" disabled={isPending} className="px-8">
            {isPending ? 'Scheduling...' : t('Schedule Meeting')}
          </Button>
        </div>
      </div>
    </div>
  )
}
