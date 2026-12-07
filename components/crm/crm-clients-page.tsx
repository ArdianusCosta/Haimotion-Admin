'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  getCrmClients,
  createCrmClient,
  updateCrmClient,
  deleteCrmClient,
  getCrmClientById,
  getCrmUsers,
  createCrmNote,
  getUnlinkedProjects,
  linkProjectToClient,
  unlinkProjectFromClient
} from '@/app/actions/crm'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Plus, Search, MoreHorizontal, Trash, Building, Briefcase, Globe, Filter, Users, Edit, Eye, Mail, Phone, Calendar, GitPullRequest, FileText, Send, MapPin, FolderPlus, Link2, Unlink } from 'lucide-react'
import { formatRupiah } from '@/lib/currency'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { toast } from 'sonner'
import { Skeleton } from '@/components/ui/skeleton'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Card, CardContent } from '@/components/ui/card'
import { ConfirmDeleteDialog } from '@/components/ui/confirm-delete-dialog'
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from '@/components/ui/sheet'

const STATUS_STYLES: Record<string, string> = {
  'Active': 'bg-emerald-500/10 text-emerald-600 border border-emerald-500/20',
  'Inactive': 'bg-slate-500/10 text-slate-600 border border-slate-500/20',
  'Prospect': 'bg-amber-500/10 text-amber-600 border border-amber-500/20',
}

function getInitials(name: string) {
  return name?.split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 2) || '?'
}

function getGradient(name: string) {
  const colors = [
    'from-violet-500 to-purple-600',
    'from-sky-500 to-blue-600',
    'from-emerald-500 to-teal-600',
    'from-amber-500 to-orange-600',
    'from-rose-500 to-pink-600',
    'from-indigo-500 to-blue-600',
  ]
  const idx = (name?.charCodeAt(0) || 0) % colors.length
  return colors[idx]
}

const PRESET_SOURCES = ['Website', 'WhatsApp', 'Instagram', 'Referral', 'LinkedIn', 'Cold Call']

export function CrmClientsPage() {
  const router = useRouter()
  const queryClient = useQueryClient()
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('All')
  const [customEditSource, setCustomEditSource] = useState('')

  // Edit Modal
  const [isEditOpen, setIsEditOpen] = useState(false)
  const [editFormData, setEditFormData] = useState({
    id: 0,
    company_name: '',
    industry: '',
    website: '',
    address: '',
    city: '',
    contact_name: '',
    contact_email: '',
    contact_phone: '',
    status: 'Active',
    source: '',
    assigned_user_id: ''
  })

  // View Details Sheet
  const [selectedClientId, setSelectedClientId] = useState<number | null>(null)
  const [newNoteContent, setNewNoteContent] = useState('')
  const [selectedProjectToLink, setSelectedProjectToLink] = useState<string>('')

  // Delete Dialog
  const [deleteModalOpen, setDeleteModalOpen] = useState(false)
  const [clientToDelete, setClientToDelete] = useState<{ id: number; name: string } | null>(null)

  // Fetch Clients
  const { data: clients, isLoading } = useQuery({
    queryKey: ['crmClients'],
    queryFn: async () => {
      const res = await getCrmClients()
      if (!res.success) throw new Error(res.error)
      return res.data || []
    }
  })

  // Fetch Users
  const { data: users } = useQuery({
    queryKey: ['crmUsers'],
    queryFn: async () => {
      const res = await getCrmUsers()
      if (!res.success) return []
      return res.data || []
    }
  })

  // Fetch Single Client Details
  const { data: clientDetails, isLoading: isLoadingDetails } = useQuery({
    queryKey: ['crmClientDetails', selectedClientId],
    queryFn: async () => {
      if (!selectedClientId) return null
      const res = await getCrmClientById(selectedClientId)
      if (!res.success) throw new Error(res.error)
      return res.data
    },
    enabled: !!selectedClientId
  })

  // Fetch Unlinked Projects (when detail sheet is open)
  const { data: unlinkedProjects = [] } = useQuery({
    queryKey: ['crmUnlinkedProjects'],
    queryFn: async () => {
      const res = await getUnlinkedProjects()
      if (!res.success) return []
      return res.data || []
    },
    enabled: !!selectedClientId
  })

  // Mutations
  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: number; data: any }) => updateCrmClient(id, data),
    onSuccess: (res) => {
      if (res.success) {
        toast.success('Client updated successfully')
        setIsEditOpen(false)
        queryClient.invalidateQueries({ queryKey: ['crmClients'] })
        queryClient.invalidateQueries({ queryKey: ['crmClientDetails', selectedClientId] })
        queryClient.invalidateQueries({ queryKey: ['crmStats'] })
      } else {
        toast.error(res.error || 'Failed to update client')
      }
    },
    onError: (error: any) => toast.error(error.message)
  })

  const deleteMutation = useMutation({
    mutationFn: deleteCrmClient,
    onSuccess: (res) => {
      if (res.success) {
        toast.success('Client deleted successfully')
        if (selectedClientId === clientToDelete?.id) setSelectedClientId(null)
        queryClient.invalidateQueries({ queryKey: ['crmClients'] })
        queryClient.invalidateQueries({ queryKey: ['crmStats'] })
      } else {
        toast.error(res.error || 'Failed to delete client')
      }
    }
  })

  const addNoteMutation = useMutation({
    mutationFn: (content: string) => createCrmNote({ content, client_id: selectedClientId! }),
    onSuccess: (res) => {
      if (res.success) {
        toast.success('Note added')
        setNewNoteContent('')
        queryClient.invalidateQueries({ queryKey: ['crmClientDetails', selectedClientId] })
      } else {
        toast.error(res.error || 'Failed to add note')
      }
    }
  })

  const linkProjectMutation = useMutation({
    mutationFn: ({ projectId, clientId }: { projectId: number; clientId: number }) =>
      linkProjectToClient(projectId, clientId),
    onSuccess: (res) => {
      if (res.success) {
        toast.success('Project berhasil dihubungkan ke Client')
        setSelectedProjectToLink('')
        queryClient.invalidateQueries({ queryKey: ['crmClients'] })
        queryClient.invalidateQueries({ queryKey: ['crmClientDetails', selectedClientId] })
        queryClient.invalidateQueries({ queryKey: ['crmUnlinkedProjects'] })
        queryClient.invalidateQueries({ queryKey: ['projects'] })
      } else {
        toast.error(res.error || 'Gagal menghubungkan project')
      }
    },
    onError: (err: any) => toast.error(err.message || 'Gagal menghubungkan project'),
  })

  const unlinkProjectMutation = useMutation({
    mutationFn: (projectId: number) => unlinkProjectFromClient(projectId),
    onSuccess: (res) => {
      if (res.success) {
        toast.success('Project dilepas dari Client')
        queryClient.invalidateQueries({ queryKey: ['crmClients'] })
        queryClient.invalidateQueries({ queryKey: ['crmClientDetails', selectedClientId] })
        queryClient.invalidateQueries({ queryKey: ['crmUnlinkedProjects'] })
        queryClient.invalidateQueries({ queryKey: ['projects'] })
      } else {
        toast.error(res.error || 'Gagal melepas project')
      }
    },
    onError: (err: any) => toast.error(err.message || 'Gagal melepas project'),
  })

  // Filter
  const filteredClients = clients?.filter((client: any) => {
    const matchesSearch =
      client.company_name.toLowerCase().includes(search.toLowerCase()) ||
      (client.industry && client.industry.toLowerCase().includes(search.toLowerCase())) ||
      (client.city && client.city.toLowerCase().includes(search.toLowerCase())) ||
      (client.contacts?.[0]?.name && client.contacts[0].name.toLowerCase().includes(search.toLowerCase()))

    const matchesStatus = statusFilter === 'All' || client.status === statusFilter
    return matchesSearch && matchesStatus
  })

  const handleOpenEdit = (client: any) => {
    const primaryContact = client.contacts?.find((c: any) => c.is_primary) || client.contacts?.[0]
    const rawSource = client.source || ''
    const isCustom = rawSource && !PRESET_SOURCES.includes(rawSource)
    setCustomEditSource(isCustom ? rawSource : '')
    setEditFormData({
      id: client.id,
      company_name: client.company_name || '',
      industry: client.industry || '',
      website: client.website || '',
      address: client.address || '',
      city: client.city || '',
      contact_name: primaryContact?.name || '',
      contact_email: primaryContact?.email || '',
      contact_phone: primaryContact?.phone || '',
      status: client.status || 'Active',
      source: isCustom ? 'Other' : rawSource,
      assigned_user_id: client.assigned_user_id ? String(client.assigned_user_id) : ''
    })
    setIsEditOpen(true)
  }

  const handleEditSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!editFormData.company_name.trim()) return toast.error('Company Name is required')
    const resolvedSource = editFormData.source === 'Other' ? (customEditSource.trim() || 'Other') : editFormData.source
    updateMutation.mutate({ id: editFormData.id, data: { ...editFormData, source: resolvedSource } })
  }

  const activeCount = clients?.filter((c: any) => c.status === 'Active').length || 0

  return (
    <div className="flex-1 space-y-6 p-4 md:p-8 pt-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Clients</h1>
          <p className="text-muted-foreground text-sm mt-1">Manage your converted customer accounts, contacts, and linked projects.</p>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {[
          { label: 'Total Clients', value: clients?.length || 0, color: 'text-violet-500', bg: 'bg-violet-500/10', icon: Users },
          { label: 'Active', value: activeCount, color: 'text-emerald-500', bg: 'bg-emerald-500/10', icon: Building },
          { label: 'Total Deals', value: clients?.reduce((s: number, c: any) => s + (c.deals?.length || 0), 0) || 0, color: 'text-sky-500', bg: 'bg-sky-500/10', icon: Globe },
        ].map((item) => {
          const Icon = item.icon
          return (
            <Card key={item.label} className="border-0 shadow-sm hover:shadow-md transition-shadow">
              <CardContent className="p-4 flex items-center gap-3">
                <div className={`h-9 w-9 rounded-xl ${item.bg} flex items-center justify-center shrink-0`}>
                  <Icon className={`h-4 w-4 ${item.color}`} />
                </div>
                <div>
                  <div className="text-xs text-muted-foreground">{item.label}</div>
                  <div className="text-xl font-bold">{isLoading ? <Skeleton className="h-6 w-10 mt-0.5" /> : item.value}</div>
                </div>
              </CardContent>
            </Card>
          )
        })}
      </div>

      {/* Search & Filter Bar */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[200px] max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search clients, industry, PIC..."
            className="pl-9 bg-card border-border/50 shadow-sm"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        {/* Status Filters */}
        <div className="flex items-center gap-1.5 bg-card border border-border/50 p-1 rounded-xl shadow-sm">
          {['All', 'Active', 'Inactive'].map((st) => (
            <button
              key={st}
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all ${statusFilter === st ? 'bg-primary text-primary-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      <Card className="border-0 shadow-md overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/30 hover:bg-muted/30 border-b border-border/50">
              <TableHead className="font-semibold text-foreground/70 pl-6">Company / Client</TableHead>
              <TableHead className="font-semibold text-foreground/70">Primary Contact (PIC)</TableHead>
              <TableHead className="font-semibold text-foreground/70">Status</TableHead>
              <TableHead className="font-semibold text-foreground/70">Projects</TableHead>
              <TableHead className="font-semibold text-foreground/70">Deals</TableHead>
              <TableHead className="font-semibold text-foreground/70 pr-6 w-[80px]">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              Array.from({ length: 5 }).map((_, i) => (
                <TableRow key={i}>
                  <TableCell className="pl-6"><Skeleton className="h-10 w-[160px]" /></TableCell>
                  <TableCell><Skeleton className="h-8 w-[140px]" /></TableCell>
                  <TableCell><Skeleton className="h-6 w-[70px] rounded-full" /></TableCell>
                  <TableCell><Skeleton className="h-4 w-[40px]" /></TableCell>
                  <TableCell><Skeleton className="h-4 w-[40px]" /></TableCell>
                  <TableCell className="pr-6"><Skeleton className="h-8 w-8 rounded-md" /></TableCell>
                </TableRow>
              ))
            ) : filteredClients?.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="h-40 text-center">
                  <div className="flex flex-col items-center gap-3">
                    <div className="h-14 w-14 rounded-full bg-muted/50 flex items-center justify-center">
                      <Building className="h-6 w-6 text-muted-foreground/50" />
                    </div>
                    <div>
                      <p className="font-medium">No clients found</p>
                      <p className="text-sm text-muted-foreground">Add your first client to get started.</p>
                    </div>
                  </div>
                </TableCell>
              </TableRow>
            ) : (
              filteredClients?.map((client: any) => {
                const primaryPic = client.contacts?.find((c: any) => c.is_primary) || client.contacts?.[0]
                return (
                  <TableRow key={client.id} className="group hover:bg-muted/20 transition-colors border-b border-border/40">
                    <TableCell className="pl-6 py-4 cursor-pointer" onClick={() => setSelectedClientId(client.id)}>
                      <div className="flex items-center gap-3">
                        <div className={`h-10 w-10 rounded-xl bg-gradient-to-br ${getGradient(client.company_name)} flex items-center justify-center text-white text-sm font-bold shrink-0 shadow-sm`}>
                          {getInitials(client.company_name)}
                        </div>
                        <div>
                          <div className="font-semibold text-sm hover:underline">{client.company_name}</div>
                          <div className="text-xs text-muted-foreground flex items-center gap-2 mt-0.5">
                            {client.industry && <span>{client.industry}</span>}
                            {client.city && <span>• {client.city}</span>}
                          </div>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      {primaryPic ? (
                        <div className="flex flex-col text-xs">
                          <span className="font-medium text-foreground">{primaryPic.name}</span>
                          <span className="text-muted-foreground">{primaryPic.email || primaryPic.phone || '—'}</span>
                        </div>
                      ) : (
                        <span className="text-xs text-muted-foreground italic">No contact added</span>
                      )}
                    </TableCell>
                    <TableCell>
                      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold ${STATUS_STYLES[client.status] || 'bg-muted text-muted-foreground'}`}>
                        {client.status}
                      </span>
                    </TableCell>
                    <TableCell className="cursor-pointer" onClick={() => setSelectedClientId(client.id)} title="Lihat daftar project">
                      <div className="flex items-center gap-1.5">
                        <div className="h-6 w-6 rounded-md bg-sky-500/10 flex items-center justify-center">
                          <Briefcase className="h-3 w-3 text-sky-500" />
                        </div>
                        <span className="font-semibold text-sm hover:underline">{client.projects?.length || 0}</span>
                      </div>
                    </TableCell>
                    <TableCell className="cursor-pointer" onClick={() => setSelectedClientId(client.id)} title="Lihat daftar deal">
                      <div className="flex items-center gap-1.5">
                        <span className="font-bold text-sm text-emerald-600 hover:underline">{client.deals?.length || 0}</span>
                        <span className="text-xs text-muted-foreground">deals</span>
                      </div>
                    </TableCell>
                    <TableCell className="pr-6">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" className="h-8 w-8 p-0 opacity-0 group-hover:opacity-100 transition-opacity">
                            <MoreHorizontal className="h-4 w-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-48">
                          <DropdownMenuItem onClick={() => setSelectedClientId(client.id)} className="cursor-pointer">
                            <Eye className="mr-2 h-4 w-4 text-sky-500" /> View Details
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => handleOpenEdit(client)} className="cursor-pointer">
                            <Edit className="mr-2 h-4 w-4 text-violet-500" /> Edit Client
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem
                            className="text-destructive focus:text-destructive cursor-pointer"
                            onClick={() => {
                              setClientToDelete({ id: client.id, name: client.company_name })
                              setDeleteModalOpen(true)
                            }}
                          >
                            <Trash className="mr-2 h-4 w-4" />
                            Delete
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                  </TableRow>
                )
              })
            )}
          </TableBody>
        </Table>
      </Card>

      {/* Edit Dialog */}
      <Dialog open={isEditOpen} onOpenChange={setIsEditOpen}>
        <DialogContent className="sm:max-w-[600px] max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <div className="flex items-center gap-3 mb-1">
              <div className="h-10 w-10 rounded-xl bg-violet-500/10 flex items-center justify-center">
                <Edit className="h-5 w-5 text-violet-500" />
              </div>
              <div>
                <DialogTitle className="text-lg">Edit Client</DialogTitle>
                <DialogDescription className="text-xs mt-0.5">Update client profile, primary PIC, source, and assigned sales.</DialogDescription>
              </div>
            </div>
          </DialogHeader>
          <form onSubmit={handleEditSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="space-y-1">
                <Label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">PIC Name</Label>
                <Input value={editFormData.contact_name} onChange={e => setEditFormData({ ...editFormData, contact_name: e.target.value })} placeholder="Primary contact name" />
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Company Name *</Label>
                <Input value={editFormData.company_name} onChange={e => setEditFormData({ ...editFormData, company_name: e.target.value })} required />
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">PIC Email</Label>
                <Input type="email" value={editFormData.contact_email} onChange={e => setEditFormData({ ...editFormData, contact_email: e.target.value })} placeholder="email@company.com" />
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Phone / WhatsApp</Label>
                <Input value={editFormData.contact_phone} onChange={e => setEditFormData({ ...editFormData, contact_phone: e.target.value })} placeholder="+62..." />
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Source</Label>
                <Select
                  value={editFormData.source || ''}
                  onValueChange={v => {
                    const next = v || ''
                    setEditFormData({ ...editFormData, source: next })
                    if (next !== 'Other') setCustomEditSource('')
                  }}
                >
                  <SelectTrigger><SelectValue placeholder="Select source" /></SelectTrigger>
                  <SelectContent>
                    {PRESET_SOURCES.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                    <SelectItem value="Other">Other</SelectItem>
                  </SelectContent>
                </Select>
                {editFormData.source === 'Other' && (
                  <Input
                    className="mt-1.5"
                    placeholder="Ketik sumber client..."
                    value={customEditSource}
                    onChange={e => setCustomEditSource(e.target.value)}
                  />
                )}
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Status</Label>
                <Select value={editFormData.status || ''} onValueChange={v => setEditFormData({ ...editFormData, status: v || '' })}>
                  <SelectTrigger><SelectValue placeholder="Select status" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Active">Active</SelectItem>
                    <SelectItem value="Inactive">Inactive</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Assigned Sales / PIC</Label>
                <Select value={editFormData.assigned_user_id || ''} onValueChange={v => setEditFormData({ ...editFormData, assigned_user_id: v || '' })}>
                  <SelectTrigger><SelectValue placeholder="Select member" /></SelectTrigger>
                  <SelectContent>
                    {users?.map((u: any) => (
                      <SelectItem key={u.id} value={String(u.id)}>
                        {u.firstname} {u.lastname || ''}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Industry</Label>
                <Input value={editFormData.industry} onChange={e => setEditFormData({ ...editFormData, industry: e.target.value })} />
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Website</Label>
                <Input value={editFormData.website} onChange={e => setEditFormData({ ...editFormData, website: e.target.value })} />
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">City</Label>
                <Input value={editFormData.city} onChange={e => setEditFormData({ ...editFormData, city: e.target.value })} />
              </div>
              <div className="space-y-1 sm:col-span-2">
                <Label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Address</Label>
                <Input value={editFormData.address} onChange={e => setEditFormData({ ...editFormData, address: e.target.value })} placeholder="Full office address" />
              </div>
            </div>
            <DialogFooter className="gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setIsEditOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={updateMutation.isPending} className="gap-2">
                {updateMutation.isPending ? 'Updating...' : 'Save Changes'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* View Details Sheet */}
      <Sheet open={!!selectedClientId} onOpenChange={(open) => !open && setSelectedClientId(null)}>
        <SheetContent className="sm:max-w-[540px] p-0 flex flex-col overflow-hidden">
          {isLoadingDetails ? (
            <div className="space-y-4 p-6 pt-10">
              <Skeleton className="h-10 w-2/3" />
              <Skeleton className="h-24 w-full" />
              <Skeleton className="h-40 w-full" />
            </div>
          ) : clientDetails ? (
            <>
              <SheetHeader className="px-6 py-5 pr-12 border-b border-border/50 bg-background shrink-0">
                <div className="flex items-center gap-3.5">
                  <div className={`h-12 w-12 shrink-0 rounded-2xl bg-gradient-to-br ${getGradient(clientDetails.company_name)} flex items-center justify-center text-white text-lg font-bold shadow-md`}>
                    {getInitials(clientDetails.company_name)}
                  </div>
                  <div className="min-w-0">
                    <SheetTitle className="text-xl font-bold truncate">{clientDetails.company_name}</SheetTitle>
                    <SheetDescription className="text-xs mt-0.5">
                      {clientDetails.industry || 'No industry set'} • Status: {clientDetails.status}
                    </SheetDescription>
                  </div>
                </div>
              </SheetHeader>

              <div className="flex-1 overflow-y-auto custom-scrollbar px-6 py-5 space-y-6">
              {/* Primary Contact Card */}
              <Card className="border border-border/50 shadow-sm bg-muted/20">
                <CardContent className="p-4 space-y-2 text-xs">
                  <h4 className="font-bold text-foreground flex items-center gap-1.5 uppercase tracking-wide">
                    <Users className="h-3.5 w-3.5 text-primary" /> Primary Contact (PIC)
                  </h4>
                  {clientDetails.contacts?.length > 0 ? (
                    clientDetails.contacts.map((pic: any) => (
                      <div key={pic.id} className="pt-1 space-y-1.5">
                        <div className="font-semibold text-sm flex items-center gap-2">
                          <span>{pic.name}</span>
                          {pic.is_primary && <span className="text-[10px] text-primary font-medium bg-primary/10 px-1.5 py-0.5 rounded">Primary</span>}
                        </div>
                        {pic.email && <div className="text-muted-foreground flex items-center gap-1.5"><Mail className="h-3.5 w-3.5 shrink-0" /> {pic.email}</div>}
                        {pic.phone && <div className="text-muted-foreground flex items-center gap-1.5"><Phone className="h-3.5 w-3.5 shrink-0" /> {pic.phone}</div>}
                      </div>
                    ))
                  ) : (
                    <p className="text-muted-foreground italic">No contacts added.</p>
                  )}
                </CardContent>
              </Card>

              {/* Linked Projects */}
              <div>
                <div className="flex items-center justify-between mb-2.5">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                    <Briefcase className="h-3.5 w-3.5 text-sky-500" /> Linked Projects ({clientDetails.projects?.length || 0})
                  </h4>
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 px-2.5 text-[11px] gap-1"
                    onClick={() => {
                      const params = new URLSearchParams()
                      params.set('client_id', String(clientDetails.id))
                      params.set('client_name', clientDetails.company_name)
                      setSelectedClientId(null)
                      router.push(`/project/create?${params.toString()}`)
                    }}
                  >
                    <FolderPlus className="h-3 w-3 text-sky-500" /> Create Project
                  </Button>
                </div>
                {clientDetails.projects?.length === 0 ? (
                  <p className="text-xs text-muted-foreground italic rounded-lg border border-dashed border-border/60 p-3">No projects linked to this client yet.</p>
                ) : (
                  <div className="space-y-2">
                    {clientDetails.projects.map((p: any) => (
                      <div key={p.id} className="p-2.5 rounded-lg border border-border/50 bg-card hover:bg-muted/30 transition-colors text-xs flex justify-between items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedClientId(null)
                            router.push(`/project/${p.id}`)
                          }}
                          className="flex-1 text-left font-semibold truncate hover:underline cursor-pointer"
                        >
                          {p.name}
                        </button>
                        <span className="text-[11px] bg-muted px-2.5 py-0.5 rounded-full font-medium shrink-0">Status: {p.status}</span>
                        <button
                          type="button"
                          title="Lepas project dari client ini"
                          disabled={unlinkProjectMutation.isPending}
                          onClick={() => unlinkProjectMutation.mutate(p.id)}
                          className="p-1 rounded-md text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors cursor-pointer shrink-0"
                        >
                          <Unlink className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {/* Link Existing Work Project */}
                {unlinkedProjects.length > 0 && (
                  <div className="mt-3 flex items-center gap-2">
                    <Select value={selectedProjectToLink} onValueChange={(v) => setSelectedProjectToLink(v || '')}>
                      <SelectTrigger className="h-8 text-xs flex-1">
                        <SelectValue placeholder="Pilih project lama dari Work → Project..." />
                      </SelectTrigger>
                      <SelectContent>
                        {unlinkedProjects.map((proj: any) => (
                          <SelectItem key={proj.id} value={String(proj.id)} className="text-xs">
                            {proj.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      className="h-8 px-3 text-xs gap-1 shrink-0"
                      disabled={!selectedProjectToLink || linkProjectMutation.isPending}
                      onClick={() => {
                        if (selectedProjectToLink && clientDetails?.id) {
                          linkProjectMutation.mutate({
                            projectId: Number(selectedProjectToLink),
                            clientId: Number(clientDetails.id),
                          })
                        }
                      }}
                    >
                      <Link2 className="h-3 w-3" />
                      {linkProjectMutation.isPending ? 'Linking...' : 'Link'}
                    </Button>
                  </div>
                )}
              </div>

              {/* Associated Deals */}
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-2.5 flex items-center gap-1.5">
                  <GitPullRequest className="h-3.5 w-3.5 text-emerald-500" /> Deals ({clientDetails.deals?.length || 0})
                </h4>
                {clientDetails.deals?.length === 0 ? (
                  <p className="text-xs text-muted-foreground italic rounded-lg border border-dashed border-border/60 p-3">No deals created for this client.</p>
                ) : (
                  <div className="space-y-2">
                    {clientDetails.deals.map((d: any) => (
                      <div key={d.id} className="p-3 rounded-lg border border-border/50 bg-card text-xs flex justify-between items-center gap-3">
                        <div className="min-w-0">
                          <p className="font-semibold truncate">{d.title}</p>
                          <p className="text-[11px] text-muted-foreground mt-0.5">Stage: {d.stage}</p>
                        </div>
                        <span className="font-bold text-emerald-600 shrink-0">
                          {d.value ? formatRupiah(d.value) : '—'}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Internal Notes */}
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-2.5 flex items-center gap-1.5">
                  <FileText className="h-3.5 w-3.5 text-purple-500" /> Notes ({clientDetails.notes?.length || 0})
                </h4>
                {clientDetails.notes?.length > 0 && (
                  <div className="space-y-2 mb-3">
                    {clientDetails.notes.map((n: any) => (
                      <div key={n.id} className="p-3 rounded-lg bg-muted/40 border border-border/40 text-xs">
                        <p className="text-foreground leading-relaxed">{n.content}</p>
                        <p className="text-[10px] text-muted-foreground mt-1.5">
                          by {n.author?.firstname} • {new Date(n.created_at).toLocaleDateString()}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
                <div className="flex gap-2">
                  <Input
                    placeholder="Add a note for this client..."
                    value={newNoteContent}
                    onChange={(e) => setNewNoteContent(e.target.value)}
                    className="text-xs h-9 flex-1"
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && newNoteContent.trim()) {
                        addNoteMutation.mutate(newNoteContent.trim())
                      }
                    }}
                  />
                  <Button
                    size="sm"
                    className="h-9 px-3 shrink-0"
                    disabled={!newNoteContent.trim() || addNoteMutation.isPending}
                    onClick={() => addNoteMutation.mutate(newNoteContent.trim())}
                  >
                    <Send className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
              </div>
            </>
          ) : null}
        </SheetContent>
      </Sheet>

      {/* Delete Confirmation */}
      <ConfirmDeleteDialog 
        open={deleteModalOpen}
        onOpenChange={setDeleteModalOpen}
        onConfirm={async () => {
          if (clientToDelete) {
            await deleteMutation.mutateAsync(clientToDelete.id)
            setClientToDelete(null)
          }
        }}
        title={`Hapus Klien ${clientToDelete ? `"${clientToDelete.name}"` : ''}`}
        description="Apakah Anda yakin ingin menghapus data klien ini? Tindakan ini tidak dapat dibatalkan."
        isLoading={deleteMutation.isPending}
      />
    </div>
  )
}
