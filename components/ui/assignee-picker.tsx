'use client'

import React, { useMemo, useState } from 'react'
import { Check, ChevronDown, Search, X } from 'lucide-react'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { cn } from '@/lib/utils'

export interface AssigneeUser {
  id: number | string
  firstname?: string | null
  lastname?: string | null
  name?: string | null
  email?: string | null
  avatar?: string | null
  initials?: string | null
}

function getAvatarUrl(avatar?: string | null) {
  if (!avatar) return ''
  if (avatar.startsWith('http') || avatar.startsWith('/')) return avatar
  return `/avatars/${avatar}`
}

function getDisplayName(user: AssigneeUser) {
  const full = `${user.firstname || ''} ${user.lastname || ''}`.trim()
  return full || user.name?.trim() || user.email || `User #${user.id}`
}

function getInitials(user: AssigneeUser) {
  if (user.initials) return user.initials
  const f = user.firstname?.replace(/\[RESIGN\]\s*/i, '').replace(/\s*\([^)]*\).*/g, '').trim() || ''
  const l = user.lastname?.replace(/\s*\([^)]*\).*/g, '').trim() || ''
  if (f || l) return `${f.charAt(0)}${l ? l.charAt(0) : ''}`.toUpperCase()
  const name = user.name?.trim() || ''
  if (name) {
    const parts = name.split(/\s+/)
    return `${parts[0]?.charAt(0) || ''}${parts[1]?.charAt(0) || ''}`.toUpperCase() || 'U'
  }
  return 'U'
}

export interface AssigneePickerProps {
  users: AssigneeUser[]
  selectedIds: Array<number | string>
  onChange: (ids: number[]) => void
  mode?: 'multiple' | 'single'
  searchPlaceholder?: string
  emptyText?: string
  notFoundText?: string
  maxHeightClass?: string
  showSelectedChips?: boolean
  className?: string
}

/**
 * Searchable user assignee checklist with clear checkmarks, selected chips,
 * and toggle-to-unassign behavior for both single and multiple selection.
 */
export function AssigneePicker({
  users,
  selectedIds,
  onChange,
  mode = 'multiple',
  searchPlaceholder = 'Cari assignee...',
  emptyText = 'Tidak ada member',
  notFoundText = 'Tidak ada user ditemukan',
  maxHeightClass = 'max-h-44',
  showSelectedChips = true,
  className,
}: AssigneePickerProps) {
  const [query, setQuery] = useState('')

  const normalizedSelected = useMemo(
    () =>
      Array.from(
        new Set(
          (selectedIds || [])
            .map((id) => Number(id))
            .filter((id) => !Number.isNaN(id) && id > 0)
        )
      ),
    [selectedIds]
  )

  const selectedSet = useMemo(() => new Set(normalizedSelected), [normalizedSelected])

  const selectedUsers = useMemo(
    () => (users || []).filter((u) => selectedSet.has(Number(u.id))),
    [users, selectedSet]
  )

  const filteredUsers = useMemo(() => {
    const list = Array.isArray(users) ? users : []
    const q = query.trim().toLowerCase()
    if (!q) return list
    return list.filter((u) => {
      const text = `${getDisplayName(u)} ${u.email || ''}`.toLowerCase()
      return text.includes(q)
    })
  }, [users, query])

  const toggleUser = (rawId: number | string) => {
    const id = Number(rawId)
    if (Number.isNaN(id) || id <= 0) return

    const isSelected = selectedSet.has(id)
    if (mode === 'single') {
      onChange(isSelected ? [] : [id])
      return
    }

    if (isSelected) {
      onChange(normalizedSelected.filter((x) => x !== id))
    } else {
      onChange([...normalizedSelected, id])
    }
  }

  return (
    <div className={cn('w-full min-w-0 max-w-full space-y-2', className)}>
      {showSelectedChips && selectedUsers.length > 0 && (
        <div className="flex flex-wrap gap-1.5 w-full min-w-0 max-h-20 overflow-y-auto pr-0.5">
          {selectedUsers.map((u) => {
            const name = getDisplayName(u)
            return (
              <Badge
                key={u.id}
                variant="secondary"
                className="max-w-full min-w-0 gap-1.5 pr-1 py-0.5 text-xs font-medium border border-primary/25 bg-primary/10 text-foreground"
              >
                <Avatar className="size-4 shrink-0">
                  <AvatarImage src={getAvatarUrl(u.avatar)} />
                  <AvatarFallback className="text-[8px] font-bold">
                    {getInitials(u)}
                  </AvatarFallback>
                </Avatar>
                <span className="max-w-[140px] truncate">{name}</span>
                <button
                  type="button"
                  onClick={() => toggleUser(u.id)}
                  aria-label={`Hapus ${name}`}
                  className="shrink-0 rounded-full p-0.5 text-muted-foreground hover:bg-destructive/15 hover:text-destructive transition-colors"
                >
                  <X className="size-3" />
                </button>
              </Badge>
            )
          })}
        </div>
      )}

      <div className="relative">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground" />
        <Input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={searchPlaceholder}
          className="h-8 pl-8 pr-7 text-xs bg-background"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery('')}
            aria-label="Bersihkan pencarian"
            className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-0.5 text-muted-foreground hover:text-foreground"
          >
            <X className="size-3" />
          </button>
        )}
      </div>

      <div
        className={cn(
          'w-full min-w-0 overflow-y-auto overflow-x-hidden rounded-md border border-border p-1.5 space-y-1 bg-muted/20',
          maxHeightClass
        )}
      >
        {!Array.isArray(users) || users.length === 0 ? (
          <p className="text-xs text-muted-foreground text-center py-3">{emptyText}</p>
        ) : filteredUsers.length === 0 ? (
          <p className="text-xs text-muted-foreground text-center py-3">{notFoundText}</p>
        ) : (
          filteredUsers.map((u) => {
            const uid = Number(u.id)
            const isSelected = selectedSet.has(uid)
            const displayName = getDisplayName(u)
            return (
              <button
                key={u.id}
                type="button"
                role="checkbox"
                aria-checked={isSelected}
                onClick={() => toggleUser(uid)}
                className={cn(
                  'w-full min-w-0 overflow-hidden flex items-center justify-between gap-2 p-1.5 rounded-md text-left transition-colors text-xs cursor-pointer',
                  isSelected
                    ? 'bg-primary/15 border border-primary/40 text-foreground'
                    : 'border border-transparent hover:bg-muted/70 text-foreground'
                )}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className={cn(
                      'flex size-4 shrink-0 items-center justify-center rounded-[4px] border transition-colors',
                      isSelected
                        ? 'bg-primary border-primary text-primary-foreground shadow-xs'
                        : 'border-muted-foreground/40 bg-background/80'
                    )}
                  >
                    {isSelected && <Check className="size-3 stroke-[3]" />}
                  </span>
                  <Avatar className="size-6 shrink-0">
                    <AvatarImage src={getAvatarUrl(u.avatar)} />
                    <AvatarFallback className="text-[10px] font-semibold">
                      {getInitials(u)}
                    </AvatarFallback>
                  </Avatar>
                  <div className="min-w-0 flex-1">
                    <div className={cn('truncate', isSelected ? 'font-semibold' : 'font-medium')}>
                      {displayName}
                    </div>
                  </div>
                </div>
                {isSelected && (
                  <span className="shrink-0 text-[10px] font-semibold text-primary px-1.5 py-0.5 rounded bg-primary/10">
                    Dipilih
                  </span>
                )}
              </button>
            )
          })
        )}
      </div>
    </div>
  )
}

export interface SingleAssigneeSelectProps {
  users: AssigneeUser[]
  value: string
  onChange: (value: string) => void
  placeholder?: string
  searchPlaceholder?: string
  className?: string
}

/**
 * Searchable single-assignee popover with checkmark and click-to-unassign.
 */
export function SingleAssigneeSelect({
  users,
  value,
  onChange,
  placeholder = 'Select member',
  searchPlaceholder = 'Cari anggota tim...',
  className,
}: SingleAssigneeSelectProps) {
  const [open, setOpen] = useState(false)
  const selectedId = value ? Number(value) : 0
  const selectedUser = useMemo(
    () => (users || []).find((u) => Number(u.id) === selectedId),
    [users, selectedId]
  )

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        type="button"
        className={cn(
          'flex h-9 w-full items-center justify-between gap-2 rounded-md border border-input bg-background px-3 py-1.5 text-xs text-foreground shadow-xs transition-colors hover:bg-accent/40 focus:outline-none focus:ring-1 focus:ring-ring',
          className
        )}
      >
        <span className="flex items-center gap-2 min-w-0 truncate">
          {selectedUser ? (
            <>
              <Avatar className="size-4 shrink-0">
                <AvatarImage src={getAvatarUrl(selectedUser.avatar)} />
                <AvatarFallback className="text-[8px] font-bold">
                  {getInitials(selectedUser)}
                </AvatarFallback>
              </Avatar>
              <span className="truncate font-medium">{getDisplayName(selectedUser)}</span>
            </>
          ) : (
            <span className="text-muted-foreground">{placeholder}</span>
          )}
        </span>
        <span className="flex items-center gap-1 shrink-0">
          {selectedUser && (
            <span
              role="button"
              tabIndex={0}
              aria-label="Hapus assignee"
              onClick={(e) => {
                e.preventDefault()
                e.stopPropagation()
                onChange('')
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  e.stopPropagation()
                  onChange('')
                }
              }}
              className="rounded-full p-0.5 text-muted-foreground hover:bg-destructive/15 hover:text-destructive"
            >
              <X className="size-3" />
            </span>
          )}
          <ChevronDown className="size-3.5 text-muted-foreground" />
        </span>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-72 p-2">
        <AssigneePicker
          users={users}
          selectedIds={selectedId > 0 ? [selectedId] : []}
          mode="single"
          showSelectedChips={false}
          searchPlaceholder={searchPlaceholder}
          maxHeightClass="max-h-52"
          onChange={(ids) => {
            onChange(ids.length > 0 ? String(ids[0]) : '')
            setOpen(false)
          }}
        />
      </PopoverContent>
    </Popover>
  )
}
