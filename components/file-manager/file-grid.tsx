'use client'

import React, { useState } from 'react'
import { Folder as FolderIcon, FileImage, FileSpreadsheet, File as FileIcon, MoreHorizontal, Download, Trash2, Edit2, Share2, Star, ArrowRight, Eye } from 'lucide-react'
import { Skeleton } from '@/components/ui/skeleton'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { toast } from 'sonner'
import { FileItem, ActionItem } from '@/types/file-manager'

type FileGridProps = {
  view: 'grid' | 'list'
  isLoading: boolean
  combinedItems: FileItem[]
  filter: string | null
  userId: number | undefined
  setUploadOpen: (open: boolean) => void
  navigateFolder: (id: number | null, name: string) => void
  setActionItem: (item: ActionItem) => void
  setRenameValue: (val: string) => void
  setRenameOpen: (open: boolean) => void
  setMoveOpen: (open: boolean) => void
  setShareOpen: (open: boolean) => void
  setDeleteOpen: (open: boolean) => void
  updateFolderMut: any
  updateFileMut: any
}

export function FileGrid({ 
  view, isLoading, combinedItems, filter, userId, 
  setUploadOpen, navigateFolder, setActionItem, setRenameValue, 
  setRenameOpen, setMoveOpen, setShareOpen, setDeleteOpen,
  updateFolderMut, updateFileMut
}: FileGridProps) {
  const [failedThumbs, setFailedThumbs] = useState<Record<string, boolean>>({})
  const [previewItem, setPreviewItem] = useState<FileItem | null>(null)

  const handleDownloadFile = async (item: FileItem) => {
    try {
      const res = await fetch(`/api/file-manager/files/${item.dbId}/download?userId=${userId}`)
      const data = await res.json()
      if (data.url) {
        const a = document.createElement('a')
        a.href = data.url
        a.download = data.originalName
        document.body.appendChild(a)
        a.click()
        document.body.removeChild(a)
        toast.success('Download started')
      }
    } catch (err) {
      console.error('Download failed', err)
      toast.error('Failed to download file')
    }
  }
  if (isLoading) {
    if (view === 'grid') {
      return (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="rounded-xl border border-border bg-card p-4 space-y-3 animate-in fade-in duration-500">
              <div className="flex items-start justify-between">
                <Skeleton className="size-10 rounded-lg" />
                <Skeleton className="size-6 rounded-md" />
              </div>
              <Skeleton className="h-4 w-3/4" />
              <Skeleton className="h-3 w-1/2" />
            </div>
          ))}
        </div>
      )
    }
    return (
      <div className="flex flex-col gap-2">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="flex items-center gap-4 rounded-xl border border-border bg-card p-3 animate-in fade-in duration-500">
            <Skeleton className="size-9 rounded-lg shrink-0" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-4 w-40" />
              <Skeleton className="h-3 w-24" />
            </div>
            <Skeleton className="h-6 w-16 rounded-full" />
          </div>
        ))}
      </div>
    )
  }

  if (combinedItems.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border p-12 text-center">
        <FolderIcon className="size-12 text-muted-foreground/50 mb-4" />
        <h3 className="text-lg font-medium">No files here yet</h3>
        <p className="text-sm text-muted-foreground mt-1 mb-4">
          Upload a file or create a new folder to get started.
        </p>
        <Button onClick={() => setUploadOpen(true)}>Upload File</Button>
      </div>
    )
  }

  return (
    <>
    <div className={view === 'grid' ? 'grid gap-4 sm:grid-cols-2 lg:grid-cols-3' : 'flex flex-col gap-2'}>
      {combinedItems.map((item) => {
        const showThumb = Boolean(item.kind !== 'folder' && item.thumbnailUrl && !failedThumbs[item.id])
        return (
        <div 
          key={item.id} 
          draggable
          onDragStart={(e) => {
            e.dataTransfer.setData('application/json', JSON.stringify({ dbId: item.dbId, kind: item.kind }))
          }}
          onDragOver={(e) => {
            if (item.kind === 'folder') {
              e.preventDefault()
              e.stopPropagation()
            }
          }}
          onDrop={(e) => {
            if (item.kind === 'folder') {
              e.preventDefault()
              e.stopPropagation()
              try {
                const data = JSON.parse(e.dataTransfer.getData('application/json'))
                if (data.dbId === item.dbId && data.kind === 'folder') return // cannot move to itself
                if (data.kind === 'folder') {
                  updateFolderMut.mutate({ id: data.dbId, action: 'move', payload: { parentId: item.dbId } })
                } else {
                  updateFileMut.mutate({ id: data.dbId, action: 'move', payload: { folderId: item.dbId } })
                }
              } catch (err) {
                // Not an internal drag
              }
            }
          }}
          className={`group flex items-center gap-3 rounded-xl border border-border bg-card p-4 transition-colors hover:border-primary/40 hover:bg-muted/30 ${view === 'grid' ? 'flex-col items-start' : ''}`}
        >
          {view === 'grid' && showThumb && (
            <div
              onClick={() => setPreviewItem(item)}
              className="relative w-full h-36 rounded-lg overflow-hidden bg-muted/60 border border-border/50 cursor-pointer mb-1"
            >
              <img
                src={item.thumbnailUrl}
                alt={item.name}
                loading="lazy"
                onError={() => setFailedThumbs((prev) => ({ ...prev, [item.id]: true }))}
                className="size-full object-cover transition-transform duration-200 group-hover:scale-105"
              />
            </div>
          )}
          <div 
            className="flex w-full items-center gap-3 cursor-pointer"
            onClick={() => {
              if (item.kind === 'folder') {
                navigateFolder(item.dbId, item.name)
              } else {
                setPreviewItem(item)
              }
            }}
          >
            <div className={`flex size-10 shrink-0 items-center justify-center rounded-lg overflow-hidden ${item.kind === 'folder' ? 'bg-primary/10 text-primary' : 'bg-muted text-muted-foreground'}`}>
              {view === 'list' && showThumb ? (
                <img
                  src={item.thumbnailUrl}
                  alt={item.name}
                  loading="lazy"
                  onError={() => setFailedThumbs((prev) => ({ ...prev, [item.id]: true }))}
                  className="size-full object-cover"
                />
              ) : item.kind === 'folder' ? <FolderIcon className="size-5" /> : 
               item.kind === 'image' ? <FileImage className="size-5" /> : 
               item.kind === 'sheet' ? <FileSpreadsheet className="size-5" /> : 
               <FileIcon className="size-5" />}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium flex items-center gap-2">
                {item.name}
                {item.isStarred && <Star className="size-3 text-yellow-500 fill-yellow-500" />}
              </p>
              <p className="mt-1 flex items-center gap-2 text-xs text-muted-foreground">
                <span>{item.type} {item.kind !== 'folder' && `· ${item.size}`}</span>
                {filter === 'shared' && item.sharedBy && <span>· Shared by {item.sharedBy} ({item.permission})</span>}
                {item.shares && item.shares.length > 0 && (
                  <span className="flex items-center gap-1.5 ml-2 border-l border-border pl-2">
                    <span className="flex -space-x-1.5">
                      {item.shares.slice(0, 3).map((share: any) => (
                        <Avatar key={share.shared_with_user?.id || share.id} className="size-5 border-2 border-card ring-0">
                          <AvatarImage src={share.shared_with_user?.avatar || ''} />
                          <AvatarFallback className="text-[9px] font-medium uppercase">{share.shared_with_user?.firstname?.[0] || 'U'}</AvatarFallback>
                        </Avatar>
                      ))}
                    </span>
                    <span className="text-[10px] text-muted-foreground font-medium">
                      {item.shares.length} {item.shares.length === 1 ? 'person' : 'people'}
                    </span>
                  </span>
                )}
              </p>
            </div>
            
            <DropdownMenu>
              <DropdownMenuTrigger 
                className="rounded-md p-1.5 text-muted-foreground opacity-0 hover:bg-muted group-hover:opacity-100" 
                aria-label={`More options for ${item.name}`}
                onClick={e => e.stopPropagation()}
              >
                <MoreHorizontal className="size-4" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {item.kind !== 'folder' && (
                  <>
                    <DropdownMenuItem onClick={async (e) => {
                      e.stopPropagation()
                      try {
                        const res = await fetch(`/api/file-manager/files/${item.dbId}/download?userId=${userId}`)
                        const data = await res.json()
                        if (data.url) {
                          const a = document.createElement('a')
                          a.href = data.url
                          a.download = data.originalName
                          document.body.appendChild(a)
                          a.click()
                          document.body.removeChild(a)
                          toast.success('Download started')
                        }
                      } catch (err) {
                        console.error('Download failed', err)
                        toast.error('Failed to download file')
                      }
                    }}>
                      <Download className="mr-2 size-4" /> Download
                    </DropdownMenuItem>
                    
                    {(item.permission === 'owner' || item.permission === 'manager' || item.permission === 'editor') && (
                      <>
                        <DropdownMenuItem onClick={(e) => {
                          e.stopPropagation()
                          updateFileMut.mutate({ id: item.dbId, action: 'star', payload: { is_starred: !item.isStarred } })
                        }}>
                          <Star className="mr-2 size-4" /> {item.isStarred ? 'Unstar' : 'Star'}
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={(e) => {
                          e.stopPropagation()
                          setActionItem({ id: item.id, dbId: item.dbId, name: item.name, kind: item.kind })
                          setRenameValue(item.name)
                          setRenameOpen(true)
                        }}>
                          <Edit2 className="mr-2 size-4" /> Rename
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={(e) => {
                          e.stopPropagation()
                          setActionItem({ id: item.id, dbId: item.dbId, name: item.name, kind: item.kind })
                          setMoveOpen(true)
                        }}>
                          <ArrowRight className="mr-2 size-4" /> Move
                        </DropdownMenuItem>
                      </>
                    )}
                    
                    {(item.permission === 'owner' || item.permission === 'manager') && (
                      <>
                        <DropdownMenuItem onClick={(e) => {
                          e.stopPropagation()
                          setActionItem({ id: item.id, dbId: item.dbId, name: item.name, kind: item.kind })
                          setShareOpen(true)
                        }}>
                          <Share2 className="mr-2 size-4" /> Share
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={(e) => {
                          e.stopPropagation()
                          setActionItem({ id: item.id, dbId: item.dbId, name: item.name, kind: item.kind })
                          setDeleteOpen(true)
                        }} className="text-red-600 focus:text-red-600 focus:bg-red-50">
                          <Trash2 className="mr-2 size-4" /> Delete
                        </DropdownMenuItem>
                      </>
                    )}
                  </>
                )}
                {item.kind === 'folder' && (
                  <>
                    <DropdownMenuItem onClick={(e) => {
                       e.stopPropagation()
                       navigateFolder(item.dbId, item.name)
                    }}>
                       <FolderIcon className="mr-2 size-4" /> Open
                    </DropdownMenuItem>

                    {(item.permission === 'owner' || item.permission === 'manager' || item.permission === 'editor') && (
                      <>
                        <DropdownMenuItem onClick={(e) => {
                          e.stopPropagation()
                          setActionItem({ id: item.id, dbId: item.dbId, name: item.name, kind: item.kind })
                          setRenameValue(item.name)
                          setRenameOpen(true)
                        }}>
                          <Edit2 className="mr-2 size-4" /> Rename
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={(e) => {
                          e.stopPropagation()
                          setActionItem({ id: item.id, dbId: item.dbId, name: item.name, kind: item.kind })
                          setMoveOpen(true)
                        }}>
                          <ArrowRight className="mr-2 size-4" /> Move
                        </DropdownMenuItem>
                      </>
                    )}

                    {(item.permission === 'owner' || item.permission === 'manager') && (
                      <>
                        <DropdownMenuItem onClick={(e) => {
                          e.stopPropagation()
                          setActionItem({ id: item.id, dbId: item.dbId, name: item.name, kind: item.kind })
                          setShareOpen(true)
                        }}>
                          <Share2 className="mr-2 size-4" /> Share
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={(e) => {
                          e.stopPropagation()
                          setActionItem({ id: item.id, dbId: item.dbId, name: item.name, kind: item.kind })
                          setDeleteOpen(true)
                        }} className="text-red-600 focus:text-red-600 focus:bg-red-50">
                          <Trash2 className="mr-2 size-4" /> Delete
                        </DropdownMenuItem>
                      </>
                    )}
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
          
          {view === 'grid' && (
            <div className="mt-3 flex w-full items-center justify-between border-t border-border pt-3 text-[11px] text-muted-foreground">
              <span>{new Date(item.updatedAt).toLocaleDateString()}</span>
              <button
                type="button"
                onClick={() => {
                  if (item.kind === 'folder') navigateFolder(item.dbId, item.name)
                  else setPreviewItem(item)
                }}
                className="font-medium text-primary hover:underline cursor-pointer"
              >
                Open
              </button>
            </div>
          )}
        </div>
        )
      })}
    </div>

    <Dialog open={!!previewItem} onOpenChange={(open) => !open && setPreviewItem(null)}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="truncate pr-6 text-base">{previewItem?.name}</DialogTitle>
        </DialogHeader>
        {previewItem && (
          <div className="flex flex-col items-center justify-center rounded-xl border border-border bg-muted/30 p-4 min-h-[240px] max-h-[65vh] overflow-hidden">
            {previewItem.thumbnailUrl && !failedThumbs[`lg-${previewItem.id}`] ? (
              <img
                src={`${previewItem.thumbnailUrl}&size=1200`}
                alt={previewItem.name}
                onError={() => setFailedThumbs((prev) => ({ ...prev, [`lg-${previewItem.id}`]: true }))}
                className="max-h-[58vh] w-auto rounded-lg object-contain"
              />
            ) : (
              <div className="flex flex-col items-center gap-2 py-8 text-muted-foreground">
                <Eye className="size-10 opacity-40" />
                <p className="text-xs">Preview tidak tersedia untuk tipe file ini ({previewItem.type}).</p>
              </div>
            )}
          </div>
        )}
        <DialogFooter className="gap-2 sm:justify-between">
          <span className="text-xs text-muted-foreground self-center">
            {previewItem?.type} · {previewItem?.size}
          </span>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={() => setPreviewItem(null)}>
              Tutup
            </Button>
            {previewItem && (
              <Button size="sm" className="gap-1.5" onClick={() => handleDownloadFile(previewItem)}>
                <Download className="size-4" />
                Download
              </Button>
            )}
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
    </>
  )
}
