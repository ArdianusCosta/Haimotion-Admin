'use client'

import { useMediaDeviceSelect } from '@livekit/components-react'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Mic, Video, Volume2 } from 'lucide-react'

export function MeetingSettingsDialog({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const micSelect = useMediaDeviceSelect({ kind: 'audioinput' })
  const camSelect = useMediaDeviceSelect({ kind: 'videoinput' })
  const speakerSelect = useMediaDeviceSelect({ kind: 'audiooutput' })

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="bg-[#141418] border-zinc-800 text-zinc-100 sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Audio & Video Settings</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 py-2">
          <div className="space-y-2">
            <Label className="flex items-center gap-2 text-xs text-zinc-300">
              <Mic className="size-3.5 text-orange-400" /> Microphone
            </Label>
            <select
              className="w-full h-9 rounded-md bg-zinc-900 border border-zinc-700 px-3 text-xs text-zinc-100"
              value={micSelect.activeDeviceId}
              onChange={(e) => micSelect.setActiveMediaDevice(e.target.value)}
            >
              {micSelect.devices.map((d) => (
                <option key={d.deviceId} value={d.deviceId}>
                  {d.label || `Microphone (${d.deviceId.slice(0, 6)})`}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-2">
            <Label className="flex items-center gap-2 text-xs text-zinc-300">
              <Video className="size-3.5 text-orange-400" /> Camera
            </Label>
            <select
              className="w-full h-9 rounded-md bg-zinc-900 border border-zinc-700 px-3 text-xs text-zinc-100"
              value={camSelect.activeDeviceId}
              onChange={(e) => camSelect.setActiveMediaDevice(e.target.value)}
            >
              {camSelect.devices.map((d) => (
                <option key={d.deviceId} value={d.deviceId}>
                  {d.label || `Camera (${d.deviceId.slice(0, 6)})`}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-2">
            <Label className="flex items-center gap-2 text-xs text-zinc-300">
              <Volume2 className="size-3.5 text-orange-400" /> Speaker
            </Label>
            <select
              className="w-full h-9 rounded-md bg-zinc-900 border border-zinc-700 px-3 text-xs text-zinc-100"
              value={speakerSelect.activeDeviceId}
              onChange={(e) => speakerSelect.setActiveMediaDevice(e.target.value)}
            >
              {speakerSelect.devices.map((d) => (
                <option key={d.deviceId} value={d.deviceId}>
                  {d.label || `Speaker (${d.deviceId.slice(0, 6)})`}
                </option>
              ))}
            </select>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
