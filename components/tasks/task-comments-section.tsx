'use client'

import { Loader2, Tag, X, Inbox, MessageSquare } from 'lucide-react'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { useTasks } from './tasks-provider'
import { useTaskComments } from '@/hooks/use-task-comments'

interface TaskCommentsSectionProps {
  taskId: number
  enabled: boolean
}

export function TaskCommentsSection({ taskId, enabled }: TaskCommentsSectionProps) {
  const { users, currentUserId } = useTasks()

  const {
    comments,
    newComment,
    setNewComment,
    replyToId,
    setReplyToId,
    mentionOpen,
    setMentionOpen,
    mentionSearch,
    setMentionSearch,
    commentsEndRef,
    postCommentMut,
  } = useTaskComments(taskId, enabled)

  const rootComments = comments.filter((c) => !c.parent_id)

  return (
    <div className="space-y-3">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <MessageSquare className="size-3.5 text-primary" />
          <Label className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            Comments
          </Label>
          <span className="flex size-5 items-center justify-center rounded-full bg-primary/15 text-primary text-[10px] font-bold">
            {comments.length}
          </span>
        </div>
      </div>

      {/* Comments List */}
      <div className="space-y-3.5 max-h-[280px] overflow-y-auto custom-scrollbar rounded-xl border border-border/40 bg-card/60 p-3.5">
        {comments.length > 0 ? (
          rootComments.map((comment) => {
            const commentUser = users.find((u: any) => Number(u.id) === Number(comment.user_id))
            const avatarFallback = commentUser?.name ? commentUser.name[0].toUpperCase() : 'U'
            const replies = comments.filter((c) => c.parent_id === comment.id)
            const isMine = Number(comment.user_id) === currentUserId

            return (
              <div key={comment.id} className="space-y-2.5">
                <div className={`flex gap-2.5 text-xs group ${isMine ? 'flex-row-reverse' : ''}`}>
                  <Avatar className="size-7 shrink-0 mt-0.5 border border-border/50 shadow-xs">
                    <AvatarFallback className="bg-muted text-[10px] font-bold">
                      {avatarFallback}
                    </AvatarFallback>
                  </Avatar>
                  <div className={`flex flex-col ${isMine ? 'items-end' : 'items-start'} max-w-[85%]`}>
                    <div className={`flex items-center gap-1.5 mb-1 ${isMine ? 'flex-row-reverse' : ''}`}>
                      <span className="font-semibold text-xs text-foreground">
                        {commentUser?.name || 'Unknown User'}
                      </span>
                      <span className="text-[10px] text-muted-foreground/70">
                        {new Date(comment.created_at).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                    <div
                      className={`px-3.5 py-2 rounded-2xl text-xs leading-relaxed shadow-xs border ${
                        isMine
                          ? 'bg-primary text-primary-foreground border-primary rounded-tr-none'
                          : 'bg-card text-foreground border-border/50 rounded-tl-none'
                      }`}
                    >
                      {comment.comment.split(/(@\w+(?:\s\w+)?)/g).map((part: string, i: number) =>
                        part.startsWith('@') ? (
                          <span
                            key={i}
                            className={`font-semibold px-1 rounded-sm ${
                              isMine ? 'bg-primary-foreground/20' : 'bg-primary/15 text-primary'
                            }`}
                          >
                            {part}
                          </span>
                        ) : (
                          part
                        )
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => setReplyToId(comment.id)}
                      className={`text-[10px] font-medium text-muted-foreground hover:text-primary transition-colors opacity-0 group-hover:opacity-100 mt-1 cursor-pointer ${
                        isMine ? 'mr-1' : 'ml-1'
                      }`}
                    >
                      Reply
                    </button>
                  </div>
                </div>

                {replies.length > 0 && (
                  <div className="space-y-2.5 mt-2 pl-7 border-l-2 border-border/30 ml-3">
                    {replies.map((reply) => {
                      const replyUser = users.find((u: any) => Number(u.id) === Number(reply.user_id))
                      const rFallback = replyUser?.name ? replyUser.name[0].toUpperCase() : 'U'
                      const isReplyMine = Number(reply.user_id) === currentUserId

                      return (
                        <div
                          key={reply.id}
                          className={`flex gap-2 text-xs group pl-2 ${isReplyMine ? 'flex-row-reverse' : ''}`}
                        >
                          <Avatar className="size-5 shrink-0 mt-0.5 border border-border/50">
                            <AvatarFallback className="bg-muted text-[9px] font-bold">
                              {rFallback}
                            </AvatarFallback>
                          </Avatar>
                          <div
                            className={`flex flex-col ${isReplyMine ? 'items-end' : 'items-start'} max-w-[85%]`}
                          >
                            <div
                              className={`flex items-center gap-1.5 mb-1 ${
                                isReplyMine ? 'flex-row-reverse' : ''
                              }`}
                            >
                              <span className="font-medium text-[11px] text-foreground/90">
                                {replyUser?.name || 'Unknown User'}
                              </span>
                              <span className="text-[9px] text-muted-foreground/60">
                                {new Date(reply.created_at).toLocaleTimeString([], {
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}
                              </span>
                            </div>
                            <div
                              className={`px-3 py-1.5 text-xs rounded-xl leading-relaxed shadow-xs border ${
                                isReplyMine
                                  ? 'bg-primary/95 text-primary-foreground border-primary rounded-tr-none'
                                  : 'bg-card text-foreground border-border/50 rounded-tl-none'
                              }`}
                            >
                              {reply.comment.split(/(@\w+(?:\s\w+)?)/g).map((part: string, i: number) =>
                                part.startsWith('@') ? (
                                  <span
                                    key={i}
                                    className={`font-semibold px-1 rounded-sm ${
                                      isReplyMine
                                        ? 'bg-primary-foreground/20'
                                        : 'bg-primary/15 text-primary'
                                    }`}
                                  >
                                    {part}
                                  </span>
                                ) : (
                                  part
                                )
                              )}
                            </div>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            )
          })
        ) : (
          <div className="flex flex-col items-center justify-center text-center opacity-70 px-4 py-6">
            <div className="size-10 rounded-full bg-muted/50 border border-border/40 flex items-center justify-center mb-2">
              <Inbox className="size-5 text-muted-foreground" />
            </div>
            <p className="text-xs font-semibold">No comments yet</p>
            <p className="text-[11px] text-muted-foreground mt-0.5 max-w-[200px]">
              Discuss this task, mention colleagues, and track updates.
            </p>
          </div>
        )}
        <div ref={commentsEndRef} className="h-1" />
      </div>

      {/* Comment Input Area */}
      <div className="relative">
        {replyToId && (
          <div className="flex items-center justify-between bg-primary/5 px-3 py-1.5 rounded-t-lg text-xs border border-b-0 border-primary/20 -mb-1 pb-2 relative z-0">
            <span className="text-primary font-medium flex items-center gap-1.5 text-[11px]">
              Replying to comment...
            </span>
            <button
              type="button"
              onClick={() => setReplyToId(null)}
              className="hover:bg-primary/10 rounded-full p-0.5 text-primary cursor-pointer"
            >
              <X className="size-3" />
            </button>
          </div>
        )}

        {mentionOpen && (
          <div className="absolute bottom-[calc(100%+4px)] left-0 right-0 max-h-44 overflow-y-auto rounded-xl border border-border/80 bg-popover shadow-xl custom-scrollbar z-[120] animate-in slide-in-from-bottom-2">
            {users
              .filter((u: any) => u.name.toLowerCase().includes(mentionSearch.toLowerCase()))
              .map((u: any) => (
                <div
                  key={u.id}
                  className="flex cursor-pointer items-center gap-2.5 px-3 py-1.5 text-xs transition-colors hover:bg-muted"
                  onClick={() => {
                    const beforeMention = newComment.substring(0, newComment.lastIndexOf('@'))
                    setNewComment(beforeMention + '@' + u.name + ' ')
                    setMentionOpen(false)
                    setMentionSearch('')
                  }}
                >
                  <Avatar className="size-5 shrink-0 border border-border/50">
                    <AvatarFallback className="bg-primary/10 text-primary text-[9px] font-bold">
                      {u.name[0].toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                  <span className="font-medium">{u.name}</span>
                </div>
              ))}
            {users.filter((u: any) => u.name.toLowerCase().includes(mentionSearch.toLowerCase()))
              .length === 0 && (
              <div className="px-3 py-3 text-center text-xs text-muted-foreground">
                No team members found
              </div>
            )}
          </div>
        )}

        <div className="relative flex flex-col rounded-xl border border-border/60 bg-card focus-within:border-primary/50 focus-within:ring-1 focus-within:ring-primary/50 overflow-hidden transition-all shadow-xs z-10">
          <textarea
            placeholder="Write a comment... (Type @ to mention)"
            value={newComment}
            onChange={(e) => {
              const val = e.target.value
              setNewComment(val)
              const match = val.match(/@(\w*)$/)
              if (match) {
                setMentionOpen(true)
                setMentionSearch(match[1])
              } else {
                setMentionOpen(false)
              }
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault()
                if (newComment.trim()) postCommentMut.mutate()
              }
            }}
            className="min-h-[68px] w-full resize-none bg-transparent px-3 py-2 text-xs outline-none placeholder:text-muted-foreground/70 custom-scrollbar"
          />
          <div className="flex items-center justify-between px-2.5 py-1.5 bg-muted/15 border-t border-border/30">
            <button
              type="button"
              onClick={() => {
                setMentionOpen(true)
                setNewComment(newComment + '@')
              }}
              className="p-1 rounded-md hover:bg-muted text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
              title="Mention user"
            >
              <Tag className="size-3.5" />
            </button>
            <Button
              type="button"
              size="sm"
              className="h-7 text-[11px] font-semibold px-3 rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 transition-colors cursor-pointer"
              onClick={() => postCommentMut.mutate()}
              disabled={!newComment.trim() || postCommentMut.isPending}
            >
              {postCommentMut.isPending ? <Loader2 className="size-3 animate-spin mr-1" /> : null}
              Post Comment
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}
