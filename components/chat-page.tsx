'use client'

import React, { useState, useEffect, useRef, useCallback } from 'react'
import { MessageCircle, MoreHorizontal, Paperclip, Phone, Search, Send, Smile, Video, UserPlus, Reply, Download, X, Check, CheckCheck, Clock, ChevronLeft, User, Mail, FileText, ExternalLink, Copy, Shield, UserCheck, UserX, PanelRight, Users, Plus, Settings, Pencil, Trash2, Undo2, Ban, Archive, RotateCcw, Loader2, Pin, PinOff } from 'lucide-react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Skeleton } from '@/components/ui/skeleton'
import { Badge } from '@/components/ui/badge'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { cleanUserName } from '@/lib/utils'
import {
  getConversations,
  getMessages,
  sendMessage,
  createCallSession,
  searchUsers,
  getOrCreateThread,
  triggerTyping,
  markThreadAsRead,
  getGroupMessages,
  sendGroupMessage,
  markGroupAsRead,
  triggerGroupTyping,
  editChatMessage,
  unsendChatMessage,
  deleteChatMessage,
  endChatThread,
  reopenChatThread,
  togglePinConversation
} from '@/app/actions/chat'
import { pusherClient } from '@/lib/pusher-client'
import { useChatPresence, formatLastSeen } from '@/hooks/use-chat-presence'
import { TwoFingerSwipeBubble } from '@/components/chat/two-finger-swipe-bubble'
import { ConfirmDeleteDialog } from '@/components/ui/confirm-delete-dialog'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { LiveKitCallUI } from './livekit-call'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { toast } from 'sonner'
import { UserProfileSheet } from '@/components/chat/user-profile-sheet'
import { CreateGroupDialog } from '@/components/chat/create-group-dialog'
import { GroupSettingsSheet } from '@/components/chat/group-settings-sheet'

function getDateKey(dateInput: string | Date): string {
  const d = new Date(dateInput)
  if (Number.isNaN(d.getTime())) return ''
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function formatChatDateLabel(dateInput: string | Date): string {
  const d = new Date(dateInput)
  if (Number.isNaN(d.getTime())) return ''
  const now = new Date()
  const todayKey = getDateKey(now)
  const yesterday = new Date(now)
  yesterday.setDate(now.getDate() - 1)
  const yesterdayKey = getDateKey(yesterday)
  const targetKey = getDateKey(d)
  const fullDate = d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })
  if (targetKey === todayKey) return `Hari ini · ${fullDate}`
  if (targetKey === yesterdayKey) return `Kemarin · ${fullDate}`
  return fullDate
}

function formatMessageDateTime(dateInput: string | Date): string {
  const d = new Date(dateInput)
  if (Number.isNaN(d.getTime())) return ''
  const datePart = d.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' })
  const timePart = d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })
  return `${datePart}, ${timePart}`
}

function formatSidebarDateTime(dateInput: string | Date): string {
  const d = new Date(dateInput)
  if (Number.isNaN(d.getTime())) return ''
  if (getDateKey(d) === getDateKey(new Date())) {
    return d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })
  }
  return d.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' })
}

export function ChatPage({ onStartCall }: { onStartCall?: (threadId: number, type: 'voice' | 'video', isGroup?: boolean, groupId?: number) => void }) {
  const [currentUser, setCurrentUser] = useState<any>(null)
  const [activeThreadId, setActiveThreadId] = useState<number | null>(null)
  const [activeChatKey, setActiveChatKey] = useState<string | null>(null)
  const [chatFilter, setChatFilter] = useState<'all' | 'direct' | 'group'>('all')
  const [isCreateGroupOpen, setIsCreateGroupOpen] = useState(false)
  const [isGroupSettingsOpen, setIsGroupSettingsOpen] = useState(false)
  const [message, setMessage] = useState('')
  const [isProfileSheetOpen, setIsProfileSheetOpen] = useState(false)
  const [isDetailsPanelOpen, setIsDetailsPanelOpen] = useState(true)
  const queryClient = useQueryClient()
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const { onlineUsers, lastSeenMap } = useChatPresence(currentUser?.id, true)
  const [isTyping, setIsTyping] = useState(false)
  const [typingUserName, setTypingUserName] = useState('')
  const typingTimeoutRef = useRef<NodeJS.Timeout | null>(null)
  const lastTypingTime = useRef<number>(0)
  
  // Call State (Lifted to Dashboard)

  // Search State
  const searchInputRef = useRef<HTMLInputElement>(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [searchResults, setSearchResults] = useState<any[]>([])
  const [isSearching, setIsSearching] = useState(false)
  const [isChatSearching, setIsChatSearching] = useState(false)
  const [chatSearchQuery, setChatSearchQuery] = useState('')

  // Upload/Emoji State
  const [isUploading, setIsUploading] = useState(false)
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [showEmojiPicker, setShowEmojiPicker] = useState(false)
  const emojis = ['👍', '❤️', '😂', '🔥', '✅', '👀', '✨', '🙌']

  // Reply & Message Management State
  const [replyingToMessage, setReplyingToMessage] = useState<any | null>(null)
  const [editingMessage, setEditingMessage] = useState<any | null>(null)
  const [messageToDelete, setMessageToDelete] = useState<any | null>(null)
  const [messageToUnsend, setMessageToUnsend] = useState<any | null>(null)
  const [isEndChatDialogOpen, setIsEndChatDialogOpen] = useState(false)

  // Image Modal State
  const [selectedImage, setSelectedImage] = useState<string | null>(null)

  // Mobile List State
  const [isMobileListVisible, setIsMobileListVisible] = useState(false)
  
  useEffect(() => {
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      setIsMobileListVisible(true)
    }
  }, [])

  useEffect(() => {
    const savedUser = localStorage.getItem('auth_user')
    if (savedUser) {
      const user = JSON.parse(savedUser)
      user.id = parseInt(user.id, 10)
      setCurrentUser(user)
    }
  }, [])

  const { data: conversations = [], isLoading: isLoadingConversations, refetch: refetchConversations } = useQuery({
    queryKey: ['conversations', currentUser?.id],
    queryFn: () => getConversations(currentUser!.id),
    enabled: !!currentUser?.id,
  })

  // Explicit conversation only: NO auto-selection on Desktop or Mobile
  const activeConversation = (activeChatKey || activeThreadId)
    ? (conversations.find((c: any) => c.key === activeChatKey || c.id === activeThreadId) || null)
    : null

  // Reference hooks to eliminate race conditions and stale closures
  const activeConversationRef = useRef<any>(null)
  useEffect(() => {
    activeConversationRef.current = activeConversation
  }, [activeConversation])

  const isMobileListVisibleRef = useRef<boolean>(isMobileListVisible)
  useEffect(() => {
    isMobileListVisibleRef.current = isMobileListVisible
  }, [isMobileListVisible])

  // Strict function to mark only the currently active conversation as read
  const markActiveConversationAsRead = useCallback(async (convToRead?: any) => {
    const target = convToRead || activeConversationRef.current
    if (!target || !target.id) return
    if (typeof document !== 'undefined' && document.hidden) return
    if (isMobileListVisibleRef.current) return

    // Race condition guard: verify target is STILL the currently active conversation
    if (activeConversationRef.current?.id !== target.id || activeConversationRef.current?.type !== target.type) {
      return
    }

    try {
      if (target.type === 'group') {
        await markGroupAsRead(target.id)
      } else {
        await markThreadAsRead(target.id)
      }

      // Optimistically clear unread count for this target in conversations query
      queryClient.setQueryData(['conversations', currentUser?.id], (old: any[] = []) => {
        if (!old) return old
        return old.map((c: any) => {
          if (c.key === target.key || (c.id === target.id && c.type === target.type)) {
            return { ...c, unreadCount: 0 }
          }
          return c
        })
      })

      // Invalidate global unread count in navbar
      queryClient.invalidateQueries({ queryKey: ['unreadChatCount'] })
    } catch (err) {
      console.error('Failed to mark conversation as read:', err)
    }
  }, [currentUser?.id, queryClient])

  // Mark as read ONLY when user explicitly opens a conversation
  useEffect(() => {
    if (activeConversation && !isMobileListVisible && typeof document !== 'undefined' && !document.hidden) {
      markActiveConversationAsRead(activeConversation)
    }
  }, [activeConversation?.key, isMobileListVisible, markActiveConversationAsRead])

  // Listen to tab visibility & window focus: if user comes back to an active conversation, mark as read
  useEffect(() => {
    const handleVisibilityOrFocus = () => {
      if (typeof document !== 'undefined' && !document.hidden && activeConversationRef.current && !isMobileListVisibleRef.current) {
        markActiveConversationAsRead(activeConversationRef.current)
      }
    }
    document.addEventListener('visibilitychange', handleVisibilityOrFocus)
    window.addEventListener('focus', handleVisibilityOrFocus)
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus)
      window.removeEventListener('focus', handleVisibilityOrFocus)
    }
  }, [markActiveConversationAsRead])

  const { data: messages = [], isLoading: isLoadingMessages } = useQuery<any[]>({
    queryKey: ['messages', activeConversation?.key],
    queryFn: async (): Promise<any[]> => {
      if (!activeConversation) return []
      if (activeConversation.type === 'group') {
        return await getGroupMessages(activeConversation.id)
      }
      return await getMessages(activeConversation.id)
    },
    enabled: !!activeConversation,
  })

  // Debounced Search
  useEffect(() => {
    if (searchQuery.length < 2) {
      setSearchResults([])
      setIsSearching(false)
      return
    }
    const delayDebounceFn = setTimeout(async () => {
      if (currentUser?.id) {
        setIsSearching(true)
        const results = await searchUsers(searchQuery, currentUser.id)
        setSearchResults(results)
        setIsSearching(false)
      }
    }, 500)

    return () => clearTimeout(delayDebounceFn)
  }, [searchQuery, currentUser])

  const handleStartChatWithUser = async (userId: number) => {
    if (!currentUser) return
    const selectedUser = searchResults.find((u: any) => Number(u.id) === Number(userId))
    const thread = await getOrCreateThread(currentUser.id, userId)
    await refetchConversations()
    if (thread?.id && selectedUser) {
      const threadKey = `thread-${thread.id}`
      queryClient.setQueryData(['conversations', currentUser.id], (old: any[] = []) => {
        if (old.some((c: any) => c.key === threadKey)) return old
        const displayName = `${selectedUser.firstname || ''} ${selectedUser.lastname || ''}`.trim() || 'User'
        const initials = `${selectedUser.firstname?.[0] || ''}${selectedUser.lastname?.[0] || ''}`.toUpperCase() || 'U'
        return [
          {
            id: thread.id,
            key: threadKey,
            type: 'thread',
            name: displayName,
            initials,
            avatar: selectedUser.avatar,
            preview: 'No messages yet',
            time: new Date().toISOString(),
            otherUserId: Number(selectedUser.id),
            email: selectedUser.email || '',
            role: 'Team Member',
            status: 'active',
            unreadCount: 0,
          },
          ...old,
        ]
      })
    }
    setActiveChatKey(`thread-${thread.id}`)
    setActiveThreadId(thread.id)
    setSearchQuery('')
    setSearchResults([])
  }

  // Realtime Pusher subscription
  useEffect(() => {
    if (!currentUser) return

    const personalChannelName = `private-user-${currentUser.id}`
    const personalChannel = pusherClient.subscribe(personalChannelName)

    // Listen on personal channel for incoming messages from ANY thread
    const onPersonalChatMessage = (data: any) => {
      const currentActive = activeConversationRef.current
      const isCurrentActiveThread = currentActive && currentActive.type === 'thread' && currentActive.id === data.threadId

      // If belongs to currently open active thread, append to messages
      if (isCurrentActiveThread) {
        queryClient.setQueryData(['messages', currentActive.key], (oldData: any[] = []) => {
          if (oldData.find((m: any) => m.id === data.message.id)) return oldData
          return [...oldData, data.message]
        })
        setTimeout(() => scrollToBottom(), 50)

        // ONLY mark as read if currently looking at this active conversation
        if (typeof document !== 'undefined' && !document.hidden && !isMobileListVisibleRef.current) {
          markActiveConversationAsRead(currentActive)
        }
      }

      // Update sidebar conversation preview and unread count in real-time
      queryClient.setQueryData(['conversations', currentUser.id], (oldConversations: any[] = []) => {
        return (oldConversations || []).map((c: any) => {
          if (c.id === data.threadId && c.type === 'thread') {
            const isViewing = isCurrentActiveThread && typeof document !== 'undefined' && !document.hidden && !isMobileListVisibleRef.current
            return {
              ...c,
              preview: data.message?.message_content || (data.message?.attachment ? 'Sent an attachment' : 'New message'),
              time: data.message?.created_at || new Date().toISOString(),
              unreadCount: isViewing ? 0 : (c.unreadCount || 0) + 1
            }
          }
          return c
        }).sort((a: any, b: any) => new Date(b.time || 0).getTime() - new Date(a.time || 0).getTime())
      })
    }
    personalChannel.bind('chat:message', onPersonalChatMessage)

    const onPersonalMessageUpdated = (data: any) => {
      const key = `thread-${data.thread_id}`
      queryClient.setQueryData(['messages', key], (oldData: any[] = []) =>
        (oldData || []).map((m: any) =>
          m.id === data.id ? { ...m, message_content: data.message_content, is_edited: true, edited_at: data.edited_at } : m
        )
      )
    }
    const onPersonalMessageUnsent = (data: any) => {
      const key = `thread-${data.thread_id}`
      queryClient.setQueryData(['messages', key], (oldData: any[] = []) =>
        (oldData || []).map((m: any) =>
          m.id === data.id ? { ...m, is_unsent: true, unsent_at: data.unsent_at, message_content: '', attachment: null } : m
        )
      )
      queryClient.invalidateQueries({ queryKey: ['conversations', currentUser.id] })
    }
    const onPersonalMessageDeleted = (data: any) => {
      const key = `thread-${data.thread_id}`
      queryClient.setQueryData(['messages', key], (oldData: any[] = []) =>
        (oldData || []).filter((m: any) => m.id !== data.id)
      )
      queryClient.invalidateQueries({ queryKey: ['conversations', currentUser.id] })
    }
    const onPersonalThreadStatus = (data: any) => {
      queryClient.setQueryData(['conversations', currentUser.id], (old: any[] = []) =>
        (old || []).map((c: any) =>
          c.type === 'thread' && c.id === data.threadId
            ? { ...c, threadStatus: data.status, endedBy: data.endedBy ?? null }
            : c
        )
      )
    }

    personalChannel.bind('chat:message-updated', onPersonalMessageUpdated)
    personalChannel.bind('chat:message-unsent', onPersonalMessageUnsent)
    personalChannel.bind('chat:message-deleted', onPersonalMessageDeleted)
    personalChannel.bind('chat:thread-status', onPersonalThreadStatus)

    let channel: any = null
    let channelName = ''

    if (activeConversation) {
      channelName = activeConversation.type === 'group'
        ? `private-group-${activeConversation.id}`
        : `private-thread-${activeConversation.id}`
      channel = pusherClient.subscribe(channelName)

      channel.bind('message:created', (newMessage: any) => {
        queryClient.setQueryData(['messages', activeConversation.key], (oldData: any[] = []) => {
          if (oldData.find((m: any) => m.id === newMessage.id)) return oldData

          // If this message was sent by current user, replace pending optimistic message
          if (newMessage.sender_id === currentUser.id) {
            const hasTemp = oldData.some((m: any) => typeof m.id === 'string' && m.id.startsWith('temp-'))
            if (hasTemp) {
              let replaced = false
              return oldData.map((m: any) => {
                if (!replaced && typeof m.id === 'string' && m.id.startsWith('temp-') && m.message_content === newMessage.message_content) {
                  replaced = true
                  return newMessage
                }
                return m
              })
            }
          }
          return [...oldData, newMessage]
        })
        setTimeout(() => scrollToBottom(), 50)

        // Instant sidebar preview update without re-querying the whole database
        queryClient.setQueryData(['conversations', currentUser.id], (oldConversations: any[] = []) => {
          return oldConversations.map((c: any) => {
            if (c.key === activeConversation.key || c.id === activeConversation.id) {
              return {
                ...c,
                preview: newMessage.message_content || (newMessage.attachment ? 'Sent an attachment' : 'New message'),
                time: newMessage.created_at || new Date().toISOString()
              }
            }
            return c
          }).sort((a: any, b: any) => new Date(b.time || 0).getTime() - new Date(a.time || 0).getTime())
        })
        
        // If the message is from someone else, only mark as read if currently looking at this active conversation
        if (newMessage.sender_id !== currentUser.id) {
          const currentActive = activeConversationRef.current
          if (currentActive && typeof document !== 'undefined' && !document.hidden && !isMobileListVisibleRef.current) {
            markActiveConversationAsRead(currentActive)
          }
        }
      })

      channel.bind('typing', (data: any) => {
        if (data.senderId !== currentUser.id) {
          setIsTyping(true)
          setTypingUserName(data.senderName || '')
          if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current)
          typingTimeoutRef.current = setTimeout(() => {
            setIsTyping(false)
            setTypingUserName('')
          }, 3000)
          scrollToBottom()
        }
      })

      if (activeConversation.type === 'thread') {
        channel.bind('thread:read', (data: any) => {
          queryClient.setQueryData(['messages', activeConversation.key], (oldData: any) => {
            if (!oldData) return oldData
            return oldData.map((m: any) => {
              if (data.readerId !== currentUser.id && m.sender_id === currentUser.id) {
                return { ...m, is_read: true }
              }
              if (data.readerId === currentUser.id && m.sender_id !== currentUser.id) {
                return { ...m, is_read: true }
              }
              return m
            })
          })
        })

        channel.bind('thread:status', (data: any) => {
          queryClient.setQueryData(['conversations', currentUser.id], (old: any[] = []) =>
            (old || []).map((c: any) =>
              c.type === 'thread' && c.id === data.threadId
                ? { ...c, threadStatus: data.status, endedBy: data.endedBy ?? null }
                : c
            )
          )
        })
      } else {
        channel.bind('group:read', (data: any) => {
          if (!data?.userId) return
          queryClient.setQueryData(['messages', activeConversation.key], (oldData: any[] = []) =>
            (oldData || []).map((m: any) => {
              if (m.sender_id === data.userId) return m
              const msgTime = m.created_at ? new Date(m.created_at).getTime() : 0
              const readTime = data.lastReadAt ? new Date(data.lastReadAt).getTime() : Date.now()
              if (readTime < msgTime) return m
              const existingReadBy = Array.isArray(m.read_by) ? m.read_by : []
              if (existingReadBy.some((r: any) => r.id === data.userId)) return m
              return {
                ...m,
                read_by: [
                  ...existingReadBy,
                  { id: data.userId, name: data.name || 'Anggota', avatar: data.avatar || null, last_read_at: data.lastReadAt }
                ]
              }
            })
          )
        })
      }

      const onGroupDeleted = (data: any) => {
        queryClient.setQueryData(['conversations', currentUser.id], (old: any[] = []) =>
          (old || []).filter((c: any) => !(c.type === 'group' && c.id === data.groupId))
        )
        if (activeConversationRef.current?.type === 'group' && activeConversationRef.current?.id === data.groupId) {
          setActiveChatKey(null)
          setActiveThreadId(null)
          setIsGroupSettingsOpen(false)
        }
      }

      const onThreadDeleted = (data: any) => {
        queryClient.setQueryData(['conversations', currentUser.id], (old: any[] = []) =>
          (old || []).filter((c: any) => !(c.type === 'thread' && c.id === data.threadId))
        )
        if (activeConversationRef.current?.type === 'thread' && activeConversationRef.current?.id === data.threadId) {
          setActiveChatKey(null)
          setActiveThreadId(null)
        }
      }

      personalChannel.bind('group:deleted', onGroupDeleted)
      personalChannel.bind('chat:thread-deleted', onThreadDeleted)

      channel.bind('message:updated', (data: any) => {
        queryClient.setQueryData(['messages', activeConversation.key], (oldData: any[] = []) =>
          (oldData || []).map((m: any) =>
            m.id === data.id ? { ...m, message_content: data.message_content, is_edited: true, edited_at: data.edited_at } : m
          )
        )
      })

      channel.bind('message:unsent', (data: any) => {
        queryClient.setQueryData(['messages', activeConversation.key], (oldData: any[] = []) =>
          (oldData || []).map((m: any) =>
            m.id === data.id ? { ...m, is_unsent: true, unsent_at: data.unsent_at, message_content: '', attachment: null } : m
          )
        )
        queryClient.invalidateQueries({ queryKey: ['conversations', currentUser.id] })
      })

      channel.bind('message:deleted', (data: any) => {
        queryClient.setQueryData(['messages', activeConversation.key], (oldData: any[] = []) =>
          (oldData || []).filter((m: any) => m.id !== data.id)
        )
        queryClient.invalidateQueries({ queryKey: ['conversations', currentUser.id] })
      })
    }

    return () => {
      personalChannel.unbind('chat:message', onPersonalChatMessage)
      personalChannel.unbind('chat:message-updated', onPersonalMessageUpdated)
      personalChannel.unbind('chat:message-unsent', onPersonalMessageUnsent)
      personalChannel.unbind('chat:message-deleted', onPersonalMessageDeleted)
      personalChannel.unbind('chat:thread-status', onPersonalThreadStatus)
      if (channel && channelName) {
        channel.unbind('message:created')
        channel.unbind('message:updated')
        channel.unbind('message:unsent')
        channel.unbind('message:deleted')
        channel.unbind('call:incoming')
        channel.unbind('typing')
        channel.unbind('thread:read')
        channel.unbind('thread:status')
        channel.unbind('group:read')
        pusherClient.unsubscribe(channelName)
      }
      personalChannel.unbind('group:deleted')
      personalChannel.unbind('chat:thread-deleted')
    }
  }, [activeConversation?.key, currentUser, queryClient])

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }

  useEffect(() => {
    scrollToBottom()
  }, [messages])

  const sendMessageMutation = useMutation<any, Error, { text: string, attachmentUrl?: string, replyToId?: number, tempId?: string }>({
    mutationFn: async (data: { text: string, attachmentUrl?: string, replyToId?: number, tempId?: string }) => {
      if (!activeConversation) throw new Error("No active conversation")
      if (activeConversation.type === 'group') {
        return await sendGroupMessage(activeConversation.id, currentUser!.id, data.text, data.attachmentUrl)
      }
      return await sendMessage(activeConversation.id, currentUser!.id, data.text, data.attachmentUrl, data.replyToId)
    },
    onSuccess: (newMessage, variables) => {
      queryClient.setQueryData(['messages', activeConversation?.key], (oldData: any[] = []) => {
        if (!oldData) return [newMessage]
        const exists = oldData.some((m: any) => m.id === newMessage.id)
        if (exists) {
          return oldData.filter((m: any) => m.id !== variables.tempId)
        }
        return oldData.map((m: any) => m.id === variables.tempId ? newMessage : m)
      })
      scrollToBottom()
    },
    onError: (err, variables) => {
      queryClient.setQueryData(['messages', activeConversation?.key], (oldData: any[] = []) => {
        return (oldData || []).filter((m: any) => m.id !== variables.tempId)
      })
      toast.error(err.message || "Gagal mengirim pesan")
    }
  })

  const editMessageMutation = useMutation({
    mutationFn: (data: { messageId: number; type: 'thread' | 'group'; content: string }) => editChatMessage(data),
    onSuccess: (res) => {
      if (res.success && res.data) {
        queryClient.setQueryData(['messages', activeConversation?.key], (oldData: any[] = []) =>
          (oldData || []).map((m: any) =>
            m.id === res.data!.id
              ? { ...m, message_content: res.data!.message_content, is_edited: true, edited_at: res.data!.edited_at }
              : m
          )
        )
        setEditingMessage(null)
        setMessage('')
        toast.success('Pesan berhasil diubah')
      } else {
        toast.error(res.error || 'Gagal mengedit pesan')
      }
    },
    onError: (err: any) => toast.error(err.message || 'Gagal mengedit pesan'),
  })

  const unsendMessageMutation = useMutation({
    mutationFn: (data: { messageId: number; type: 'thread' | 'group' }) => unsendChatMessage(data),
    onSuccess: (res) => {
      if (res.success && res.data) {
        queryClient.setQueryData(['messages', activeConversation?.key], (oldData: any[] = []) =>
          (oldData || []).map((m: any) =>
            m.id === res.data!.id ? { ...m, is_unsent: true, unsent_at: res.data!.unsent_at, message_content: '', attachment: null } : m
          )
        )
        queryClient.invalidateQueries({ queryKey: ['conversations', currentUser?.id] })
        setMessageToUnsend(null)
        toast.success('Pesan berhasil ditarik')
      } else {
        toast.error(res.error || 'Gagal menarik pesan')
      }
    },
    onError: (err: any) => toast.error(err.message || 'Gagal menarik pesan'),
  })

  const deleteMessageMutation = useMutation({
    mutationFn: (data: { messageId: number; type: 'thread' | 'group' }) => deleteChatMessage(data),
    onSuccess: (res) => {
      if (res.success && res.data) {
        queryClient.setQueryData(['messages', activeConversation?.key], (oldData: any[] = []) =>
          (oldData || []).filter((m: any) => m.id !== res.data!.id)
        )
        queryClient.invalidateQueries({ queryKey: ['conversations', currentUser?.id] })
        setMessageToDelete(null)
        toast.success('Pesan berhasil dihapus')
      } else {
        toast.error(res.error || 'Gagal menghapus pesan')
      }
    },
    onError: (err: any) => toast.error(err.message || 'Gagal menghapus pesan'),
  })

  const endThreadMutation = useMutation({
    mutationFn: (threadId: number) => endChatThread(threadId),
    onSuccess: (res) => {
      if (res.success) {
        const deletedId = activeConversation?.id
        queryClient.setQueryData(['conversations', currentUser?.id], (old: any[] = []) =>
          (old || []).filter((c: any) => !(c.type === 'thread' && c.id === deletedId))
        )
        setActiveChatKey(null)
        setActiveThreadId(null)
        setIsEndChatDialogOpen(false)
        toast.success('Percakapan telah diakhiri dan dihapus permanen')
      } else {
        toast.error(res.error || 'Gagal mengakhiri percakapan')
      }
    },
    onError: (err: any) => toast.error(err.message || 'Gagal mengakhiri percakapan'),
  })

  const togglePinMutation = useMutation({
    mutationFn: (input: { type: 'thread' | 'group'; id: number }) => togglePinConversation(input),
    onSuccess: (res, vars) => {
      if (res.success) {
        queryClient.setQueryData(['conversations', currentUser?.id], (old: any[] = []) => {
          const updated = (old || []).map((c: any) =>
            c.type === vars.type && c.id === vars.id ? { ...c, isPinned: res.isPinned } : c
          )
          return [...updated].sort((a: any, b: any) => {
            if (Boolean(a.isPinned) !== Boolean(b.isPinned)) return a.isPinned ? -1 : 1
            return new Date(b.time || 0).getTime() - new Date(a.time || 0).getTime()
          })
        })
        toast.success(res.isPinned ? 'Percakapan disematkan (Pin)' : 'Pin percakapan dilepas')
      } else {
        toast.error(res.error || 'Gagal mengubah pin percakapan')
      }
    },
    onError: (err: any) => toast.error(err.message || 'Gagal mengubah pin percakapan'),
  })

  const reopenThreadMutation = useMutation({
    mutationFn: (threadId: number) => reopenChatThread(threadId),
    onSuccess: (res) => {
      if (res.success) {
        queryClient.setQueryData(['conversations', currentUser?.id], (old: any[] = []) =>
          (old || []).map((c: any) =>
            c.type === 'thread' && c.id === activeConversation?.id
              ? { ...c, threadStatus: 'active', endedBy: null }
              : c
          )
        )
        toast.success('Percakapan dibuka kembali')
      } else {
        toast.error(res.error || 'Gagal membuka kembali percakapan')
      }
    },
    onError: (err: any) => toast.error(err.message || 'Gagal membuka kembali percakapan'),
  })

  async function handleSendMessage() {
    if (sendMessageMutation.isPending || editMessageMutation.isPending || isUploading) return
    const value = message.trim()
    if (!activeConversation || !currentUser) return
    if (activeConversation.type === 'thread' && activeConversation.threadStatus === 'ended') {
      toast.error('Percakapan telah diakhiri. Buka kembali percakapan untuk mengirim pesan.')
      return
    }

    if (editingMessage) {
      if (!value) {
        toast.error('Pesan tidak boleh kosong')
        return
      }
      editMessageMutation.mutate({
        messageId: Number(editingMessage.id),
        type: activeConversation.type,
        content: value,
      })
      return
    }

    if (!value && !selectedFile) return

    let uploadedUrl: string | undefined = undefined

    if (selectedFile) {
      setIsUploading(true)
      toast.loading("Uploading file...", { id: "upload-toast" })
      try {
        const formData = new FormData()
        formData.append('file', selectedFile)
        formData.append('userId', currentUser.id.toString())
        
        const res = await fetch('/api/chat/upload', {
          method: 'POST',
          body: formData
        })
        const data = await res.json()
        
        if (data.success) {
          toast.success("File uploaded successfully", { id: "upload-toast" })
          uploadedUrl = data.url
        } else {
          toast.error(data.error || "Upload failed", { id: "upload-toast" })
          setIsUploading(false)
          return
        }
      } catch (err) {
        toast.error("Network error during upload", { id: "upload-toast" })
        setIsUploading(false)
        return
      }
    }

    const textContent = value || (selectedFile ? `Sent an attachment: ${selectedFile.name}` : '')
    const tempId = `temp-${Date.now()}`

    // OPTIMISTIC UPDATE: Appears in chat window INSTANTLY (0ms latency!)
    const optimisticMessage: any = {
      id: tempId,
      thread_id: activeConversation.id,
      group_id: activeConversation.id,
      sender_id: currentUser.id,
      message_content: textContent,
      attachment: uploadedUrl || null,
      reply_to_id: replyingToMessage?.id || null,
      reply_to: replyingToMessage ? {
        id: replyingToMessage.id,
        message_content: replyingToMessage.message_content,
        attachment: replyingToMessage.attachment,
        sender: replyingToMessage.sender
      } : null,
      created_at: new Date().toISOString(),
      sender: {
        id: currentUser.id,
        name: currentUser.name || `${cleanUserName(currentUser.firstname)} ${cleanUserName(currentUser.lastname)}`.trim(),
        firstname: currentUser.firstname,
        lastname: currentUser.lastname,
        avatar: currentUser.avatar,
        role: currentUser.role?.name || 'Staff'
      },
      is_pending: true,
      is_read: false
    }

    // Immediately push to current active conversation
    queryClient.setQueryData(['messages', activeConversation.key], (oldData: any[] = []) => {
      return [...(oldData || []), optimisticMessage]
    })

    // Immediately update sidebar conversation preview
    queryClient.setQueryData(['conversations', currentUser.id], (oldConversations: any[] = []) => {
      return (oldConversations || []).map((c: any) => {
        if (c.key === activeConversation.key || c.id === activeConversation.id) {
          return {
            ...c,
            preview: textContent || 'Sent an attachment',
            time: new Date().toISOString()
          }
        }
        return c
      }).sort((a: any, b: any) => new Date(b.time || 0).getTime() - new Date(a.time || 0).getTime())
    })

    setMessage('')
    setSelectedFile(null)
    setReplyingToMessage(null)
    setIsUploading(false)
    if (fileInputRef.current) fileInputRef.current.value = ''
    setTimeout(() => scrollToBottom(), 10)

    sendMessageMutation.mutate({ 
      text: textContent, 
      attachmentUrl: uploadedUrl,
      replyToId: replyingToMessage?.id,
      tempId
    })
  }

  const startCall = async (type: 'voice' | 'video') => {
    if (!activeConversation || !currentUser) return
    if (onStartCall) {
      const isGroup = activeConversation.type === 'group'
      onStartCall(activeConversation.id, type, isGroup, isGroup ? activeConversation.id : undefined)
    }
  }

  const getAvatarColor = (id?: number) => {
    if (!id) return 'bg-primary'
    const colors = ['bg-primary', 'bg-chart-2', 'bg-chart-3', 'bg-muted', 'bg-destructive']
    return colors[id % colors.length]
  }

  const getChatAvatarSrc = (avatar?: string | null) => {
    if (!avatar) return undefined
    if (avatar.startsWith('http') || avatar.startsWith('/') || avatar.startsWith('data:') || avatar.startsWith('blob:')) return avatar
    return `/avatars/${avatar}`
  }

  const filteredConversations = conversations.filter((c: any) => {
    if (chatFilter === 'direct') return c.type === 'thread'
    if (chatFilter === 'group') return c.type === 'group'
    return true
  })

  if (!currentUser) return <div className="p-10 text-center">Loading user session...</div>

  return (
    <div className="flex flex-col gap-7 relative h-full">

      {/* Image Modal Overlay */}
      {selectedImage && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 p-4" onClick={() => setSelectedImage(null)}>
          <div className="relative max-h-full max-w-4xl flex flex-col items-center" onClick={(e) => e.stopPropagation()}>
            <div className="absolute -top-14 right-0 flex gap-4">
              <a href={selectedImage} download className="rounded-full bg-white/20 p-2 text-white hover:bg-white/40 transition-colors" title="Download">
                <Download className="size-5" />
              </a>
              <button onClick={() => setSelectedImage(null)} className="rounded-full bg-white/20 p-2 text-white hover:bg-white/40 transition-colors" title="Close">
                <X className="size-5" />
              </button>
            </div>
            <img src={selectedImage} alt="Fullscreen Attachment" className="max-h-[85vh] object-contain rounded-lg shadow-2xl" />
          </div>
        </div>
      )}

      <div>
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <MessageCircle className="size-4 text-primary" />Apps / Chat
        </div>
        <h1 className="mt-1.5 text-2xl font-semibold tracking-tight">Team chat</h1>
        <p className="mt-0.5 text-xs sm:text-sm text-muted-foreground">Keep conversations, decisions, and handoffs in one focused workspace.</p>
      </div>
      
      <div className={`flex flex-col lg:grid h-[calc(100dvh-12rem)] min-h-[440px] max-h-[760px] overflow-hidden rounded-2xl border border-border bg-card relative ${
        isDetailsPanelOpen && activeConversation 
          ? 'lg:grid-cols-[240px_minmax(0,1fr)_250px] xl:grid-cols-[270px_minmax(0,1fr)_280px]' 
          : 'lg:grid-cols-[240px_minmax(0,1fr)] xl:grid-cols-[270px_minmax(0,1fr)]'
      }`}>
        {/* SIDEBAR */}
        <aside className={`flex flex-col border-b border-border lg:border-b-0 lg:border-r min-h-0 bg-card transition-all ${isMobileListVisible ? 'absolute inset-0 z-30' : 'hidden lg:flex'} lg:static lg:z-auto`}>
          <div className="flex items-center justify-between border-b border-border p-4 shrink-0">
            <div>
              <p className="font-semibold text-foreground">Messages</p>
              <p className="mt-0.5 text-xs text-muted-foreground">{conversations.length} conversations</p>
            </div>
            <button
              onClick={() => setIsCreateGroupOpen(true)}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-primary/10 text-primary hover:bg-primary hover:text-primary-foreground transition-all text-xs font-semibold shadow-xs"
              title="Buat Grup Baru"
            >
              <Plus className="size-3.5" />
              <span>Grup</span>
            </button>
          </div>

          <div className="border-b border-border p-3 shrink-0">
            <div className="flex items-center gap-2 rounded-lg bg-muted px-3 py-2">
              <Search className="size-4 text-muted-foreground" />
              <input 
                ref={searchInputRef}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-transparent text-xs outline-none" 
                placeholder="Cari user atau percakapan..." 
                aria-label="Search conversations" 
              />
            </div>
          </div>

          {/* Filter Tabs: Semua / Pribadi / Grup */}
          <div className="flex items-center gap-1 p-2 border-b border-border bg-muted/20 shrink-0">
            {(['all', 'direct', 'group'] as const).map(tab => {
              const label = tab === 'all' ? 'Semua' : tab === 'direct' ? 'Pribadi' : 'Grup'
              const count = tab === 'all' 
                ? conversations.length 
                : tab === 'direct' 
                  ? conversations.filter((c: any) => c.type === 'thread').length 
                  : conversations.filter((c: any) => c.type === 'group').length
              const isActive = chatFilter === tab
              return (
                <button
                  key={tab}
                  onClick={() => setChatFilter(tab)}
                  className={`flex-1 flex items-center justify-center gap-1.5 py-1 px-2 rounded-lg text-xs transition-all ${
                    isActive 
                      ? 'bg-primary text-primary-foreground shadow-xs font-semibold' 
                      : 'text-muted-foreground hover:bg-muted hover:text-foreground font-medium'
                  }`}
                >
                  <span>{label}</span>
                  <span className={`text-[10px] px-1 rounded-full ${isActive ? 'bg-black/20 text-white' : 'bg-muted text-muted-foreground'}`}>
                    {count}
                  </span>
                </button>
              )
            })}
          </div>

          <div className="flex flex-col p-2 overflow-auto flex-1">
            {searchQuery.length >= 2 ? (
              <div className="space-y-1">
                <p className="px-2 py-1 text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">Global Search</p>
                {isSearching ? (
                  <p className="p-3 text-xs text-muted-foreground text-center animate-pulse">Searching...</p>
                ) : searchResults.length > 0 ? (
                  searchResults.map(user => (
                    <button 
                      key={user.id} 
                      onClick={() => { handleStartChatWithUser(user.id); setIsMobileListVisible(false); }}
                      className="w-full flex items-center gap-3 rounded-xl p-3 text-left transition-colors hover:bg-muted"
                    >
                      <span className={`flex size-9 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold text-primary-foreground ${getAvatarColor(user.id)}`}>
                        {user.firstname[0]}{user.lastname[0]}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="truncate text-sm font-medium">{user.firstname} {user.lastname}</span>
                        <span className="mt-1 flex items-center gap-1 text-xs text-muted-foreground"><UserPlus className="size-3" /> Start chat</span>
                      </span>
                    </button>
                  ))
                ) : (
                  <p className="p-3 text-xs text-muted-foreground text-center">No users found</p>
                )}
              </div>
            ) : isLoadingConversations ? (
              <div className="space-y-1 p-2">
                {Array.from({ length: 6 }).map((_, i) => (
                  <div key={i} className="flex items-center gap-3 rounded-xl p-3 animate-in fade-in duration-500">
                    <Skeleton className="size-10 rounded-full shrink-0" />
                    <div className="flex-1 space-y-2">
                      <div className="flex justify-between">
                        <Skeleton className="h-4 w-24" />
                        <Skeleton className="h-3 w-10" />
                      </div>
                      <Skeleton className="h-3 w-40" />
                    </div>
                  </div>
                ))}
              </div>
            ) : filteredConversations.length === 0 ? (
              <div className="p-6 text-center text-xs text-muted-foreground">
                Tidak ada percakapan ditemukan
              </div>
            ) : (
              filteredConversations.map((item: any) => {
                const isSelected = activeConversation?.key === item.key
                const isGroup = item.type === 'group'
                const isOnline = !isGroup && onlineUsers.has(item.otherUserId)

                return (
                  <div
                    key={item.key}
                    className={`group/conv relative flex items-start gap-3 rounded-xl p-3 text-left transition-colors cursor-pointer ${isSelected ? 'bg-accent' : 'hover:bg-muted'}`}
                    onClick={() => {
                      setActiveChatKey(item.key);
                      setActiveThreadId(item.type === 'thread' ? item.id : null);
                      setIsMobileListVisible(false);
                    }}
                  >
                    <div className="relative shrink-0">
                      {isGroup ? (
                        <span className={`flex size-9 shrink-0 items-center justify-center rounded-full border border-primary/20 shadow-xs overflow-hidden ${
                          item.avatar
                            ? 'bg-transparent'
                            : 'bg-linear-to-br from-amber-500/20 via-orange-500/20 to-purple-500/20'
                        }`}>
                          {item.avatar ? (
                            <img src={getChatAvatarSrc(item.avatar)} alt={item.name} className="size-full object-cover" />
                          ) : (
                            <Users className="size-4.5 text-primary" />
                          )}
                        </span>
                      ) : (
                        <Avatar className="size-9 shrink-0">
                          <AvatarImage src={getChatAvatarSrc(item.avatar)} alt={item.name} className="object-cover" />
                          <AvatarFallback className={`text-[11px] font-semibold text-primary-foreground ${getAvatarColor(item.otherUserId)}`}>
                            {item.initials}
                          </AvatarFallback>
                        </Avatar>
                      )}
                      {isOnline && <span className="absolute bottom-0 right-0 size-2.5 rounded-full border-2 border-background bg-green-500" />}
                    </div>
                    <span className="min-w-0 flex-1">
                      <div className="flex w-full items-center justify-between">
                        <div className="flex items-center gap-1.5 min-w-0">
                          {item.isPinned && (
                            <Pin className="size-3 text-primary shrink-0 rotate-45" />
                          )}
                          <span className="font-semibold text-sm truncate">{cleanUserName(item.name)}</span>
                          {isGroup && (
                            <Badge variant="outline" className="text-[9px] px-1.5 py-0 h-4 border-primary/30 text-primary bg-primary/5 shrink-0">
                              Grup
                            </Badge>
                          )}
                        </div>
                        <div className="flex flex-col items-end gap-1 shrink-0 ml-1">
                          <div className="flex items-center gap-1">
                            <span className="text-[10px] text-muted-foreground">
                              {item.time ? formatSidebarDateTime(item.time) : ''}
                            </span>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation()
                                togglePinMutation.mutate({ type: item.type, id: item.id })
                              }}
                              title={item.isPinned ? 'Lepas Pin' : 'Sematkan (Pin)'}
                              className={`p-0.5 rounded hover:bg-background/80 transition-opacity ${
                                item.isPinned ? 'opacity-100 text-primary' : 'opacity-0 group-hover/conv:opacity-100 text-muted-foreground'
                              }`}
                            >
                              {item.isPinned ? <PinOff className="size-3" /> : <Pin className="size-3" />}
                            </button>
                          </div>
                          {item.unreadCount > 0 && (
                            <span className="flex size-4 items-center justify-center rounded-full bg-primary text-[9px] font-bold text-primary-foreground">
                              {item.unreadCount}
                            </span>
                          )}
                        </div>
                      </div>
                      <span className="mt-1 block truncate text-xs text-muted-foreground">{item.preview}</span>
                    </span>
                  </div>
                )
              })
            )}
          </div>
        </aside>

        {/* MAIN CHAT */}
        <section className="flex min-h-0 min-w-0 flex-col relative">
          <header className="flex h-16 shrink-0 items-center justify-between gap-2 border-b border-border bg-card px-3 sm:px-5 relative">
            <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
              {isChatSearching ? (
                <div className="flex items-center gap-2 w-full bg-background rounded-full px-4 py-2 border border-border">
                  <Search className="size-4 text-muted-foreground shrink-0" />
                  <input 
                    type="text" 
                    autoFocus
                    placeholder="Search in conversation..."
                    value={chatSearchQuery}
                    onChange={e => setChatSearchQuery(e.target.value)}
                    className="flex-1 bg-transparent border-none outline-none text-sm"
                  />
                  <button onClick={() => {
                    setIsChatSearching(false)
                    setChatSearchQuery('')
                  }} className="text-muted-foreground hover:text-foreground p-1 shrink-0">
                    ✕
                  </button>
                </div>
              ) : activeConversation ? (
                <>
                  <button 
                    onClick={() => {
                      setIsMobileListVisible(true);
                      setActiveChatKey(null);
                      setActiveThreadId(null);
                    }} 
                    className="lg:hidden p-2 -ml-2 text-muted-foreground hover:bg-muted rounded-lg"
                    aria-label="Kembali ke daftar percakapan"
                  >
                    <ChevronLeft className="size-5" />
                  </button>
                  {activeConversation.type === 'group' ? (
                    <div 
                      onClick={() => setIsDetailsPanelOpen(true)}
                      className="flex items-center gap-3 cursor-pointer hover:opacity-85 transition-opacity"
                      title="Lihat detail grup"
                    >
                      <div className="relative">
                        <span className={`flex size-9 items-center justify-center rounded-full border border-primary/20 shadow-xs overflow-hidden ${
                          activeConversation.avatar
                            ? 'bg-transparent'
                            : 'bg-linear-to-br from-amber-500/20 via-orange-500/20 to-purple-500/20'
                        }`}>
                          {activeConversation.avatar ? (
                            <img src={getChatAvatarSrc(activeConversation.avatar)} alt={activeConversation.name} className="size-full object-cover" />
                          ) : (
                            <Users className="size-5 text-primary" />
                          )}
                        </span>
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <p className="text-sm font-semibold hover:underline">{activeConversation.name}</p>
                          <Badge variant="outline" className="text-[10px] px-1.5 py-0 h-4 border-primary/30 text-primary bg-primary/5">
                            Grup
                          </Badge>
                        </div>
                        <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                          <Users className="size-3 text-muted-foreground" />
                          <span>{activeConversation.memberCount || activeConversation.members?.length || 0} anggota</span>
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div 
                      onClick={() => setIsProfileSheetOpen(true)}
                      className="flex items-center gap-3 min-w-0 flex-1 cursor-pointer hover:opacity-85 transition-opacity"
                      title="Click to view profile"
                    >
                      <div className="relative shrink-0">
                        <Avatar className="size-9">
                          <AvatarImage src={getChatAvatarSrc(activeConversation.avatar)} alt={activeConversation.name} className="object-cover" />
                          <AvatarFallback className={`text-[11px] font-semibold text-primary-foreground ${getAvatarColor(activeConversation.otherUserId)}`}>
                            {activeConversation.initials}
                          </AvatarFallback>
                        </Avatar>
                        {onlineUsers.has(activeConversation.otherUserId) && <span className="absolute bottom-0 right-0 size-2.5 rounded-full border-2 border-background bg-green-500" />}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <p className="text-sm font-semibold hover:underline truncate">{activeConversation.name}</p>
                          {activeConversation.threadStatus === 'ended' && (
                            <Badge variant="outline" className="text-[10px] px-1.5 py-0 h-4 border-amber-500/30 text-amber-600 bg-amber-500/10">
                              Ended
                            </Badge>
                          )}
                        </div>
                        <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                          {onlineUsers.has(activeConversation.otherUserId) ? (
                            <><span className="size-1.5 rounded-full bg-green-500" />Online</>
                          ) : (
                            <><span className="size-1.5 rounded-full bg-muted-foreground" />{formatLastSeen(lastSeenMap[activeConversation.otherUserId])}</>
                          )}
                        </p>
                      </div>
                    </div>
                  )}
                </>
              ) : (
                <div className="h-9 flex items-center">
                  <p className="text-sm font-medium text-muted-foreground">Select a conversation</p>
                </div>
              )}
            </div>

            {!isChatSearching && (
              <div className="flex items-center gap-1 shrink-0">
                <button 
                  onClick={() => startCall('voice')} 
                  disabled={!activeConversation} 
                  className="rounded-lg p-2 text-muted-foreground hover:bg-muted disabled:opacity-30 disabled:cursor-not-allowed" 
                  title={activeConversation?.type === 'group' ? "Group voice call" : "Start call"}
                  aria-label="Start call"
                >
                  <Phone className="size-4" />
                </button>
                <button 
                  onClick={() => startCall('video')} 
                  disabled={!activeConversation} 
                  className="rounded-lg p-2 text-muted-foreground hover:bg-muted disabled:opacity-30 disabled:cursor-not-allowed" 
                  title={activeConversation?.type === 'group' ? "Group video call" : "Start video call"}
                  aria-label="Start video call"
                >
                  <Video className="size-4" />
                </button>
                <button
                  onClick={() => setIsDetailsPanelOpen(prev => !prev)}
                  disabled={!activeConversation}
                  className={`rounded-lg p-2 transition-colors disabled:opacity-50 ${isDetailsPanelOpen ? 'bg-primary/10 text-primary' : 'text-muted-foreground hover:bg-muted'}`}
                  title={isDetailsPanelOpen ? "Sembunyikan panel detail" : "Tampilkan panel detail"}
                  aria-label="Toggle details panel"
                >
                  <PanelRight className="size-4" />
                </button>
                <DropdownMenu>
                  <DropdownMenuTrigger className="rounded-lg p-2 text-muted-foreground hover:bg-muted disabled:opacity-50" disabled={!activeConversation} aria-label="More conversation options">
                    <MoreHorizontal className="size-5" />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-52">
                    {activeConversation?.type === 'group' ? (
                      <>
                        <DropdownMenuItem onClick={() => setIsDetailsPanelOpen(true)} className="cursor-pointer">
                          <Users className="mr-2 size-4" />
                          <span>Detail & Anggota Grup</span>
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          onClick={() => togglePinMutation.mutate({ type: 'group', id: activeConversation.id })}
                          className="cursor-pointer"
                        >
                          {activeConversation.isPinned ? <PinOff className="mr-2 size-4" /> : <Pin className="mr-2 size-4" />}
                          <span>{activeConversation.isPinned ? 'Lepas Pin Grup' : 'Sematkan Grup (Pin)'}</span>
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => setIsChatSearching(true)} className="cursor-pointer">
                          <Search className="mr-2 size-4" />
                          <span>Cari Pesan</span>
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => toast.success("Notifikasi grup dimatikan.")} className="cursor-pointer">
                          Matikan Notifikasi
                        </DropdownMenuItem>
                      </>
                    ) : (
                      <>
                        <DropdownMenuItem onClick={() => setIsProfileSheetOpen(true)} className="cursor-pointer">
                          <User className="mr-2 size-4" />
                          <span>View Profile</span>
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          onClick={() => activeConversation && togglePinMutation.mutate({ type: 'thread', id: activeConversation.id })}
                          className="cursor-pointer"
                        >
                          {activeConversation?.isPinned ? <PinOff className="mr-2 size-4" /> : <Pin className="mr-2 size-4" />}
                          <span>{activeConversation?.isPinned ? 'Lepas Pin Chat' : 'Sematkan Chat (Pin)'}</span>
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => toast.success("Notifications muted for this conversation.")}>
                          Mute Notifications
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => setIsChatSearching(true)} className="cursor-pointer">
                          <Search className="mr-2 size-4" />
                          <span>Search Messages</span>
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                          onClick={() => {
                            setActiveChatKey(null)
                            setActiveThreadId(null)
                            setEditingMessage(null)
                            setReplyingToMessage(null)
                          }}
                          className="cursor-pointer"
                        >
                          <X className="mr-2 size-4" />
                          <span>Close Chat</span>
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          onClick={() => setIsEndChatDialogOpen(true)}
                          className="cursor-pointer text-destructive focus:text-destructive"
                        >
                          <Trash2 className="mr-2 size-4" />
                          <span>Akhiri &amp; Hapus Chat</span>
                        </DropdownMenuItem>
                      </>
                    )}
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            )}
          </header>
          
          <div className="flex flex-1 flex-col gap-5 overflow-auto p-5">
            {!activeConversation ? (
              <div className="flex flex-1 flex-col items-center justify-center text-center p-8 select-none">
                <div className="size-16 rounded-2xl bg-muted/60 flex items-center justify-center text-primary mb-4 border border-border/50">
                  <MessageCircle className="size-8 opacity-70" />
                </div>
                <h3 className="font-semibold text-lg text-foreground">Pilih Percakapan</h3>
                <p className="text-sm text-muted-foreground max-w-sm mt-1">
                  Pilih salah satu percakapan di sebelah kiri untuk membaca atau mengirim pesan.
                </p>
              </div>
            ) : isLoadingMessages ? (
              <div className="flex flex-col gap-5">
                {Array.from({ length: 5 }).map((_, i) => (
                  <div key={i} className={`flex items-end gap-2 animate-in fade-in duration-500 ${i % 2 === 0 ? 'flex-row' : 'flex-row-reverse'}`}>
                    <Skeleton className="size-8 rounded-full shrink-0" />
                    <div className={`space-y-1 ${i % 2 === 0 ? 'items-start' : 'items-end'} flex flex-col`}>
                      <Skeleton className={`h-10 rounded-2xl ${i % 2 === 0 ? 'w-48' : 'w-64'}`} />
                      <Skeleton className="h-3 w-12" />
                    </div>
                  </div>
                ))}
              </div>
            ) : (chatSearchQuery ? messages.filter((m: any) => m.message_content?.toLowerCase().includes(chatSearchQuery.toLowerCase())) : messages).map((item: any, index: number, arr: any[]) => {
              const isOwn = item.sender_id === currentUser.id
              const time = formatMessageDateTime(item.created_at)
              const prevItem = index > 0 ? arr[index - 1] : null
              const showDateDivider = !prevItem || getDateKey(item.created_at) !== getDateKey(prevItem.created_at)
              const dateDividerLabel = formatChatDateLabel(item.created_at)
              const senderDisplayName = item.sender ? (item.sender.name || `${cleanUserName(item.sender.firstname)} ${cleanUserName(item.sender.lastname)}`.trim()) : 'User'
              const senderInitials = item.sender?.name 
                ? item.sender.name.split(' ').map((n: string) => n[0]).join('').slice(0, 2).toUpperCase() 
                : (item.sender?.firstname ? `${item.sender.firstname[0]}${item.sender.lastname?.[0] || ''}` : '?')
              const isGroup = activeConversation?.type === 'group'
              const readByList = Array.isArray(item.read_by) ? item.read_by : []
              
              if (item.is_call) {
                return (
                  <React.Fragment key={`call-${item.id || index}`}>
                    {showDateDivider && dateDividerLabel && (
                      <div className="flex justify-center my-2">
                        <span className="rounded-full bg-muted/80 border border-border/60 px-3 py-1 text-[11px] font-medium text-muted-foreground">
                          {dateDividerLabel}
                        </span>
                      </div>
                    )}
                    <div className="flex justify-center my-4">
                      <div className="bg-muted px-4 py-2 rounded-full text-xs text-muted-foreground flex items-center gap-2">
                        {item.type === 'video' ? <Video className="size-3" /> : <Phone className="size-3" />}
                        <span>{item.type === 'video' ? 'Video' : 'Voice'} Call</span>
                        <span className="font-medium">•</span>
                        <span>{item.duration ? `${Math.floor(item.duration / 60)}m ${item.duration % 60}s` : item.status}</span>
                        <span className="font-medium">•</span>
                        <span>{time}</span>
                      </div>
                    </div>
                  </React.Fragment>
                )
              }

              return (
                <React.Fragment key={`msg-${item.id || index}`}>
                  {showDateDivider && dateDividerLabel && (
                    <div className="flex justify-center my-2">
                      <span className="rounded-full bg-muted/80 border border-border/60 px-3 py-1 text-[11px] font-medium text-muted-foreground">
                        {dateDividerLabel}
                      </span>
                    </div>
                  )}
                <div 
                  className={`flex gap-3 relative group ${isOwn ? 'flex-row-reverse' : ''} ${item.is_pending ? 'opacity-75' : ''} transition-all duration-200`}
                >
                  <Avatar className="size-8 shrink-0">
                    <AvatarImage src={getChatAvatarSrc(item.sender?.avatar)} alt={senderDisplayName} className="object-cover" />
                    <AvatarFallback className={`text-[10px] font-semibold ${isOwn ? 'bg-accent text-accent-foreground' : 'bg-primary text-primary-foreground'}`}>
                      {senderInitials}
                    </AvatarFallback>
                  </Avatar>
                  <div className={`flex max-w-[78%] flex-col gap-1 ${isOwn ? 'items-end' : 'items-start'}`}>
                    {/* For Group messages, display sender name and role if not own message */}
                    {!isOwn && isGroup && (
                      <div className="flex items-center gap-1.5 px-1 text-[11px] font-medium text-primary">
                        <span>{senderDisplayName}</span>
                        {item.sender?.role && (
                          <span className="text-[10px] text-muted-foreground font-normal">· {item.sender.role}</span>
                        )}
                      </div>
                    )}
                    <TwoFingerSwipeBubble className="max-w-full">
                      <div className={`rounded-2xl px-4 py-3 text-sm leading-6 relative ${
                        item.is_unsent
                          ? 'border border-dashed border-border bg-muted/40 text-muted-foreground italic'
                          : isOwn
                            ? 'rounded-tr-sm bg-primary text-primary-foreground'
                            : 'rounded-tl-sm bg-muted'
                      }`}>
                        {item.is_unsent ? (
                          <span className="flex items-center gap-1.5 text-xs">
                            <Ban className="size-3.5 shrink-0 opacity-70" />
                            This message was unsent
                          </span>
                        ) : (
                          <>
                            {item.reply_to && (
                              <div className={`mb-2 rounded-lg p-2 text-xs border-l-2 ${isOwn ? 'bg-black/10 border-white/50 text-white' : 'bg-background border-primary text-foreground'}`}>
                                <p className="font-semibold">{item.reply_to.sender?.firstname} {item.reply_to.sender?.lastname}</p>
                                <p className="line-clamp-2 truncate opacity-80">{item.reply_to.message_content}</p>
                              </div>
                            )}
                            {item.message_content}
                            {item.attachment && (
                              <div className="mt-2 overflow-hidden rounded-xl bg-background/10">
                                {/\.(png|jpg|jpeg|gif|webp|svg)$/i.test(item.attachment) ? (
                                  <img 
                                    src={item.attachment} 
                                    alt="Attachment" 
                                    className="max-w-[200px] h-auto rounded-xl border border-border/20 cursor-pointer hover:opacity-90"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setSelectedImage(item.attachment);
                                    }}
                                  />
                                ) : (
                                  <a 
                                    href={item.attachment} 
                                    target="_blank" 
                                    rel="noopener noreferrer" 
                                    className="flex items-center gap-2 p-2 hover:bg-background/20 rounded-xl transition-colors cursor-pointer"
                                    onClick={(e) => {
                                      e.preventDefault();
                                      e.stopPropagation();
                                      
                                      // 1. Trigger Download
                                      const downloadLink = document.createElement('a');
                                      downloadLink.href = item.attachment;
                                      downloadLink.download = new URLSearchParams(item.attachment.split('?')[1]).get('name') || 'download';
                                      document.body.appendChild(downloadLink);
                                      downloadLink.click();
                                      document.body.removeChild(downloadLink);
                                      
                                      // 2. Open in New Tab for viewing
                                      window.open(`/api/chat/view?file=${encodeURIComponent(item.attachment.split('?')[0])}`, '_blank');
                                    }}
                                  >
                                    <Paperclip className="size-4 shrink-0" />
                                    <span className="truncate max-w-[150px] text-xs font-medium underline-offset-4 hover:underline">
                                      {new URLSearchParams(item.attachment.split('?')[1]).get('name') || 'Download File'}
                                    </span>
                                  </a>
                                )}
                              </div>
                            )}
                          </>
                        )}
                      </div>
                    </TwoFingerSwipeBubble>
                    <div className={`flex items-center gap-1.5 px-1 mt-1 ${isOwn ? 'flex-row-reverse' : ''}`}>
                      <span className="text-[10px] text-muted-foreground">{time}</span>
                      {item.is_edited && !item.is_unsent && (
                        <span className="text-[10px] text-muted-foreground/80 italic">· Edited</span>
                      )}
                      {isOwn && !isGroup && !item.is_unsent && (
                        <span className="flex items-center gap-1" title={item.is_read ? 'Dibaca' : 'Terkirim'}>
                          {item.is_pending ? (
                            <Clock className="size-3 text-muted-foreground/60 animate-pulse" />
                          ) : item.is_read ? (
                            <>
                              <CheckCheck className="size-3 text-blue-500" />
                              <span className="text-[10px] text-blue-500">Dibaca</span>
                            </>
                          ) : (
                            <Check className="size-3 text-muted-foreground/60" />
                          )}
                        </span>
                      )}
                      {isGroup && !item.is_unsent && !item.is_pending && readByList.length > 0 && (
                        <span
                          className="flex items-center gap-1 text-[10px] text-muted-foreground"
                          title={`Dibaca oleh: ${readByList.map((r: any) => r.name).join(', ')}`}
                        >
                          <CheckCheck className="size-3 text-blue-500 shrink-0" />
                          <span className="flex -space-x-1.5">
                            {readByList.slice(0, 3).map((r: any) =>
                              r.avatar ? (
                                <img
                                  key={r.id}
                                  src={getChatAvatarSrc(r.avatar)}
                                  alt={r.name}
                                  className="size-3.5 rounded-full object-cover ring-1 ring-background"
                                />
                              ) : (
                                <span
                                  key={r.id}
                                  className="flex size-3.5 items-center justify-center rounded-full bg-primary/20 text-[8px] font-bold text-primary ring-1 ring-background"
                                >
                                  {(r.name || '?')[0]}
                                </span>
                              )
                            )}
                          </span>
                          <span>Dibaca {readByList.length}</span>
                        </span>
                      )}
                      {!item.is_pending && !item.is_unsent && (
                        <>
                          <button 
                            onClick={(e) => {
                              e.stopPropagation();
                              setEditingMessage(null);
                              setReplyingToMessage(item);
                            }}
                            className="opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity text-muted-foreground hover:text-foreground mx-0.5 cursor-pointer"
                            aria-label="Reply to message"
                            title="Reply"
                          >
                            <Reply className="size-3" />
                          </button>
                          <DropdownMenu>
                            <DropdownMenuTrigger
                              onClick={(e) => e.stopPropagation()}
                              className="opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity text-muted-foreground hover:text-foreground p-0.5 rounded hover:bg-muted cursor-pointer"
                              aria-label="Message actions"
                            >
                              <MoreHorizontal className="size-3.5" />
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align={isOwn ? 'end' : 'start'} className="w-40 text-xs">
                              <DropdownMenuItem
                                onClick={() => {
                                  setEditingMessage(null);
                                  setReplyingToMessage(item);
                                }}
                                className="cursor-pointer"
                              >
                                <Reply className="mr-2 size-3.5" /> Reply
                              </DropdownMenuItem>
                              {item.message_content && (
                                <DropdownMenuItem
                                  onClick={() => {
                                    navigator.clipboard.writeText(item.message_content);
                                    toast.success('Pesan disalin');
                                  }}
                                  className="cursor-pointer"
                                >
                                  <Copy className="mr-2 size-3.5" /> Copy
                                </DropdownMenuItem>
                              )}
                              {isOwn && (
                                <>
                                  <DropdownMenuSeparator />
                                  {!(activeConversation?.type === 'thread' && activeConversation?.threadStatus === 'ended') && (
                                    <DropdownMenuItem
                                      onClick={() => {
                                        setReplyingToMessage(null);
                                        setEditingMessage(item);
                                        setMessage(item.message_content || '');
                                      }}
                                      className="cursor-pointer"
                                    >
                                      <Pencil className="mr-2 size-3.5 text-violet-500" /> Edit
                                    </DropdownMenuItem>
                                  )}
                                  <DropdownMenuItem
                                    onClick={() => setMessageToUnsend(item)}
                                    className="cursor-pointer text-amber-600 focus:text-amber-600"
                                  >
                                    <Undo2 className="mr-2 size-3.5" /> Unsend
                                  </DropdownMenuItem>
                                  <DropdownMenuItem
                                    onClick={() => setMessageToDelete(item)}
                                    className="cursor-pointer text-destructive focus:text-destructive"
                                  >
                                    <Trash2 className="mr-2 size-3.5" /> Delete
                                  </DropdownMenuItem>
                                </>
                              )}
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </>
                      )}
                    </div>
                  </div>
                </div>
                </React.Fragment>
              )
            })}
            {/* TYPING INDICATOR */}
            {isTyping && (
              <div className="flex items-center gap-2 px-5 py-2 text-xs italic text-muted-foreground">
                <div className="flex space-x-1">
                  <div className="size-1.5 animate-bounce rounded-full bg-primary/60"></div>
                  <div className="size-1.5 animate-bounce rounded-full bg-primary/60" style={{ animationDelay: '0.2s' }}></div>
                  <div className="size-1.5 animate-bounce rounded-full bg-primary/60" style={{ animationDelay: '0.4s' }}></div>
                </div>
                <span>{typingUserName ? `${typingUserName} sedang mengetik...` : 'sedang mengetik...'}</span>
              </div>
            )}
            <div ref={messagesEndRef} className="h-1" />
          </div>

          <div className="shrink-0 border-t border-border p-4 relative">
            {/* Emoji Picker Popover */}
            {showEmojiPicker && (
              <div className="absolute bottom-20 left-4 bg-card border border-border shadow-lg rounded-xl p-2 grid grid-cols-4 gap-2 z-10 animate-in fade-in slide-in-from-bottom-2">
                {emojis.map(e => (
                  <button 
                    key={e} 
                    onClick={() => {
                      setMessage(prev => prev + e)
                      setShowEmojiPicker(false)
                    }}
                    className="size-8 flex items-center justify-center hover:bg-muted rounded-lg text-lg"
                  >
                    {e}
                  </button>
                ))}
              </div>
            )}

            {(selectedFile || replyingToMessage || editingMessage) && (
              <div className="mb-2 p-3 bg-muted rounded-xl flex flex-col gap-2 relative text-sm">
                {editingMessage && (
                  <div className="flex justify-between items-center bg-background rounded-lg p-2 border-l-2 border-violet-500">
                    <div className="overflow-hidden">
                      <p className="text-xs font-semibold text-violet-500 flex items-center gap-1.5">
                        <Pencil className="size-3" /> Editing message
                      </p>
                      <p className="text-xs text-muted-foreground truncate max-w-[240px]">{editingMessage.message_content}</p>
                    </div>
                    <button
                      onClick={() => {
                        setEditingMessage(null)
                        setMessage('')
                      }}
                      className="text-muted-foreground hover:text-foreground p-1 shrink-0 cursor-pointer"
                      aria-label="Cancel edit"
                    >
                      <X className="size-3.5" />
                    </button>
                  </div>
                )}
                {replyingToMessage && (
                  <div className="flex justify-between items-center bg-background rounded-lg p-2 border-l-2 border-primary">
                    <div className="overflow-hidden">
                      <p className="text-xs font-semibold text-primary">Replying to {replyingToMessage.sender?.firstname || replyingToMessage.sender?.name}</p>
                      <p className="text-xs text-muted-foreground truncate max-w-[200px]">{replyingToMessage.message_content}</p>
                    </div>
                    <button onClick={() => setReplyingToMessage(null)} className="text-muted-foreground hover:text-foreground p-1 shrink-0 cursor-pointer"><X className="size-3.5" /></button>
                  </div>
                )}
                {selectedFile && (
                  <div className="flex justify-between items-center bg-background rounded-lg p-2 border">
                    <div className="flex items-center gap-2 overflow-hidden">
                      {/\.(png|jpg|jpeg|gif|webp|svg)$/i.test(selectedFile.name) ? (
                        <img src={URL.createObjectURL(selectedFile)} alt="preview" className="h-12 w-12 rounded object-cover shrink-0" />
                      ) : (
                        <Paperclip className="size-4 shrink-0 text-muted-foreground" />
                      )}
                      <p className="text-xs font-medium truncate max-w-[200px]">{selectedFile.name}</p>
                    </div>
                    <button onClick={() => {
                      setSelectedFile(null)
                      if (fileInputRef.current) fileInputRef.current.value = ''
                    }} className="text-muted-foreground hover:text-foreground p-1 shrink-0">✕</button>
                  </div>
                )}
              </div>
            )}

            {activeConversation ? (
              activeConversation.type === 'thread' && activeConversation.threadStatus === 'ended' ? (
                <div className="flex flex-col sm:flex-row items-center justify-between gap-3 rounded-xl border border-amber-500/30 bg-amber-500/5 px-4 py-3 text-xs">
                  <div className="flex items-center gap-2 text-muted-foreground">
                    <Archive className="size-4 text-amber-500 shrink-0" />
                    <span>Percakapan ini telah diakhiri. Riwayat chat tetap tersimpan.</span>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={reopenThreadMutation.isPending}
                    onClick={() => reopenThreadMutation.mutate(activeConversation.id)}
                    className="gap-1.5 h-8 text-xs shrink-0"
                  >
                    {reopenThreadMutation.isPending ? <Loader2 className="size-3.5 animate-spin" /> : <RotateCcw className="size-3.5" />}
                    Reopen Conversation
                  </Button>
                </div>
              ) : (
              <>
                <div className="flex items-end gap-2 rounded-xl border border-border bg-background p-2">
              <input 
                type="file" 
                ref={fileInputRef} 
                className="hidden" 
                onChange={(e) => {
                  if (e.target.files?.length) {
                    setSelectedFile(e.target.files[0])
                  }
                }} 
              />
              <button 
                onClick={() => fileInputRef.current?.click()}
                className="rounded-lg p-2 text-muted-foreground hover:bg-muted" 
                aria-label="Attach file"
              >
                <Paperclip className="size-4" />
              </button>
              <textarea 
                rows={1} 
                value={message} 
                onChange={(e) => {
                  setMessage(e.target.value)
                  if (activeConversation) {
                    const now = Date.now()
                    if (now - lastTypingTime.current > 2000) {
                      lastTypingTime.current = now
                      if (activeConversation.type === 'group') {
                        triggerGroupTyping(activeConversation.id, `${currentUser.firstname} ${currentUser.lastname}`)
                      } else {
                        triggerTyping(activeConversation.id)
                      }
                    }
                  }
                }} 
                onPaste={(e) => {
                  const items = Array.from(e.clipboardData?.items || []);
                  const imageItem = items.find(i => i.type.startsWith('image/'));
                  if (imageItem) {
                    e.preventDefault();
                    const file = imageItem.getAsFile();
                    if (file) {
                      const ext = file.type.split('/')[1] || 'png';
                      const namedFile = new File([file], `pasted-image-${Date.now()}.${ext}`, { type: file.type });
                      setSelectedFile(namedFile);
                    }
                  }
                }}
                onKeyDown={(event) => { 
                  if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing && event.keyCode !== 229) { 
                    event.preventDefault(); 
                    handleSendMessage() 
                  } 
                }} 
                placeholder={isUploading ? "Uploading..." : "Write a message..."} 
                disabled={isUploading}
                className="max-h-24 min-h-10 flex-1 resize-none bg-transparent px-2 py-2 text-sm outline-none disabled:opacity-50" 
                aria-label="Write a message" 
              />
              <button 
                onClick={() => setShowEmojiPicker(!showEmojiPicker)}
                className={`rounded-lg p-2 text-muted-foreground hover:bg-muted transition-colors ${showEmojiPicker ? 'bg-muted' : ''}`} 
                aria-label="Add emoji"
              >
                <Smile className="size-4" />
              </button>
              <button 
                onClick={handleSendMessage} 
                disabled={sendMessageMutation.isPending || editMessageMutation.isPending || isUploading || !activeConversation}
                className="flex size-9 items-center justify-center rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-50" 
                aria-label={editingMessage ? "Save edited message" : "Send message"}
              >
                {(sendMessageMutation.isPending || editMessageMutation.isPending) ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : editingMessage ? (
                  <Check className="size-4" />
                ) : (
                  <Send className="size-4" />
                )}
              </button>
            </div>
                <p className="mt-2 px-1 text-[10px] text-muted-foreground">
                  {editingMessage ? 'Press Enter to save changes · Click X above to cancel' : 'Press Enter to send · Shift + Enter for a new line'}
                </p>
              </>
              )
            ) : (
              <div className="py-2.5 text-center text-xs text-muted-foreground bg-muted/20 rounded-xl border border-dashed border-border/60">
                Pilih percakapan untuk mulai mengetik pesan
              </div>
            )}
          </div>
        </section>

        {/* DETAILS PANEL */}
        {isDetailsPanelOpen && (
          <aside className="hidden border-l border-border bg-muted/20 lg:flex flex-col min-h-0 overflow-y-auto overflow-x-hidden w-full">
            {activeConversation ? (() => {
              const threadAttachments = messages.filter((m: any) => !!m.attachment)

              if (activeConversation.type === 'group') {
                return (
                  <>
                    {/* Top Bar with Title and Close Button */}
                    <div className="flex items-center justify-between border-b border-border px-4 py-2.5 shrink-0 bg-muted/30">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Detail Grup</span>
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => setIsGroupSettingsOpen(true)}
                          className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-primary transition-colors"
                          title="Pengaturan grup"
                          aria-label="Pengaturan grup"
                        >
                          <Settings className="size-3.5" />
                        </button>
                        <button 
                          onClick={() => setIsDetailsPanelOpen(false)}
                          className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
                          title="Tutup detail"
                          aria-label="Tutup detail"
                        >
                          <X className="size-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="border-b border-border p-4 text-center">
                      <div className="relative mx-auto w-max">
                        <span className={`flex size-14 items-center justify-center rounded-full border border-primary/20 shadow-sm overflow-hidden ${
                          activeConversation.avatar
                            ? 'bg-transparent'
                            : 'bg-linear-to-br from-amber-500/20 via-orange-500/20 to-purple-500/20'
                        }`}>
                          {activeConversation.avatar ? (
                            <img src={getChatAvatarSrc(activeConversation.avatar)} alt={activeConversation.name} className="size-full object-cover" />
                          ) : (
                            <Users className="size-7 text-primary" />
                          )}
                        </span>
                      </div>
                      <p className="mt-2.5 font-semibold text-sm text-foreground break-words leading-snug px-1">
                        {activeConversation.name}
                      </p>
                      
                      {activeConversation.description && (
                        <p className="text-xs text-muted-foreground mt-1.5 px-2 italic line-clamp-3">
                          "{activeConversation.description}"
                        </p>
                      )}

                      {/* Badges */}
                      <div className="mt-2.5 flex flex-wrap items-center justify-center gap-1.5">
                        <Badge variant="outline" className="text-[10px] font-medium px-2 py-0.5 border-primary/30 bg-primary/10 text-primary">
                          Grup Chat
                        </Badge>
                        <span className="inline-flex items-center gap-1 rounded-full bg-accent px-2 py-0.5 text-[10px] text-accent-foreground">
                          <Users className="size-3 text-primary" />
                          {activeConversation.members?.length || activeConversation.memberCount || 0} Anggota
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-col gap-3.5 p-4">
                      {/* Members Section */}
                      <div>
                        <p className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground mb-2">
                          Anggota ({activeConversation.members?.length || 0})
                        </p>

                        <div className="space-y-1.5 max-h-[220px] overflow-y-auto pr-1">
                          {activeConversation.members?.map((member: any) => {
                            const isMe = member.id === currentUser.id
                            const isMemberOnline = onlineUsers.has(member.id)
                            return (
                              <div 
                                key={member.id} 
                                className="flex items-center justify-between gap-2 p-2 rounded-lg bg-background/50 border border-border/60 hover:bg-muted/60 transition-colors"
                              >
                                <div className="flex items-center gap-2 min-w-0">
                                  <div className="relative shrink-0">
                                    <Avatar className="size-7">
                                      <AvatarImage src={getChatAvatarSrc(member.avatar)} alt={member.name} className="object-cover" />
                                      <AvatarFallback className={`text-[10px] font-semibold text-primary-foreground ${getAvatarColor(member.id)}`}>
                                        {member.name ? member.name[0]?.toUpperCase() : 'U'}
                                      </AvatarFallback>
                                    </Avatar>
                                    {isMemberOnline && (
                                      <span className="absolute bottom-0 right-0 size-2 rounded-full border-2 border-background bg-green-500" />
                                    )}
                                  </div>
                                  <div className="min-w-0 flex-1">
                                    <p className="text-xs font-medium truncate text-foreground flex items-center gap-1">
                                      <span>{cleanUserName(member.name)}</span>
                                      {isMe && <span className="text-[9px] text-muted-foreground">(Anda)</span>}
                                    </p>
                                    <p className="text-[10px] text-muted-foreground truncate">{member.role || 'Member'}</p>
                                  </div>
                                </div>
                                {member.isAdmin && (
                                  <Badge variant="secondary" className="text-[9px] px-1.5 py-0 h-4 bg-amber-500/10 text-amber-500 border border-amber-500/20 shrink-0">
                                    Admin
                                  </Badge>
                                )}
                              </div>
                            )
                          })}
                        </div>
                      </div>

                      {/* Shared Files Section */}
                      <div className="border-t border-border pt-3">
                        <p className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
                          Shared Files {threadAttachments.length > 0 && `(${threadAttachments.length})`}
                        </p>

                        {threadAttachments.length === 0 ? (
                          <p className="mt-2 text-xs text-muted-foreground">Belum ada file dibagikan</p>
                        ) : (
                          <div className="mt-2 space-y-1.5">
                            {threadAttachments.slice(-4).reverse().map((att: any) => {
                              const isImg = /\.(jpeg|jpg|png|gif|webp|svg)$/i.test(att.attachment)
                              const fileName = att.attachment.split('/').pop() || 'Attachment'
                              return (
                                <a
                                  key={att.id}
                                  href={att.attachment}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="flex items-center justify-between gap-2 rounded-lg border border-border bg-background/50 p-2 text-xs hover:bg-muted transition-colors group/item min-w-0"
                                >
                                  <div className="flex items-center gap-2 min-w-0 flex-1">
                                    {isImg ? (
                                      <img src={att.attachment} alt="thumb" className="size-6 rounded object-cover border border-border shrink-0" />
                                    ) : (
                                      <FileText className="size-4 text-primary shrink-0" />
                                    )}
                                    <span className="truncate text-[11px] font-medium text-foreground min-w-0">{fileName}</span>
                                  </div>
                                  <ExternalLink className="size-3 text-muted-foreground group-hover/item:text-foreground shrink-0" />
                                </a>
                              )
                            })}
                          </div>
                        )}
                      </div>
                    </div>
                  </>
                )
              }

              // Direct Thread Details
              const isResigned = activeConversation.status === 'resign'

              return (
                <>
                  {/* Top Bar with Title and Close Button */}
                  <div className="flex items-center justify-between border-b border-border px-4 py-2.5 shrink-0 bg-muted/30">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">User Details</span>
                    <button 
                      onClick={() => setIsDetailsPanelOpen(false)}
                      className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
                      title="Close details"
                      aria-label="Close details"
                    >
                      <X className="size-3.5" />
                    </button>
                  </div>

                  <div 
                    onClick={() => setIsProfileSheetOpen(true)}
                    className="border-b border-border p-4 text-center cursor-pointer hover:bg-muted/40 transition-colors group"
                    title="Click to view full profile"
                  >
                    <div className="relative mx-auto w-max">
                      <Avatar className="size-14 group-hover:scale-105 transition-transform">
                        <AvatarImage src={getChatAvatarSrc(activeConversation.avatar)} alt={activeConversation.name} className="object-cover" />
                        <AvatarFallback className={`text-base font-semibold text-primary-foreground ${getAvatarColor(activeConversation.otherUserId)}`}>
                          {activeConversation.initials}
                        </AvatarFallback>
                      </Avatar>
                      {onlineUsers.has(activeConversation.otherUserId) && (
                        <span className="absolute bottom-0 right-0 size-3 rounded-full border-2 border-background bg-green-500" />
                      )}
                    </div>
                    <p className="mt-2.5 font-semibold text-sm group-hover:text-primary transition-colors text-foreground break-words leading-snug px-1">
                      {cleanUserName(activeConversation.name)}
                    </p>
                    
                    {/* Role text */}
                    {activeConversation.role && (
                      <p className="text-xs text-muted-foreground mt-1 flex items-center justify-center gap-1.5 px-1">
                        <Shield className="size-3 text-primary shrink-0" />
                        <span className="truncate">{activeConversation.role}</span>
                      </p>
                    )}

                    {/* Status & Online badge */}
                    <div className="mt-2.5 flex flex-wrap items-center justify-center gap-1.5">
                      <Badge
                        variant="outline"
                        className={`text-[10px] font-medium px-2 py-0.5 border ${
                          isResigned
                            ? 'border-destructive/30 bg-destructive/10 text-destructive'
                            : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                        }`}
                      >
                        {isResigned ? (
                          <span className="flex items-center gap-1">
                            <UserX className="size-2.5" />
                            Resign
                          </span>
                        ) : (
                          <span className="flex items-center gap-1">
                            <UserCheck className="size-2.5" />
                            Active
                          </span>
                        )}
                      </Badge>
                      <span className="inline-flex items-center gap-1 rounded-full bg-accent px-2 py-0.5 text-[10px] text-accent-foreground">
                        <span className={`size-1.5 rounded-full ${onlineUsers.has(activeConversation.otherUserId) ? 'bg-green-500' : 'bg-muted-foreground'}`} />
                        {onlineUsers.has(activeConversation.otherUserId) ? 'Online' : formatLastSeen(lastSeenMap[activeConversation.otherUserId])}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-col gap-3.5 p-4">
                    <div>
                      <button 
                        onClick={() => setIsProfileSheetOpen(true)}
                        className="w-full flex items-center justify-center gap-2 rounded-lg border border-border bg-background py-2 text-xs font-medium text-foreground hover:bg-muted hover:border-primary/50 transition-colors shadow-xs"
                      >
                        <User className="size-3.5 text-primary" />
                        View Full Profile
                      </button>
                    </div>

                    {/* Contact / Email Info */}
                    {activeConversation.email && (
                      <div className="border-t border-border pt-3">
                        <p className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">Email</p>
                        <div className="mt-1.5 flex items-center justify-between gap-2 rounded-lg bg-background/50 border border-border p-2 min-w-0">
                          <span className="text-xs text-foreground truncate min-w-0 flex-1">{activeConversation.email}</span>
                          <button
                            onClick={() => {
                              navigator.clipboard.writeText(activeConversation.email)
                              toast.success("Email copied to clipboard")
                            }}
                            className="text-muted-foreground hover:text-foreground transition-colors p-1 shrink-0 rounded hover:bg-muted"
                            title="Copy email"
                          >
                            <Copy className="size-3.5" />
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Shared Files Section */}
                    <div className="border-t border-border pt-3">
                      <p className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
                        Shared Files {threadAttachments.length > 0 && `(${threadAttachments.length})`}
                      </p>

                      {threadAttachments.length === 0 ? (
                        <p className="mt-2 text-xs text-muted-foreground">No shared files yet</p>
                      ) : (
                        <div className="mt-2 space-y-1.5">
                          {threadAttachments.slice(-3).reverse().map((att: any) => {
                            const isImg = /\.(jpeg|jpg|png|gif|webp|svg)$/i.test(att.attachment)
                            const fileName = att.attachment.split('/').pop() || 'Attachment'
                            return (
                              <a
                                key={att.id}
                                href={att.attachment}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="flex items-center justify-between gap-2 rounded-lg border border-border bg-background/50 p-2 text-xs hover:bg-muted transition-colors group/item min-w-0"
                              >
                                <div className="flex items-center gap-2 min-w-0 flex-1">
                                  {isImg ? (
                                    <img src={att.attachment} alt="thumb" className="size-6 rounded object-cover border border-border shrink-0" />
                                  ) : (
                                    <FileText className="size-4 text-primary shrink-0" />
                                  )}
                                  <span className="truncate text-[11px] font-medium text-foreground min-w-0">{fileName}</span>
                                </div>
                                <ExternalLink className="size-3 text-muted-foreground group-hover/item:text-foreground shrink-0" />
                              </a>
                            )
                          })}
                          {threadAttachments.length > 3 && (
                            <button
                              onClick={() => setIsProfileSheetOpen(true)}
                              className="text-[11px] text-primary hover:underline font-medium w-full text-center mt-1"
                            >
                              View all {threadAttachments.length} files
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </>
              )
            })() : (
              <div className="h-full flex items-center justify-center p-4">
                <p className="text-sm text-muted-foreground">No details to show</p>
              </div>
            )}
          </aside>
        )}
      </div>

      {/* Slide-over User Profile Sheet */}
      <UserProfileSheet
        open={isProfileSheetOpen}
        onOpenChange={setIsProfileSheetOpen}
        userId={activeConversation?.type === 'thread' ? activeConversation?.otherUserId : null}
        threadId={activeConversation?.type === 'thread' ? activeConversation?.id : null}
        isOnline={activeConversation?.type === 'thread' ? onlineUsers.has(activeConversation.otherUserId) : false}
        onStartCall={(type) => startCall(type)}
      />

      {/* Create Group Dialog */}
      <CreateGroupDialog
        open={isCreateGroupOpen}
        onOpenChange={setIsCreateGroupOpen}
        onGroupCreated={(newGroup) => {
          refetchConversations()
          setActiveChatKey(`group-${newGroup.id}`)
          setActiveThreadId(null)
        }}
      />

      {/* Group Settings Sheet */}
      {activeConversation?.type === 'group' && (
        <GroupSettingsSheet
          open={isGroupSettingsOpen}
          onOpenChange={setIsGroupSettingsOpen}
          groupId={activeConversation.groupId || activeConversation.id}
          groupName={activeConversation.name}
          groupDescription={activeConversation.description}
          groupAvatar={activeConversation.avatar}
          members={activeConversation.members || []}
          currentUserId={currentUser?.id || 0}
          isCurrentUserAdmin={
            !!activeConversation.members?.find((m: any) => Number(m.id) === Number(currentUser?.id))?.isAdmin ||
            Number(activeConversation.createdBy) === Number(currentUser?.id)
          }
          onGroupDeleted={(deletedId) => {
            queryClient.setQueryData(['conversations', currentUser?.id], (old: any[] = []) =>
              (old || []).filter((c: any) => !(c.type === 'group' && c.id === deletedId))
            )
            setActiveChatKey(null)
            setActiveThreadId(null)
          }}
          onGroupUpdated={(updates) => {
            queryClient.setQueryData(
              ['conversations', currentUser?.id],
              (old: any[]) =>
                (old || []).map((c: any) =>
                  c.key === activeConversation.key
                    ? {
                        ...c,
                        ...(updates.name !== undefined && { name: updates.name }),
                        ...(updates.description !== undefined && { description: updates.description }),
                        ...(updates.avatar !== undefined && { avatar: updates.avatar }),
                        ...(updates.members !== undefined && {
                          members: updates.members,
                          memberCount: updates.members.length,
                        }),
                      }
                    : c
                )
            )
          }}
        />
      )}

      {/* Confirm Delete Message */}
      <ConfirmDeleteDialog
        open={!!messageToDelete}
        onOpenChange={(open) => !open && setMessageToDelete(null)}
        onConfirm={async () => {
          if (messageToDelete && activeConversation) {
            await deleteMessageMutation.mutateAsync({
              messageId: Number(messageToDelete.id),
              type: activeConversation.type,
            })
          }
        }}
        title="Hapus Pesan?"
        description="Pesan yang dihapus akan hilang dari percakapan untuk semua peserta."
        isLoading={deleteMessageMutation.isPending}
      />

      {/* Confirm Unsend Message */}
      <Dialog open={!!messageToUnsend} onOpenChange={(open) => !open && setMessageToUnsend(null)}>
        <DialogContent className="sm:max-w-[420px]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Undo2 className="size-4 text-amber-500" /> Tarik Pesan (Unsend)?
            </DialogTitle>
            <DialogDescription className="text-xs">
              Pesan ini akan ditarik dan digantikan dengan keterangan &ldquo;This message was unsent&rdquo; untuk semua peserta.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={() => setMessageToUnsend(null)} disabled={unsendMessageMutation.isPending}>
              Batal
            </Button>
            <Button
              type="button"
              variant="default"
              className="bg-amber-600 hover:bg-amber-700 text-white gap-1.5"
              disabled={unsendMessageMutation.isPending}
              onClick={() => {
                if (messageToUnsend && activeConversation) {
                  unsendMessageMutation.mutate({
                    messageId: Number(messageToUnsend.id),
                    type: activeConversation.type,
                  })
                }
              }}
            >
              {unsendMessageMutation.isPending && <Loader2 className="size-3.5 animate-spin" />}
              Tarik Pesan
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Confirm End Conversation */}
      <Dialog open={isEndChatDialogOpen} onOpenChange={setIsEndChatDialogOpen}>
        <DialogContent className="sm:max-w-[420px]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Trash2 className="size-4 text-destructive" /> Akhiri &amp; Hapus Percakapan?
            </DialogTitle>
            <DialogDescription className="text-xs">
              Percakapan ini beserta seluruh riwayat pesan di dalamnya akan dihapus permanen untuk kedua pihak dan hilang dari daftar chat.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={() => setIsEndChatDialogOpen(false)} disabled={endThreadMutation.isPending}>
              Batal
            </Button>
            <Button
              type="button"
              variant="destructive"
              className="gap-1.5"
              disabled={endThreadMutation.isPending}
              onClick={() => {
                if (activeConversation?.type === 'thread') {
                  endThreadMutation.mutate(activeConversation.id)
                }
              }}
            >
              {endThreadMutation.isPending && <Loader2 className="size-3.5 animate-spin" />}
              Akhiri &amp; Hapus Permanen
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
