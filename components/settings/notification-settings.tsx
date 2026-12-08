'use client'

import React, { useState, useEffect } from 'react'
import {
  Bell,
  Smartphone,
  Volume2,
  Check,
  Send,
  Loader2,
  CheckCircle2,
  ShieldAlert,
  Moon,
  Clock,
  Trash2,
  Lock,
  Laptop,
  Share2,
} from 'lucide-react'
import { Switch } from '@/components/ui/switch'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { useLanguage } from '@/components/language-provider'
import {
  usePushNotificationStatus,
  useSubscribePush,
  useUnsubscribePush,
  useSendTestPush,
  useRegisteredDevices,
  useToggleDevice,
  useRemoveDevice,
  useNotificationPreferences,
  useUpdateNotificationPreferences,
} from '@/hooks/use-push-notifications'
import {
  DEFAULT_NOTIFICATION_PREFERENCES,
  NotificationCategoryKey,
  UserNotificationPreferences,
} from '@/lib/notifications/preferences'

const CATEGORY_ITEMS: Array<{ key: NotificationCategoryKey; label: string; desc: string }> = [
  { key: 'messenger', label: 'Messenger Messages', desc: 'Pesan baru di obrolan langsung dan grup.' },
  { key: 'chat_mentions', label: 'Mentions & Replies', desc: 'Sebutan (@mention) dan balasan komentar.' },
  { key: 'voice_calls', label: 'Incoming Voice Calls', desc: 'Notifikasi panggilan suara masuk.' },
  { key: 'video_calls', label: 'Incoming Video Calls', desc: 'Notifikasi video call masuk.' },
  { key: 'missed_calls', label: 'Missed Calls', desc: 'Pemberitahuan panggilan tak terjawab.' },
  { key: 'task_assignments', label: 'Task Assignments', desc: 'Tugas baru yang diberikan kepada Anda.' },
  { key: 'task_deadlines', label: 'Task Deadlines & Meetings', desc: 'Pengingat tenggat tugas, kalender, dan meeting.' },
  { key: 'crm_activities', label: 'CRM Activities', desc: 'Update prospek, client, dan pipeline deal.' },
  { key: 'finance_approvals', label: 'Finance Approvals', desc: 'Persetujuan faktur, pengeluaran, dan anggaran.' },
  { key: 'hr_notifications', label: 'HR & Payroll', desc: 'Penggajian, slip gaji, dan informasi HR.' },
  { key: 'attendance', label: 'Attendance', desc: 'Pengingat absensi dan status pengajuan cuti.' },
  { key: 'announcements', label: 'Company Announcements', desc: 'Pengumuman resmi perusahaan.' },
  { key: 'system', label: 'System Notifications', desc: 'Pembaruan sistem dan keamanan akun.' },
]

export function NotificationSettings() {
  const { t } = useLanguage()

  const { data: pushStatus, isLoading: isPushStatusLoading } = usePushNotificationStatus()
  const { data: devices = [], isLoading: isDevicesLoading } = useRegisteredDevices()
  const { data: serverPrefs } = useNotificationPreferences()

  const subscribePush = useSubscribePush()
  const unsubscribePush = useUnsubscribePush()
  const sendTestPush = useSendTestPush()
  const toggleDevice = useToggleDevice()
  const removeDevice = useRemoveDevice()
  const updatePrefs = useUpdateNotificationPreferences()

  const [hasLocalToken, setHasLocalToken] = useState(false)
  const [permission, setPermission] = useState<string>('default')
  const [isIOSWithoutPWA, setIsIOSWithoutPWA] = useState(false)
  const [pushSupported, setPushSupported] = useState(true)
  const [prefs, setPrefs] = useState<UserNotificationPreferences>(DEFAULT_NOTIFICATION_PREFERENCES)

  useEffect(() => {
    if (serverPrefs) {
      setPrefs(serverPrefs)
    }
  }, [serverPrefs])

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const supported = 'Notification' in window && 'serviceWorker' in navigator && 'PushManager' in window
      setPushSupported(supported)
      if ('Notification' in window) {
        setPermission(Notification.permission)
      }
      const ua = navigator.userAgent
      const isIOS = /iPad|iPhone|iPod/.test(ua)
      const isStandalone = (window.navigator as any).standalone || window.matchMedia('(display-mode: standalone)').matches
      setIsIOSWithoutPWA(isIOS && !isStandalone)

      const token = localStorage.getItem('fcm_push_token') || localStorage.getItem('webpush_subscription')
      setHasLocalToken(!!token)
    }
  }, [pushStatus])

  const handleToggleDevicePush = () => {
    if (hasLocalToken && permission === 'granted') {
      unsubscribePush.mutate(undefined, {
        onSuccess: () => setHasLocalToken(false),
      })
    } else {
      subscribePush.mutate(undefined, {
        onSuccess: () => {
          setHasLocalToken(true)
          if (typeof window !== 'undefined' && 'Notification' in window) {
            setPermission(Notification.permission)
          }
        },
      })
    }
  }

  const handleSave = () => {
    updatePrefs.mutate(prefs, {
      onSuccess: () => {
        fetch('/api/activity-log', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            activityType: 'settings_notifications_updated',
            description: 'Updated PWA & notification preferences',
          }),
        }).catch(() => {})
      },
    })
  }

  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-base font-bold tracking-tight text-foreground">{t('Notifications & PWA Push')}</h3>
        <p className="text-xs text-muted-foreground mt-0.5">
          {t('Kelola notifikasi push perangkat, kategori notifikasi, mode Jangan Ganggu, dan jam tenang.')}
        </p>
      </div>

      {/* 1. Device Registration Card */}
      <div className="rounded-xl border border-primary/25 bg-gradient-to-br from-primary/5 via-card to-card p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="p-2.5 rounded-xl bg-primary/15 text-primary shrink-0">
              <Smartphone className="size-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h4 className="text-sm font-bold text-foreground">Perangkat Ini &amp; PWA Push</h4>
                {permission === 'granted' && hasLocalToken ? (
                  <Badge variant="outline" className="text-[10px] border-emerald-500/30 bg-emerald-500/10 text-emerald-600 gap-1">
                    <CheckCircle2 className="size-3" /> Aktif
                  </Badge>
                ) : (
                  <Badge variant="outline" className="text-[10px] border-amber-500/30 bg-amber-500/10 text-amber-600 gap-1">
                    <ShieldAlert className="size-3" /> Belum Aktif
                  </Badge>
                )}
              </div>
              <p className="text-xs text-muted-foreground mt-1">
                {pushStatus?.hasActiveSubscription
                  ? `${pushStatus.deviceCount} perangkat aktif terdaftar pada akun Anda.`
                  : 'Aktifkan notifikasi untuk menerima panggilan, chat, dan approval saat aplikasi di background.'}
              </p>
              {isIOSWithoutPWA && (
                <p className="text-[11px] text-amber-500 font-medium flex items-center gap-1.5 mt-2">
                  <Share2 className="size-3.5 shrink-0" />
                  <span>Di iPhone/iPad (iOS 16.4+): Buka di Safari → Share → &ldquo;Add to Home Screen&rdquo;, lalu buka aplikasi dari Home Screen.</span>
                </p>
              )}
              {!pushSupported && (
                <p className="text-[11px] text-rose-500 font-medium mt-1">
                  Browser ini belum mendukung Web Push API secara penuh.
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Button
              size="sm"
              variant={hasLocalToken && permission === 'granted' ? 'outline' : 'default'}
              onClick={handleToggleDevicePush}
              disabled={subscribePush.isPending || unsubscribePush.isPending || isPushStatusLoading}
              className="h-9 px-3.5 text-xs font-semibold gap-1.5"
            >
              {(subscribePush.isPending || unsubscribePush.isPending) && <Loader2 className="size-3.5 animate-spin" />}
              {hasLocalToken && permission === 'granted' ? 'Nonaktifkan di Perangkat Ini' : 'Aktifkan Notifikasi'}
            </Button>
            {hasLocalToken && permission === 'granted' && (
              <Button
                size="sm"
                variant="secondary"
                onClick={() => sendTestPush.mutate()}
                disabled={sendTestPush.isPending}
                className="h-9 px-3 text-xs gap-1.5"
              >
                {sendTestPush.isPending ? <Loader2 className="size-3.5 animate-spin" /> : <Send className="size-3.5" />}
                Test Push
              </Button>
            )}
          </div>
        </div>

        {/* Registered Devices List */}
        <div className="border-t border-border/50 pt-3 space-y-2">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            Perangkat Terdaftar ({devices.length})
          </p>
          {isDevicesLoading ? (
            <p className="text-xs text-muted-foreground">Memuat daftar perangkat...</p>
          ) : devices.length === 0 ? (
            <p className="text-xs text-muted-foreground italic">Belum ada perangkat terdaftar.</p>
          ) : (
            <div className="space-y-2">
              {devices.map((d) => {
                const isMobile = /android|ios|iphone|ipad|mobile/i.test(d.device || '')
                return (
                  <div
                    key={d.id}
                    className="flex items-center justify-between gap-3 rounded-lg border border-border/50 bg-background/60 px-3 py-2 text-xs"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      {isMobile ? (
                        <Smartphone className="size-4 text-primary shrink-0" />
                      ) : (
                        <Laptop className="size-4 text-muted-foreground shrink-0" />
                      )}
                      <div className="min-w-0">
                        <div className="font-semibold truncate flex items-center gap-1.5">
                          <span>{d.device || 'Unknown Device'}</span>
                          <span className="text-muted-foreground font-normal">({d.browser || 'Browser'})</span>
                          <Badge variant="outline" className="text-[9px] px-1.5 py-0 h-4 uppercase">
                            {d.subscription_type}
                          </Badge>
                        </div>
                        <p className="text-[10px] text-muted-foreground">
                          Update: {new Date(d.updated_at).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' })}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <Switch
                        checked={d.is_enabled}
                        disabled={toggleDevice.isPending}
                        onCheckedChange={(checked) => toggleDevice.mutate({ id: d.id, is_enabled: checked })}
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="size-7 text-muted-foreground hover:text-destructive"
                        disabled={removeDevice.isPending}
                        onClick={() => removeDevice.mutate(d.id)}
                        title="Hapus perangkat"
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </div>

      {/* 2. Global, DND, Quiet Hours & Security */}
      <div className="rounded-xl border border-border/50 bg-card/50 p-4 space-y-4">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">
          <Bell className="size-3.5 text-primary" /> Kontrol Global, DND &amp; Jam Tenang
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="flex items-center justify-between gap-3 rounded-lg border border-border/40 bg-background/50 p-3">
            <div>
              <p className="text-xs font-semibold">Aktifkan Semua Notifikasi</p>
              <p className="text-[11px] text-muted-foreground">Saklar utama push notification akun Anda.</p>
            </div>
            <Switch
              checked={prefs.globalEnabled}
              onCheckedChange={(v) => setPrefs((p) => ({ ...p, globalEnabled: v }))}
            />
          </div>

          <div className="flex items-center justify-between gap-3 rounded-lg border border-border/40 bg-background/50 p-3">
            <div className="flex items-start gap-2">
              <Moon className="size-4 text-violet-500 mt-0.5 shrink-0" />
              <div>
                <p className="text-xs font-semibold">Do Not Disturb (DND)</p>
                <p className="text-[11px] text-muted-foreground">Hentikan sementara seluruh notifikasi push.</p>
              </div>
            </div>
            <Switch
              checked={prefs.dndEnabled}
              onCheckedChange={(v) => setPrefs((p) => ({ ...p, dndEnabled: v }))}
            />
          </div>

          <div className="flex items-center justify-between gap-3 rounded-lg border border-border/40 bg-background/50 p-3">
            <div className="flex items-start gap-2">
              <Volume2 className="size-4 text-sky-500 mt-0.5 shrink-0" />
              <div>
                <p className="text-xs font-semibold">Suara Notifikasi</p>
                <p className="text-[11px] text-muted-foreground">Bunyikan nada notifikasi jika didukung perangkat.</p>
              </div>
            </div>
            <Switch
              checked={prefs.soundEnabled}
              onCheckedChange={(v) => setPrefs((p) => ({ ...p, soundEnabled: v }))}
            />
          </div>

          <div className="flex items-center justify-between gap-3 rounded-lg border border-border/40 bg-background/50 p-3">
            <div className="flex items-start gap-2">
              <Lock className="size-4 text-emerald-500 mt-0.5 shrink-0" />
              <div>
                <p className="text-xs font-semibold">Privasi Layar Kunci</p>
                <p className="text-[11px] text-muted-foreground">Sembunyikan nominal Finance &amp; Slip Gaji di preview.</p>
              </div>
            </div>
            <Switch
              checked={prefs.hideSensitivePreviews}
              onCheckedChange={(v) => setPrefs((p) => ({ ...p, hideSensitivePreviews: v }))}
            />
          </div>

          <div className="flex items-center justify-between gap-3 rounded-lg border border-border/40 bg-background/50 p-3">
            <div>
              <p className="text-xs font-semibold">Push Desktop</p>
              <p className="text-[11px] text-muted-foreground">Kirim push ke browser laptop/PC.</p>
            </div>
            <Switch
              checked={prefs.desktopPushEnabled}
              onCheckedChange={(v) => setPrefs((p) => ({ ...p, desktopPushEnabled: v }))}
            />
          </div>

          <div className="flex items-center justify-between gap-3 rounded-lg border border-border/40 bg-background/50 p-3">
            <div>
              <p className="text-xs font-semibold">Push Mobile PWA</p>
              <p className="text-[11px] text-muted-foreground">Kirim push ke Android &amp; iOS Home Screen.</p>
            </div>
            <Switch
              checked={prefs.mobilePushEnabled}
              onCheckedChange={(v) => setPrefs((p) => ({ ...p, mobilePushEnabled: v }))}
            />
          </div>
        </div>

        {/* Quiet Hours */}
        <div className="rounded-lg border border-border/40 bg-background/50 p-3.5 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Clock className="size-4 text-amber-500" />
              <div>
                <p className="text-xs font-semibold">Quiet Hours (Jam Tenang)</p>
                <p className="text-[11px] text-muted-foreground">Nonaktifkan push otomatis di jam istirahat.</p>
              </div>
            </div>
            <Switch
              checked={prefs.quietHoursEnabled}
              onCheckedChange={(v) => setPrefs((p) => ({ ...p, quietHoursEnabled: v }))}
            />
          </div>
          {prefs.quietHoursEnabled && (
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <div className="flex items-center gap-2 text-xs">
                <span className="text-muted-foreground">Mulai:</span>
                <Input
                  type="time"
                  value={prefs.quietStart}
                  onChange={(e) => setPrefs((p) => ({ ...p, quietStart: e.target.value }))}
                  className="h-8 w-28 text-xs"
                />
              </div>
              <div className="flex items-center gap-2 text-xs">
                <span className="text-muted-foreground">Selesai:</span>
                <Input
                  type="time"
                  value={prefs.quietEnd}
                  onChange={(e) => setPrefs((p) => ({ ...p, quietEnd: e.target.value }))}
                  className="h-8 w-28 text-xs"
                />
              </div>
              <label className="flex items-center gap-2 text-xs text-muted-foreground ml-auto cursor-pointer">
                <Switch
                  checked={prefs.allowCallsDuringQuiet}
                  onCheckedChange={(v) => setPrefs((p) => ({ ...p, allowCallsDuringQuiet: v }))}
                />
                <span>Tetap izinkan panggilan mendesak</span>
              </label>
            </div>
          )}
        </div>
      </div>

      {/* 3. 13 Category Toggles */}
      <div className="rounded-xl border border-border/50 bg-card/50 p-4 space-y-3">
        <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
          Kategori Notifikasi (13 Modul)
        </p>
        <div className="divide-y divide-border/40">
          {CATEGORY_ITEMS.map((item) => (
            <div key={item.key} className="flex items-center justify-between py-2.5 gap-3">
              <div>
                <p className="text-xs font-semibold text-foreground">{item.label}</p>
                <p className="text-[11px] text-muted-foreground">{item.desc}</p>
              </div>
              <Switch
                checked={prefs.categories[item.key]}
                onCheckedChange={(v) =>
                  setPrefs((p) => ({
                    ...p,
                    categories: { ...p.categories, [item.key]: v },
                  }))
                }
              />
            </div>
          ))}
        </div>
      </div>

      <div className="flex justify-end">
        <Button
          onClick={handleSave}
          disabled={updatePrefs.isPending}
          className="gap-2 h-9 px-5 rounded-lg text-xs font-semibold"
        >
          {updatePrefs.isPending ? <Loader2 className="size-3.5 animate-spin" /> : <Check className="size-3.5" />}
          {t('Save Preferences')}
        </Button>
      </div>
    </div>
  )
}
