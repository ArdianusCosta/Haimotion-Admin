'use client'

import { useState, useEffect, useRef } from 'react'
import { useDataChannel } from '@livekit/components-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Send, X, MessageSquare } from 'lucide-react'
import { toast } from 'sonner'

interface ChatMessage {
  id: number | string
  sender_name: string
  sender_type: string
  message: string
  created_at: string
}

interface MeetingChatPanelProps {
  meetingCode: string
  participantId: number | null
  sessionToken?: string
  allowChat: boolean
  onClose: () => void
  onUnreadMessage?: () => void
}

export function MeetingChatPanel({
  meetingCode,
  participantId,
  sessionToken,
  allowChat,
  onClose,
}: MeetingChatPanelProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [input, setInput] = useState('')
  const [isSending, setIsSending] = useState(false)
  const bottomRef = useRef<HTMLDivElement | null>(null)

  const { send } = useDataChannel('meeting-chat', (msg) => {
    try {
      const decoded = JSON.parse(new TextDecoder().decode(msg.payload))
      if (decoded?.type === 'chat' && decoded?.message) {
        setMessages((prev) => {
          if (prev.some((m) => m.id === decoded.message.id)) return prev
          return [...prev, decoded.message]
        })
      }
    } catch {
      // Ignore malformed data packets
    }
  })

  useEffect(() => {
    let active = true
    async function loadMessages() {
      try {
        const params = new URLSearchParams()
        if (participantId) params.set('participantId', String(participantId))
        if (sessionToken) params.set('sessionToken', sessionToken)

        const res = await fetch(`/api/meetings/${meetingCode}/messages?${params.toString()}`)
        if (!res.ok) return
        const data = await res.json()
        if (active && Array.isArray(data.messages)) {
          setMessages(data.messages)
        }
      } catch (err) {
        console.error('Failed to load meeting messages:', err)
      }
    }
    loadMessages()
    return () => {
      active = false
    }
  }, [meetingCode, participantId, sessionToken])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages.length])

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault()
    const text = input.trim()
    if (!text || isSending) return

    setIsSending(true)
    try {
      const res = await fetch(`/api/meetings/${meetingCode}/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          participantId,
          sessionToken,
          message: text,
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        toast.error(data.error || 'Failed to send message')
        return
      }

      const savedMsg: ChatMessage = data.message
      setMessages((prev) => [...prev, savedMsg])
      setInput('')

      // Broadcast instantaneously over LiveKit DataChannel
      try {
        const payload = new TextEncoder().encode(JSON.stringify({ type: 'chat', message: savedMsg }))
        await send(payload, { reliable: true })
      } catch {
        // DataChannel broadcast best-effort; already persisted in MySQL
      }
    } catch {
      toast.error('Failed to send message')
    } finally {
      setIsSending(false)
    }
  }

  return (
    <aside className="w-80 bg-[#121216] border-l border-zinc-800 flex flex-col h-full shrink-0 text-zinc-100">
      <div className="h-14 px-4 border-b border-zinc-800 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2 font-semibold text-sm">
          <MessageSquare className="size-4 text-orange-400" />
          <span>Meeting Chat</span>
        </div>
        <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-zinc-800 text-zinc-400">
          <X className="size-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {messages.length === 0 ? (
          <div className="text-center text-xs text-zinc-500 py-10">
            No messages yet. Start the conversation!
          </div>
        ) : (
          messages.map((m) => (
            <div key={m.id} className="space-y-1">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-xs font-semibold text-zinc-200 flex items-center gap-1.5">
                  {m.sender_name}
                  {m.sender_type === 'GUEST' && (
                    <span className="text-[9px] px-1 py-0.2 rounded bg-orange-500/20 text-orange-400">
                      Guest
                    </span>
                  )}
                </span>
                <span className="text-[10px] text-zinc-500">
                  {new Date(m.created_at).toLocaleTimeString('id-ID', {
                    hour: '2-digit',
                    minute: '2-digit',
                    timeZone: 'Asia/Jakarta',
                  })}
                </span>
              </div>
              <div className="text-xs text-zinc-300 bg-zinc-900/80 border border-zinc-800/80 rounded-lg px-3 py-2 break-words">
                {m.message}
              </div>
            </div>
          ))
        )}
        <div ref={bottomRef} />
      </div>

      <form onSubmit={handleSend} className="p-3 border-t border-zinc-800 flex items-center gap-2">
        <Input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          disabled={!allowChat || isSending}
          placeholder={allowChat ? 'Send a message...' : 'Chat disabled by host'}
          className="bg-zinc-900 border-zinc-700 text-white placeholder:text-zinc-500 h-9 text-xs"
        />
        <Button
          type="submit"
          size="icon"
          disabled={!allowChat || isSending || !input.trim()}
          className="h-9 w-9 bg-orange-500 hover:bg-orange-600 text-white shrink-0"
        >
          <Send className="size-3.5" />
        </Button>
      </form>
    </aside>
  )
}
