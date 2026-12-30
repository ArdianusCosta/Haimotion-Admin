'use client'

import React, { useEffect, useRef, useState, useCallback } from 'react'
import { useQuery } from '@tanstack/react-query'
import { getEvents } from '@/app/actions/events'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { BellRing, Clock, Calendar as CalendarIcon, VolumeX, AlarmClock } from 'lucide-react'
import { toast } from 'sonner'

export const ALARM_ENABLED_KEY = 'haisys_calendar_alarm_enabled'
export const ALARM_PRESET_KEY = 'haisys_calendar_alarm_preset'
export const ALARM_CUSTOM_SOUND_KEY = 'haisys_calendar_alarm_custom_sound'
export const ALARM_CUSTOM_NAME_KEY = 'haisys_calendar_alarm_custom_name'
const ALARM_FIRED_PREFIX = 'haisys_calendar_alarm_fired_'

export type AlarmPresetId = 'chime' | 'bell' | 'digital' | 'urgent' | 'custom'

export const ALARM_SOUND_PRESETS: Array<{ id: Exclude<AlarmPresetId, 'custom'>; label: string }> = [
  { id: 'chime', label: 'Chime Lembut (Default)' },
  { id: 'bell', label: 'Lonceng Klasik' },
  { id: 'digital', label: 'Beep Digital' },
  { id: 'urgent', label: 'Pengingat Tegas' },
]

export function getAlarmSoundConfig(): {
  enabled: boolean
  preset: AlarmPresetId
  customDataUrl: string | null
  customName: string | null
} {
  if (typeof window === 'undefined') {
    return { enabled: true, preset: 'chime', customDataUrl: null, customName: null }
  }
  return {
    enabled: localStorage.getItem(ALARM_ENABLED_KEY) !== 'false',
    preset: (localStorage.getItem(ALARM_PRESET_KEY) as AlarmPresetId) || 'chime',
    customDataUrl: localStorage.getItem(ALARM_CUSTOM_SOUND_KEY),
    customName: localStorage.getItem(ALARM_CUSTOM_NAME_KEY),
  }
}

let activeAudioEl: HTMLAudioElement | null = null

export function stopCalendarAlarmAudio() {
  if (activeAudioEl) {
    try {
      activeAudioEl.pause()
      activeAudioEl.currentTime = 0
    } catch {}
    activeAudioEl = null
  }
}

export function playCalendarAlarmChime(presetOverride?: AlarmPresetId, customUrlOverride?: string | null) {
  stopCalendarAlarmAudio()

  const config = getAlarmSoundConfig()
  const preset = presetOverride ?? config.preset
  const customUrl = customUrlOverride !== undefined ? customUrlOverride : config.customDataUrl

  if (preset === 'custom' && customUrl) {
    try {
      const audio = new Audio(customUrl)
      audio.volume = 0.9
      activeAudioEl = audio
      audio.play().catch(() => {
        playSynthesizedPreset('chime')
      })
      return
    } catch {
      // Fallback to built-in chime
    }
  }

  playSynthesizedPreset(preset === 'custom' ? 'chime' : preset)
}

function playSynthesizedPreset(preset: Exclude<AlarmPresetId, 'custom'>) {
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext
    if (!AudioCtx) return
    const ctx = new AudioCtx()
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {})
    }

    const pattern: Array<{ freq: number; delay: number; duration: number; type: OscillatorType }> =
      preset === 'bell'
        ? [
            { freq: 1046.5, delay: 0, duration: 0.45, type: 'triangle' },
            { freq: 1318.5, delay: 0.25, duration: 0.55, type: 'triangle' },
          ]
        : preset === 'digital'
          ? [
              { freq: 1200, delay: 0, duration: 0.14, type: 'square' },
              { freq: 1200, delay: 0.2, duration: 0.14, type: 'square' },
              { freq: 1500, delay: 0.4, duration: 0.2, type: 'square' },
            ]
          : preset === 'urgent'
            ? [
                { freq: 987.77, delay: 0, duration: 0.18, type: 'sawtooth' },
                { freq: 1318.51, delay: 0.2, duration: 0.18, type: 'sawtooth' },
                { freq: 987.77, delay: 0.4, duration: 0.18, type: 'sawtooth' },
                { freq: 1318.51, delay: 0.6, duration: 0.22, type: 'sawtooth' },
              ]
            : [
                { freq: 880, delay: 0, duration: 0.35, type: 'sine' },
                { freq: 1046.5, delay: 0.18, duration: 0.35, type: 'sine' },
                { freq: 1318.5, delay: 0.36, duration: 0.4, type: 'sine' },
              ]

    pattern.forEach(({ freq, delay, duration, type }) => {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = type
      osc.frequency.setValueAtTime(freq, ctx.currentTime + delay)

      const peak = type === 'square' || type === 'sawtooth' ? 0.1 : 0.22
      gain.gain.setValueAtTime(0.001, ctx.currentTime + delay)
      gain.gain.exponentialRampToValueAtTime(peak, ctx.currentTime + delay + 0.025)
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + delay + duration)

      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.start(ctx.currentTime + delay)
      osc.stop(ctx.currentTime + delay + duration + 0.03)
    })

    setTimeout(() => {
      ctx.close().catch(() => {})
    }, 1500)
  } catch {
    // Ignore audio context errors when browser blocks autoplay before user interaction
  }
}

interface AlarmEvent {
  id: string | number
  title: string
  start_event: string | Date
  description?: string | null
  source?: string
}

export function CalendarAlarmWatcher({ userId }: { userId?: number | string }) {
  const [activeAlarm, setActiveAlarm] = useState<AlarmEvent | null>(null)
  const [snoozedUntilMap, setSnoozedUntilMap] = useState<Record<string, number>>({})
  const ringIntervalRef = useRef<NodeJS.Timeout | null>(null)

  const { data: eventsRes } = useQuery({
    queryKey: ['calendarEvents'],
    queryFn: () => getEvents(),
    enabled: Boolean(userId),
    refetchInterval: 60 * 1000,
    staleTime: 30 * 1000,
  })

  const events: AlarmEvent[] = eventsRes?.success && Array.isArray(eventsRes.data) ? eventsRes.data : []

  const stopRinging = useCallback(() => {
    stopCalendarAlarmAudio()
    if (ringIntervalRef.current) {
      clearInterval(ringIntervalRef.current)
      ringIntervalRef.current = null
    }
  }, [])

  const triggerAlarm = useCallback(
    (ev: AlarmEvent) => {
      setActiveAlarm(ev)
      playCalendarAlarmChime()
      stopRinging()
      playCalendarAlarmChime()
      ringIntervalRef.current = setInterval(() => {
        playCalendarAlarmChime()
      }, 4500)

      if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
        try {
          new Notification(`Alarm Kalender: ${ev.title}`, {
            body: new Date(ev.start_event).toLocaleString('id-ID', {
              day: '2-digit',
              month: 'short',
              year: 'numeric',
              hour: '2-digit',
              minute: '2-digit',
            }),
          })
        } catch {}
      }
    },
    [stopRinging]
  )

  useEffect(() => {
    if (!userId || events.length === 0) return

    const checkAlarms = () => {
      if (typeof window === 'undefined') return
      const enabled = localStorage.getItem(ALARM_ENABLED_KEY)
      if (enabled === 'false') return

      const now = new Date()
      const nowMs = now.getTime()

      for (const ev of events) {
        if (!ev.start_event) continue
        const evStart = new Date(ev.start_event)
        if (Number.isNaN(evStart.getTime())) continue

        const sameDateAndMinute =
          evStart.getFullYear() === now.getFullYear() &&
          evStart.getMonth() === now.getMonth() &&
          evStart.getDate() === now.getDate() &&
          evStart.getHours() === now.getHours() &&
          evStart.getMinutes() === now.getMinutes()

        const snoozeKey = `${ev.id}_${evStart.toISOString()}`
        const snoozedTarget = snoozedUntilMap[snoozeKey]
        const isSnoozeDue = snoozedTarget ? nowMs >= snoozedTarget && nowMs < snoozedTarget + 60000 : false

        if (!sameDateAndMinute && !isSnoozeDue) continue

        const storageKey = `${ALARM_FIRED_PREFIX}${snoozeKey}`
        if (!isSnoozeDue && localStorage.getItem(storageKey)) continue

        if (!isSnoozeDue) {
          localStorage.setItem(storageKey, String(nowMs))
        } else {
          setSnoozedUntilMap((prev) => {
            const next = { ...prev }
            delete next[snoozeKey]
            return next
          })
        }

        triggerAlarm(ev)
        break
      }
    }

    checkAlarms()
    const interval = setInterval(checkAlarms, 10000)
    return () => clearInterval(interval)
  }, [userId, events, snoozedUntilMap, triggerAlarm])

  useEffect(() => {
    return () => stopRinging()
  }, [stopRinging])

  const handleDismiss = () => {
    stopRinging()
    setActiveAlarm(null)
  }

  const handleSnooze = () => {
    if (!activeAlarm) return
    const evStart = new Date(activeAlarm.start_event)
    const snoozeKey = `${activeAlarm.id}_${evStart.toISOString()}`
    setSnoozedUntilMap((prev) => ({
      ...prev,
      [snoozeKey]: Date.now() + 5 * 60 * 1000,
    }))
    stopRinging()
    setActiveAlarm(null)
    toast.info('Alarm ditunda 5 menit')
  }

  const formattedTime = activeAlarm
    ? new Date(activeAlarm.start_event).toLocaleString('id-ID', {
        weekday: 'long',
        day: '2-digit',
        month: 'long',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : ''

  return (
    <Dialog open={!!activeAlarm} onOpenChange={(open) => !open && handleDismiss()}>
      <DialogContent className="sm:max-w-md border-primary/40 shadow-2xl">
        <DialogHeader>
          <div className="flex items-center gap-3">
            <div className="flex size-11 items-center justify-center rounded-full bg-primary/15 text-primary animate-bounce shrink-0">
              <BellRing className="size-5" />
            </div>
            <div>
              <DialogTitle className="text-base font-bold">Pengingat Jadwal Kalender</DialogTitle>
              <DialogDescription className="text-xs">
                Waktunya acara/jadwal Anda dimulai sekarang
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        {activeAlarm && (
          <div className="rounded-xl border border-border bg-muted/40 p-4 space-y-2 my-1">
            <p className="text-sm font-bold text-foreground">{activeAlarm.title}</p>
            <p className="text-xs text-primary font-medium flex items-center gap-1.5">
              <Clock className="size-3.5 shrink-0" />
              {formattedTime}
            </p>
            {activeAlarm.description && (
              <p className="text-xs text-muted-foreground line-clamp-3 pt-1">
                {activeAlarm.description}
              </p>
            )}
          </div>
        )}

        <DialogFooter className="gap-2 sm:justify-between">
          <Button variant="outline" size="sm" onClick={handleSnooze} className="gap-1.5 text-xs">
            <AlarmClock className="size-3.5" />
            Tunda 5 Menit
          </Button>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                handleDismiss()
                if (typeof window !== 'undefined') window.history.pushState({}, '', '/calendar')
              }}
              className="gap-1.5 text-xs"
            >
              <CalendarIcon className="size-3.5" />
              Kalender
            </Button>
            <Button size="sm" onClick={handleDismiss} className="gap-1.5 text-xs">
              <VolumeX className="size-3.5" />
              Matikan Alarm
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
