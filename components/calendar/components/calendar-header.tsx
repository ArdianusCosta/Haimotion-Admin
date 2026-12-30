import React, { useEffect, useRef, useState } from 'react'
import { Plus, Download, Bell, BellOff, Volume2, Upload, Music, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { toast } from 'sonner'
import {
  ALARM_ENABLED_KEY,
  ALARM_PRESET_KEY,
  ALARM_CUSTOM_SOUND_KEY,
  ALARM_CUSTOM_NAME_KEY,
  ALARM_SOUND_PRESETS,
  type AlarmPresetId,
  getAlarmSoundConfig,
  playCalendarAlarmChime,
  stopCalendarAlarmAudio,
} from '../calendar-alarm-watcher'

type CalendarHeaderProps = {
  view: 'Month' | 'Week' | 'Day'
  setView: (v: 'Month' | 'Week' | 'Day') => void
  exportAllEvents: () => void
  openEventDialog: () => void
}

const MAX_CUSTOM_SOUND_BYTES = 2 * 1024 * 1024

export function CalendarHeader({ view, setView, exportAllEvents, openEventDialog }: CalendarHeaderProps) {
  const [alarmEnabled, setAlarmEnabled] = useState(true)
  const [soundModalOpen, setSoundModalOpen] = useState(false)
  const [selectedPreset, setSelectedPreset] = useState<AlarmPresetId>('chime')
  const [customDataUrl, setCustomDataUrl] = useState<string | null>(null)
  const [customName, setCustomName] = useState<string | null>(null)
  const audioInputRef = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    const cfg = getAlarmSoundConfig()
    setAlarmEnabled(cfg.enabled)
    setSelectedPreset(cfg.preset)
    setCustomDataUrl(cfg.customDataUrl)
    setCustomName(cfg.customName)
  }, [])

  const toggleAlarm = async () => {
    const next = !alarmEnabled
    setAlarmEnabled(next)
    localStorage.setItem(ALARM_ENABLED_KEY, String(next))
    if (next) {
      playCalendarAlarmChime()
      if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'default') {
        await Notification.requestPermission().catch(() => {})
      }
      toast.success('Alarm kalender aktif! Anda akan diingatkan sesuai tanggal & jam event.')
    } else {
      stopCalendarAlarmAudio()
      toast.info('Alarm kalender dimatikan.')
    }
  }

  const handleSelectPreset = (preset: AlarmPresetId) => {
    setSelectedPreset(preset)
    localStorage.setItem(ALARM_PRESET_KEY, preset)
    playCalendarAlarmChime(preset, customDataUrl)
  }

  const handleAudioUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    if (!file.type.startsWith('audio/')) {
      toast.error('File harus berupa audio (MP3, WAV, OGG, M4A).')
      return
    }
    if (file.size > MAX_CUSTOM_SOUND_BYTES) {
      toast.error('Ukuran file audio maksimal 2 MB.')
      return
    }
    const reader = new FileReader()
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : null
      if (!dataUrl) return
      try {
        localStorage.setItem(ALARM_CUSTOM_SOUND_KEY, dataUrl)
        localStorage.setItem(ALARM_CUSTOM_NAME_KEY, file.name)
        localStorage.setItem(ALARM_PRESET_KEY, 'custom')
        setCustomDataUrl(dataUrl)
        setCustomName(file.name)
        setSelectedPreset('custom')
        playCalendarAlarmChime('custom', dataUrl)
        toast.success(`Suara alarm "${file.name}" disimpan!`)
      } catch {
        toast.error('Gagal menyimpan audio ke browser (ukuran terlalu besar).')
      }
    }
    reader.readAsDataURL(file)
  }

  const handleRemoveCustom = () => {
    localStorage.removeItem(ALARM_CUSTOM_SOUND_KEY)
    localStorage.removeItem(ALARM_CUSTOM_NAME_KEY)
    localStorage.setItem(ALARM_PRESET_KEY, 'chime')
    setCustomDataUrl(null)
    setCustomName(null)
    setSelectedPreset('chime')
    stopCalendarAlarmAudio()
    toast.info('Suara custom dihapus, kembali ke Chime default.')
  }

  return (
    <>
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <div className="mb-2 flex items-center gap-2 text-xs text-muted-foreground">
            <span>Apps</span><span>/</span><span className="text-foreground">Calendar</span>
          </div>
          <h1 className="text-3xl font-semibold tracking-tight">Schedule</h1>
          <p className="mt-1 text-sm leading-6 text-muted-foreground">Manage your meetings, events, and important deadlines.</p>
        </div>
        
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center flex-wrap">
          <div className="flex items-center rounded-lg border border-border bg-card p-1">
            {['Month', 'Week', 'Day'].map((v) => (
              <button 
                key={v}
                onClick={() => setView(v as any)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${view === v ? 'bg-muted text-foreground' : 'text-muted-foreground hover:text-foreground'}`}
              >
                {v}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            <Button
              variant="outline"
              onClick={toggleAlarm}
              className="flex items-center gap-2"
              title={alarmEnabled ? 'Alarm aktif (klik untuk matikan)' : 'Alarm mati (klik untuk aktifkan)'}
            >
              {alarmEnabled ? <Bell className="size-4 text-primary" /> : <BellOff className="size-4 text-muted-foreground" />}
              {alarmEnabled ? 'Alarm On' : 'Alarm Off'}
            </Button>
            <Button
              variant="outline"
              size="icon"
              onClick={() => setSoundModalOpen(true)}
              title="Pilih atau Upload Suara Alarm"
            >
              <Music className="size-4" />
            </Button>
          </div>

          <Button 
            variant="outline" 
            onClick={exportAllEvents}
            className="flex items-center gap-2"
          >
            <Download className="size-4" /> Export All
          </Button>

          <button 
            onClick={() => openEventDialog()} 
            className="flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"
          >
            <Plus className="size-4" /> New event
          </button>
        </div>
      </div>

      <Dialog
        open={soundModalOpen}
        onOpenChange={(open) => {
          if (!open) stopCalendarAlarmAudio()
          setSoundModalOpen(open)
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Music className="size-5 text-primary" />
              Suara Alarm Kalender
            </DialogTitle>
            <DialogDescription className="text-xs">
              Pilih nada bawaan atau unggah file audio Anda sendiri (MP3 / WAV / OGG / M4A, maks 2 MB).
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label className="text-xs font-semibold">Nada Bawaan</Label>
              <div className="grid grid-cols-1 gap-2">
                {ALARM_SOUND_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleSelectPreset(preset.id)}
                    className={`flex items-center justify-between rounded-lg border px-3 py-2 text-left text-xs transition-colors ${
                      selectedPreset === preset.id
                        ? 'border-primary bg-primary/10 font-semibold text-primary'
                        : 'border-border hover:bg-muted/50'
                    }`}
                  >
                    <span>{preset.label}</span>
                    <Volume2 className="size-3.5 opacity-70" />
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2 border-t border-border pt-3">
              <Label className="text-xs font-semibold">Suara Custom Anda</Label>
              <input
                ref={audioInputRef}
                type="file"
                accept="audio/*"
                className="hidden"
                onChange={handleAudioUpload}
              />
              {customDataUrl ? (
                <div
                  onClick={() => handleSelectPreset('custom')}
                  className={`flex items-center justify-between rounded-lg border px-3 py-2 text-xs cursor-pointer ${
                    selectedPreset === 'custom'
                      ? 'border-primary bg-primary/10 font-semibold text-primary'
                      : 'border-border hover:bg-muted/50'
                  }`}
                >
                  <span className="truncate pr-2">{customName || 'Custom Audio'}</span>
                  <div className="flex items-center gap-1 shrink-0">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="size-7"
                      onClick={(e) => {
                        e.stopPropagation()
                        playCalendarAlarmChime('custom', customDataUrl)
                      }}
                      title="Putar"
                    >
                      <Volume2 className="size-3.5" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="size-7 text-destructive hover:text-destructive"
                      onClick={(e) => {
                        e.stopPropagation()
                        handleRemoveCustom()
                      }}
                      title="Hapus"
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  </div>
                </div>
              ) : null}

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => audioInputRef.current?.click()}
                className="w-full gap-2 text-xs"
              >
                <Upload className="size-3.5" />
                {customDataUrl ? 'Ganti File Audio Custom' : 'Upload Audio Sendiri (MP3/WAV)'}
              </Button>
            </div>
          </div>

          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => playCalendarAlarmChime()}
              className="gap-1.5 text-xs"
            >
              <Volume2 className="size-3.5" />
              Tes Suara
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={() => {
                stopCalendarAlarmAudio()
                setSoundModalOpen(false)
              }}
              className="text-xs"
            >
              Selesai
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
