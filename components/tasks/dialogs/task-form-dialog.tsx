'use client'

import { useState } from 'react'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Button } from '@/components/ui/button'
import { Loader2, X, CalendarIcon, FolderDot, Link2, ExternalLink } from 'lucide-react'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { TASK_STATUS_MAP } from '@/types/tasks'
import { useTasks } from '../tasks-provider'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'

function getStatusDot(status: number) {
  switch (status) {
    case 0: return 'bg-amber-500 shadow-[0_0_8px_rgba(245,158,11,0.5)]' // Pending
    case 1: return 'bg-slate-400' // To Do
    case 6: return 'bg-sky-400 shadow-[0_0_8px_rgba(56,189,248,0.5)]' // Started
    case 2: return 'bg-blue-500 shadow-[0_0_8px_rgba(59,130,246,0.5)]' // In Progress
    case 3: return 'bg-purple-500 shadow-[0_0_8px_rgba(168,85,247,0.5)]' // In Review
    case 4: return 'bg-orange-500 shadow-[0_0_8px_rgba(249,115,22,0.5)]' // Revisions
    case 7: return 'bg-yellow-600' // Hold
    case 8: return 'bg-red-500 shadow-[0_0_8px_rgba(239,68,68,0.5)]' // Overdue
    case 5: return 'bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.5)]' // Done
    default: return 'bg-primary'
  }
}

export function TaskFormDialog({ 
  formData, setFormData, 
  handleSaveTask, 
  saveTaskMutation 
}: { 
  formData: any, 
  setFormData: any,
  handleSaveTask: (e: React.FormEvent) => void,
  saveTaskMutation: any
}) {
  const { taskDialogOpen, setTaskDialogOpen, projects, users } = useTasks()
  const [showAssigneeDropdown, setShowAssigneeDropdown] = useState(false)
  const [assigneeSearchQuery, setAssigneeSearchQuery] = useState('')
  const todayStr = new Date().toISOString().split('T')[0]

  const selectedProject = projects.find((p: any) => Number(p.id) === Number(formData.projectId))
  const availableAssignees =
    selectedProject?.members && selectedProject.members.length > 0
      ? selectedProject.members
      : users

  return (
    <Dialog open={taskDialogOpen} onOpenChange={setTaskDialogOpen}>
      <DialogContent className="sm:max-w-[620px] w-[95vw] p-0 overflow-hidden border-border/60 shadow-2xl rounded-2xl">
        <div className="flex flex-col max-h-[88vh]">
          
          {/* Task Form */}
          <form onSubmit={handleSaveTask} className="flex flex-col flex-1 min-w-0 min-h-0 bg-background/50 backdrop-blur-sm">
            <div className="px-6 py-4 pr-12 border-b border-border/50 bg-background/95 shrink-0">
              <DialogHeader>
                <DialogTitle className="text-lg font-bold tracking-tight">{formData.id ? 'Task Details' : 'Create New Task'}</DialogTitle>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {formData.id > 0 ? 'Manage task details, assignees, reference links, and status.' : 'Fill in the task details, assign team members, and attach design references.'}
                </p>
              </DialogHeader>
            </div>
            
            <div className="flex-1 overflow-y-auto custom-scrollbar px-6 py-5 space-y-5">
              {/* Section 1: Basic Information */}
              <div className="space-y-4">
                <div className="flex items-center gap-2">
                  <span className="size-2 rounded-full bg-primary" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground/90">Basic Information</h3>
                </div>

                <div className="flex flex-col gap-2">
                  <Label htmlFor="title" className="text-xs font-semibold text-muted-foreground">Task Title</Label>
                  <Input 
                    id="title" 
                    value={formData.title} 
                    onChange={e => setFormData({...formData, title: e.target.value})} 
                    required 
                    placeholder="E.g., Update landing page copy" 
                    className="bg-card/50 text-sm font-medium h-10 rounded-lg border-border/60 transition-all focus:bg-background shadow-xs"
                  />
                </div>
                
                {/* 2-Column Row for Project & Status */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 w-full">
                  {/* Project Selector */}
                  <div className="flex flex-col gap-2 min-w-0">
                    <Label htmlFor="project" className="text-xs font-semibold text-muted-foreground">Project</Label>
                    <Select 
                      value={formData.projectId ? formData.projectId.toString() : ""} 
                      onValueChange={(v) => {
                        const nextProjectId = parseInt(v)
                        const nextProject = projects.find((p: any) => Number(p.id) === nextProjectId)
                        const nextMemberIds = new Set(
                          (nextProject?.members || []).map((m: any) => Number(m.id))
                        )
                        const filteredAssignees = nextMemberIds.size > 0
                          ? (formData.assignees || []).filter((id: number) => nextMemberIds.has(Number(id)))
                          : formData.assignees
                        setFormData({ ...formData, projectId: nextProjectId, assignees: filteredAssignees })
                      }}
                    >
                      <SelectTrigger className="!w-full !h-10 bg-card/50 border-border/60 rounded-lg shadow-xs transition-colors hover:bg-card/80 px-3">
                        <div className="flex items-center gap-2 text-foreground min-w-0 flex-1 overflow-hidden">
                          <FolderDot className="size-4 text-primary shrink-0" />
                          <SelectValue placeholder="Select project...">
                            {(val: any) => {
                              const pId = val || (formData.projectId ? formData.projectId.toString() : '')
                              const proj = projects.find((p: any) => Number(p.id) === Number(pId))
                              return (
                                <span className="truncate text-xs sm:text-sm font-medium text-foreground">
                                  {proj?.name || (pId ? `Project #${pId}` : 'Select project...')}
                                </span>
                              )
                            }}
                          </SelectValue>
                        </div>
                      </SelectTrigger>
                      <SelectContent className="max-h-60 overflow-y-auto">
                        {projects.map((p: any) => (
                          <SelectItem key={p.id} value={p.id.toString()} className="cursor-pointer">
                            <div className="flex items-center gap-2.5 py-0.5 truncate">
                              <FolderDot className="size-3.5 text-primary shrink-0" />
                              <span className="truncate font-medium text-xs sm:text-sm">{p.name}</span>
                            </div>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  
                  {/* Status Selector */}
                  <div className="flex flex-col gap-2 min-w-0">
                    <Label htmlFor="status" className="text-xs font-semibold text-muted-foreground">Status</Label>
                    <Select 
                      value={formData.status !== undefined && formData.status !== null ? formData.status.toString() : "0"} 
                      onValueChange={(v) => setFormData({...formData, status: parseInt(v)})}
                    >
                      <SelectTrigger className="!w-full !h-10 bg-card/50 border-border/60 rounded-lg shadow-xs transition-colors hover:bg-card/80 px-3">
                        <div className="flex items-center gap-2 text-foreground min-w-0 flex-1 overflow-hidden">
                          <SelectValue placeholder="Select status...">
                            {(val: any) => {
                              const sId = val !== undefined && val !== null && val !== "" ? parseInt(val) : formData.status
                              const label = TASK_STATUS_MAP[sId] || 'Pending'
                              return (
                                <span className="flex items-center gap-2 text-xs sm:text-sm font-medium text-foreground">
                                  <span className={`size-2 rounded-full shrink-0 ${getStatusDot(sId)}`} />
                                  <span className="truncate">{label}</span>
                                </span>
                              )
                            }}
                          </SelectValue>
                        </div>
                      </SelectTrigger>
                      <SelectContent className="max-h-60 overflow-y-auto">
                        {Object.entries(TASK_STATUS_MAP).map(([val, label]) => {
                          const num = parseInt(val)
                          return (
                            <SelectItem key={val} value={val} className="cursor-pointer">
                              <div className="flex items-center gap-2.5 py-0.5">
                                <span className={`size-2 rounded-full shrink-0 ${getStatusDot(num)}`} />
                                <span className="font-medium text-xs sm:text-sm">{label}</span>
                              </div>
                            </SelectItem>
                          )
                        })}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </div>
              
              {/* Section 2: Schedule */}
              <div className="space-y-4 pt-4 border-t border-border/40">
                <div className="flex items-center gap-2">
                  <span className="size-2 rounded-full bg-primary" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground/90">Schedule</h3>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 w-full">
                  <div className="flex flex-col gap-2 min-w-0">
                    <Label className="text-xs font-semibold text-muted-foreground">Start Date</Label>
                    <div className="relative">
                       <CalendarIcon className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
                       <Input disabled value={todayStr} type="text" className="pl-9 h-10 opacity-60 cursor-not-allowed bg-muted/20 border-border/50 text-xs sm:text-sm rounded-lg" title="Auto-generated start date" />
                    </div>
                  </div>
                  <div className="flex flex-col gap-2 min-w-0">
                    <Label htmlFor="dueDate" className="text-xs font-semibold text-muted-foreground">Due Date</Label>
                    <div className="relative">
                      <Input 
                        id="dueDate" 
                        type="date"
                        value={formData.dueDate} 
                        onChange={e => setFormData({...formData, dueDate: e.target.value})} 
                        className="h-10 bg-card/50 border-border/60 text-xs sm:text-sm rounded-lg shadow-xs transition-colors focus:bg-background"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Section 3: Assignment */}
              <div className="space-y-4 pt-4 border-t border-border/40">
                <div className="flex items-center gap-2">
                  <span className="size-2 rounded-full bg-primary" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground/90">Assignment</h3>
                </div>

                <div className="flex flex-col gap-2 relative assignee-dropdown-container">
                  <Label className="text-xs font-semibold text-muted-foreground">Assignees</Label>
                  <div 
                    className="flex min-h-10 w-full flex-wrap items-center gap-1.5 rounded-lg border border-border/60 bg-card/50 px-3 py-1.5 text-xs shadow-xs transition-colors hover:bg-card hover:border-primary/50 cursor-pointer"
                    onClick={() => setShowAssigneeDropdown(!showAssigneeDropdown)}
                  >
                    {formData.assignees.length === 0 && <span className="text-muted-foreground">Select team members...</span>}
                    {formData.assignees.map((id: number) => {
                      const u = users.find((u: any) => Number(u.id) === Number(id))
                      if (!u) return null
                      return (
                        <span key={id} className="flex items-center gap-1.5 rounded-md bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary border border-primary/20 shadow-xs">
                          <Avatar className="size-4">
                            <AvatarFallback className="bg-transparent text-[8px] font-bold">{u.name[0]}</AvatarFallback>
                          </Avatar>
                          {u.name}
                          <button type="button" onClick={(e) => {
                            e.stopPropagation();
                            setFormData({...formData, assignees: formData.assignees.filter((a: number) => Number(a) !== Number(id))})
                          }} className="ml-1 hover:text-destructive transition-colors"><X className="size-3" /></button>
                        </span>
                      )
                    })}
                  </div>
                  
                  {showAssigneeDropdown && (
                    <div className="absolute top-[calc(100%+4px)] left-0 z-[120] max-h-48 w-full overflow-hidden rounded-xl border border-border/80 bg-popover shadow-xl flex flex-col animate-in fade-in zoom-in-95 duration-150">
                      <div className="p-2 border-b border-border/50 sticky top-0 bg-popover/95 backdrop-blur z-10">
                        <input 
                          autoFocus
                          placeholder="Search team members..." 
                          value={assigneeSearchQuery}
                          onChange={(e) => setAssigneeSearchQuery(e.target.value)}
                          className="w-full rounded-md bg-muted/50 py-1.5 px-3 text-xs outline-none transition-colors focus:bg-background focus:ring-1 focus:ring-primary"
                        />
                      </div>
                      <div className="overflow-y-auto p-1 max-h-36 custom-scrollbar">
                        {availableAssignees.filter((u: any) => u.name.toLowerCase().includes(assigneeSearchQuery.toLowerCase())).map((u: any) => {
                          const isSelected = formData.assignees.some((id: number) => Number(id) === Number(u.id))
                          return (
                            <div 
                              key={u.id}
                              className={`flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-xs transition-colors hover:bg-muted ${isSelected ? 'bg-muted/70 font-medium' : ''}`}
                              onClick={() => {
                                if (isSelected) {
                                  setFormData({...formData, assignees: formData.assignees.filter((id: number) => Number(id) !== Number(u.id))})
                                } else {
                                  setFormData({...formData, assignees: [...formData.assignees, Number(u.id)]})
                                }
                                setShowAssigneeDropdown(false)
                                setAssigneeSearchQuery('')
                              }}
                            >
                              <div className={`flex size-4 shrink-0 items-center justify-center rounded-[4px] border ${isSelected ? 'border-primary bg-primary text-primary-foreground' : 'border-input bg-background/50'}`}>
                                 {isSelected && <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" className="size-2.5"><polyline points="20 6 9 17 4 12"></polyline></svg>}
                              </div>
                              <Avatar className="size-5 border border-border/50">
                                  <AvatarFallback className="bg-primary/10 text-[8px] font-bold text-primary">{u.name[0]}</AvatarFallback>
                              </Avatar>
                              <span className="truncate">{u.name}</span>
                            </div>
                          )
                        })}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Section 4: Additional Details */}
              <div className="space-y-4 pt-4 border-t border-border/40">
                <div className="flex items-center gap-2">
                  <span className="size-2 rounded-full bg-primary" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground/90">Additional Details</h3>
                </div>

                <div className="flex flex-col gap-2">
                  <Label htmlFor="description" className="text-xs font-semibold text-muted-foreground">Description</Label>
                  <textarea 
                    id="description" 
                    value={formData.description} 
                    onChange={e => setFormData({...formData, description: e.target.value})} 
                    className="flex min-h-[90px] w-full rounded-lg border border-border/60 bg-card/50 p-3 text-xs leading-relaxed ring-offset-background placeholder:text-muted-foreground/70 outline-none transition-all focus:bg-background focus-visible:ring-1 focus-visible:ring-primary custom-scrollbar shadow-xs"
                    placeholder="Provide a detailed description of the task..."
                  />
                </div>

                <div className="flex flex-col gap-2">
                  <Label htmlFor="referenceLinks" className="text-xs font-semibold text-muted-foreground flex items-center gap-1.5">
                    <Link2 className="size-3.5 text-primary" />
                    Reference Links (Acuan Design)
                  </Label>
                  <textarea
                    id="referenceLinks"
                    value={formData.referenceLinks || ''}
                    onChange={e => setFormData({ ...formData, referenceLinks: e.target.value })}
                    rows={2}
                    className="flex min-h-[60px] w-full rounded-lg border border-border/60 bg-card/50 p-3 text-xs leading-relaxed ring-offset-background placeholder:text-muted-foreground/70 outline-none transition-all focus:bg-background focus-visible:ring-1 focus-visible:ring-primary custom-scrollbar shadow-xs"
                    placeholder="Paste Figma, Google Drive, Pinterest, atau link referensi design lainnya (1 link per baris)..."
                  />
                  {formData.referenceLinks && formData.referenceLinks.trim() && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {formData.referenceLinks
                        .split(/[\n,]+/)
                        .map((l: string) => l.trim())
                        .filter(Boolean)
                        .map((link: string, idx: number) => {
                          const href = link.startsWith('http://') || link.startsWith('https://') ? link : `https://${link}`
                          return (
                            <a
                              key={idx}
                              href={href}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 rounded-md bg-primary/10 px-2 py-1 text-[11px] font-medium text-primary hover:bg-primary/20 transition-colors max-w-full truncate"
                            >
                              <ExternalLink className="size-3 shrink-0" />
                              <span className="truncate max-w-[240px]">{link}</span>
                            </a>
                          )
                        })}
                    </div>
                  )}
                </div>
              </div>

            </div>
            
            {/* Fixed Form Footer Bar */}
            <div className="bg-background/95 backdrop-blur-xs border-t border-border/50 px-6 py-4 flex justify-end gap-2.5 shrink-0">
              <Button type="button" variant="outline" size="sm" className="h-9 px-4 font-medium border-border/60 hover:bg-muted transition-colors cursor-pointer" onClick={() => setTaskDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" size="sm" className="h-9 px-5 font-semibold bg-primary text-primary-foreground hover:bg-primary/90 shadow-sm transition-colors cursor-pointer" disabled={saveTaskMutation.isPending}>
                {saveTaskMutation.isPending && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />} Save Task
              </Button>
            </div>
          </form>
        </div>
      </DialogContent>
    </Dialog>
  )
}
