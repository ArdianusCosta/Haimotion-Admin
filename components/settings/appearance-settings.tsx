'use client'

import React, { useEffect, useState } from 'react'
import { Check, Palette, Monitor, Layout, Globe } from 'lucide-react'
import { useQueryClient } from '@tanstack/react-query'
import { useLanguage } from '@/components/language-provider'
import { toast } from 'sonner'

const THEMES = [
  { id: 'light', label: 'Light', preview: 'bg-zinc-100' },
  { id: 'dark', label: 'Dark', preview: 'bg-zinc-900' },
  { id: 'system', label: 'System', preview: 'bg-gradient-to-br from-zinc-100 to-zinc-900' },
  { id: 'hacker', label: 'Hacker', preview: 'bg-emerald-950 border border-emerald-500/40' },
  { id: 'cewek', label: 'Rose Pink', preview: 'bg-pink-950 border border-pink-400/40' },
] as const

const COLOR_PRESETS = [
  { id: 'Zinc', swatch: 'bg-zinc-600' },
  { id: 'Rose', swatch: 'bg-rose-500' },
  { id: 'Blue', swatch: 'bg-blue-500' },
  { id: 'Green', swatch: 'bg-emerald-500' },
  { id: 'Orange', swatch: 'bg-orange-500' },
] as const

const RADIUS_OPTIONS = ['0', '0.3', '0.5', '0.75', '1.0'] as const
const SIDEBAR_STYLES = ['sidebar', 'floating', 'icon', 'offcanvas'] as const

export function AppearanceSettings() {
  const { t, language, setLanguage } = useLanguage()
  const queryClient = useQueryClient()

  const [themeMode, setThemeMode] = useState('system')
  const [themeColor, setThemeColor] = useState('Orange')
  const [themeRadius, setThemeRadius] = useState('0.5')
  const [sidebarStyle, setSidebarStyle] = useState('sidebar')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (typeof window !== 'undefined') {
      setThemeMode(localStorage.getItem('pref_theme_mode') || 'system')
      setThemeColor(localStorage.getItem('pref_theme_color') || 'Orange')
      setThemeRadius(localStorage.getItem('pref_theme_radius') || '0.5')
      setSidebarStyle(localStorage.getItem('pref_sidebar_style') || 'sidebar')
    }

    let active = true
    fetch('/api/user/preferences', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data?.preference) return
        const p = data.preference
        if (p.theme_mode) setThemeMode(p.theme_mode)
        if (p.theme_color) setThemeColor(p.theme_color)
        if (p.theme_radius) setThemeRadius(p.theme_radius)
        if (p.sidebar_style) setSidebarStyle(p.sidebar_style)
      })
      .catch(() => {})

    return () => {
      active = false
    }
  }, [])

  const updatePref = async (key: string, value: string, localSetter: (v: string) => void) => {
    localSetter(value)
    if (typeof window !== 'undefined') {
      localStorage.setItem(`pref_${key}`, value)
      window.dispatchEvent(new CustomEvent('user-preferences-updated', { detail: { [key]: value } }))
    }

    setSaving(true)
    try {
      const res = await fetch('/api/user/preferences', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ [key]: value }),
      })
      if (!res.ok) throw new Error('Failed to save preference')
      queryClient.invalidateQueries({ queryKey: ['user-preferences'] })
      toast.success('Preferensi tampilan disimpan')
    } catch {
      toast.error('Gagal menyimpan preferensi ke server')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="rounded-xl border border-border bg-card shadow-sm">
      <div className="border-b border-border p-5 flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold flex items-center gap-2">
            <Palette className="size-4 text-primary" />
            {t('Theme Preferences')}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {t('Customize the look and feel of your dashboard.')}
          </p>
        </div>
        {saving && <span className="text-xs text-muted-foreground">Menyimpan...</span>}
      </div>

      <div className="p-5 space-y-6">
        {/* Interface Theme */}
        <div>
          <h3 className="mb-3 text-sm font-medium flex items-center gap-2">
            <Monitor className="size-4 text-muted-foreground" />
            {t('Interface Theme')}
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            {THEMES.map((theme) => {
              const active = themeMode === theme.id
              return (
                <button
                  key={theme.id}
                  type="button"
                  onClick={() => updatePref('theme_mode', theme.id, setThemeMode)}
                  className="flex flex-col items-center gap-2 group cursor-pointer"
                >
                  <div
                    className={`aspect-video w-full rounded-lg border-2 p-1 transition-all ${
                      active ? 'border-primary ring-2 ring-primary/20' : 'border-border group-hover:border-primary/50'
                    }`}
                  >
                    <div className={`h-full w-full rounded-md ${theme.preview}`} />
                  </div>
                  <span className={`text-xs font-medium ${active ? 'text-primary font-semibold' : 'text-foreground'}`}>
                    {theme.label}
                  </span>
                </button>
              )
            })}
          </div>
        </div>

        {/* Accent Color */}
        <div>
          <h3 className="mb-3 text-sm font-medium">{t('Accent Color')}</h3>
          <div className="flex flex-wrap gap-3">
            {COLOR_PRESETS.map((color) => {
              const active = themeColor === color.id
              return (
                <button
                  key={color.id}
                  type="button"
                  onClick={() => updatePref('theme_color', color.id, setThemeColor)}
                  className={`flex items-center gap-2 px-3 py-2 rounded-full border text-xs font-medium transition-all cursor-pointer ${
                    active ? 'border-primary bg-primary/10 text-primary' : 'border-border hover:border-primary/50'
                  }`}
                >
                  <span className={`size-4 rounded-full flex items-center justify-center ${color.swatch}`}>
                    {active && <Check className="size-2.5 text-white" />}
                  </span>
                  <span>{color.id}</span>
                </button>
              )
            })}
          </div>
        </div>

        {/* Radius & Sidebar Style */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
          <div>
            <h3 className="mb-3 text-sm font-medium">Corner Radius</h3>
            <div className="grid grid-cols-5 gap-2">
              {RADIUS_OPTIONS.map((rad) => (
                <button
                  key={rad}
                  type="button"
                  onClick={() => updatePref('theme_radius', rad, setThemeRadius)}
                  className={`py-2 rounded-md border text-xs font-medium transition-colors cursor-pointer ${
                    themeRadius === rad
                      ? 'border-primary bg-primary/10 text-primary'
                      : 'border-border hover:bg-muted'
                  }`}
                >
                  {rad}
                </button>
              ))}
            </div>
          </div>

          <div>
            <h3 className="mb-3 text-sm font-medium flex items-center gap-2">
              <Layout className="size-4 text-muted-foreground" />
              Sidebar Style
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {SIDEBAR_STYLES.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => updatePref('sidebar_style', s, setSidebarStyle)}
                  className={`py-2 rounded-md border text-xs font-medium capitalize transition-colors cursor-pointer ${
                    sidebarStyle === s
                      ? 'border-primary bg-primary/10 text-primary'
                      : 'border-border hover:bg-muted'
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Language */}
        <div>
          <h3 className="mb-3 text-sm font-medium flex items-center gap-2">
            <Globe className="size-4 text-muted-foreground" />
            Language / Bahasa
          </h3>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                setLanguage('id')
                toast.success('Bahasa diubah ke Indonesia')
              }}
              className={`px-4 py-2 rounded-lg border text-xs font-medium cursor-pointer ${
                language === 'id' ? 'border-primary bg-primary/10 text-primary' : 'border-border hover:bg-muted'
              }`}
            >
              Bahasa Indonesia
            </button>
            <button
              type="button"
              onClick={() => {
                setLanguage('en')
                toast.success('Language changed to English')
              }}
              className={`px-4 py-2 rounded-lg border text-xs font-medium cursor-pointer ${
                language === 'en' ? 'border-primary bg-primary/10 text-primary' : 'border-border hover:bg-muted'
              }`}
            >
              English
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
