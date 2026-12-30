'use client'

import { useQuery, useMutation } from '@tanstack/react-query'
import { useMemo, useState, useEffect, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { ChatPage } from '@/components/chat-page'
import { useChatPresence } from '@/hooks/use-chat-presence'
import { PushNotificationBanner } from '@/components/notifications/push-notification-banner'

import { GlobalSearch } from '@/components/global-search'
import { SidebarAmbientRibbons, MainAmbientRibbons } from '@/components/ambient-ribbons'
import { KanbanPage } from '@/components/kanban-page'
import { CalendarPage } from '@/components/calendar-page'
import { SettingsPage } from '@/components/settings-page'
import { ProjectPage } from '@/components/project-page'
import { AiPage } from '@/components/ai-page'
import { TasksPage } from '@/components/tasks-page'

import { RolesPermissionsPage } from '@/components/roles-permissions-page'
import { UsersPage } from '@/components/users-page'
import { ActivityLogPage } from '@/components/activity-log-page'
import { MeetingsPage } from '@/components/meetings-page'
import { MainDashboard } from '@/components/dashboard/main-dashboard'
import { FinanceOverviewPage } from '@/components/finance/finance-overview/finance-overview-page'
import { AkunPerkiraanPage } from '@/components/finance/akun-perkiraan/akun-perkiraan-page'
import { AnggaranPage } from '@/components/finance/anggaran/anggaran-page'
import { JurnalPage } from '@/components/finance/jurnal/jurnal-page'
import { ReimbursementPage } from '@/components/finance/reimbursement/reimbursement-page'
import { ImportFinanceModal } from '@/components/finance/components/import-finance-modal'

import { FakturPenjualanPage } from '@/components/finance/penjualan/faktur-penjualan-page'
import { PelangganPage } from '@/components/finance/penjualan/pelanggan-page'

import { FakturPembelianPage } from '@/components/finance/pembelian/faktur-pembelian-page'
import { PemasokPage } from '@/components/finance/pembelian/pemasok-page'

import { ExpensesPage } from '@/components/finance/expenses/expenses-page'
import { CashBankPage } from '@/components/finance/cash-bank/cash-bank-page'

import { BarangJasaPage } from '@/components/finance/barang-jasa/barang-jasa-page'

import { ReportsPage } from '@/components/finance/reports/reports-page'
import { HROverviewPage } from '@/components/hr/hr-overview-page'
import { EmployeesPage } from '@/components/hr/employees-page'
import { AttendancePage } from '@/components/hr/attendance-page'
import { SmartAttendancePage } from '@/components/hr/smart-attendance-page'
import { SmartAttendanceAdmin } from '@/components/hr/smart-attendance-admin'
import { PayrollPage } from '@/components/hr/payroll-page'
import { PayslipPage } from '@/components/hr/payslip-page'

import { CrmOverviewPage } from '@/components/crm/crm-overview-page'
import { CrmLeadsPage } from '@/components/crm/crm-leads-page'
import { CrmClientsPage } from '@/components/crm/crm-clients-page'
import { CrmPipelinePage } from '@/components/crm/crm-pipeline-page'

import FileManager from '@/components/file-manager/file-manager'
import { useLanguage } from '@/components/language-provider'
import { useThemeSounds } from './use-theme-sounds'
import { authClient } from '@/lib/auth/client'
import { NotificationProvider } from '@/components/notifications/notification-provider'
import { CalendarAlarmWatcher } from '@/components/calendar/calendar-alarm-watcher'
import { NotificationBell } from '@/components/notifications/notification-bell'
import { getUnreadChatCount } from '@/app/actions/chat'
import { CallProvider, useCall } from '@/components/call/call-provider'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Dialog, DialogContent } from '@/components/ui/dialog'
import { AccountSettings } from '@/components/account-settings'
import {
  Activity, ArrowDownRight, ArrowUpRight, CalendarDays, Check,
  ChevronDown, ChevronLeft, ChevronRight, CircleHelp, Command, Download,
  File, FileImage, FileSpreadsheet, Folder, FolderOpen, Grid2X2, LayoutDashboard,
  List, Menu, MessageCircle, MoreHorizontal, Package, PanelLeft,
  Plus, Search, Settings, Sparkles, Sun, Users, X, Zap, ClipboardList, Paintbrush, ListTodo, UserCheck, Blocks, Flag, GitPullRequest, ShieldAlert, ShieldCheck, LogOut, DollarSign, Receipt,
  PieChart, CreditCard, Wallet, Banknote, TrendingDown, TrendingUp, BookOpen, Target, BarChart3, Scale, Clock, FileText, Briefcase, Video
} from 'lucide-react'

type MenuItem = { label: string; icon: any; badge?: string }

const nav: MenuItem[] = [
  { label: 'Dashboard', icon: LayoutDashboard },
]
const chatsMenu: MenuItem[] = [
  { label: 'Messenger', icon: MessageCircle, badge: '4' },
]
const aiMenu: MenuItem[] = [
  { label: 'AI Assistant', icon: Sparkles }
]
const workMenu: MenuItem[] = [
  { label: 'Project', icon: ClipboardList },
  { label: 'Kanban', icon: Check },
  { label: 'Tasks', icon: ListTodo },
  { label: 'My Tasks', icon: UserCheck },
  { label: 'Calendar', icon: CalendarDays },
]
const apps: MenuItem[] = [
  { label: 'Meetings', icon: Video },
  { label: 'Slip Gaji', icon: Receipt },
]

const financeMenu = [
  { label: 'Beranda', icon: LayoutDashboard },
  {
    label: 'Penjualan', icon: TrendingUp, subItems: [
      { label: 'Sales Invoice' },
      { label: 'Customers' },
      { label: 'Piutang Usaha' }
    ]
  },
  {
    label: 'Pengeluaran', icon: TrendingDown, subItems: [
      { label: 'Pengeluaran Operasional' },
      { label: 'Purchase Invoice' },
      { label: 'Suppliers' },
      { label: 'Utang Usaha' },
      { label: 'Reimbursement' }
    ]
  },
  { label: 'Kas & Bank', icon: Wallet },
  { label: 'Products & Services', icon: Package },
  { label: 'Chart of Accounts', icon: List },
  { label: 'Jurnal Umum', icon: BookOpen },
  { label: 'Anggaran', icon: Target },
  { label: 'Laporan Keuangan', icon: BarChart3 },
  { label: 'Import Data', icon: FileSpreadsheet },
]
const hrMenu = [
  { label: 'HR Overview', icon: LayoutDashboard },
  { label: 'Employees', icon: Users },
  { label: 'Leave & Rekap Absensi', icon: CalendarDays },
  { label: 'Payroll', icon: Receipt },
]

const attendanceMenu = [
  { label: 'Smart Attendance', icon: CalendarDays },
  { label: 'Attendance Monitoring', icon: Activity },
  { label: 'Attendance Settings', icon: Settings },
]

const crmMenu = [
  { label: 'CRM Overview', icon: LayoutDashboard },
  { label: 'Leads', icon: Target },
  { label: 'Clients', icon: Briefcase },
  { label: 'Pipeline', icon: GitPullRequest },
]

const administration = [
  { label: 'Roles & Permissions', icon: ShieldCheck },
  { label: 'User Management', icon: Users },
  { label: 'Activity Log', icon: List },
]

// ─── Client-side Permission Helpers ───────────────────────────────────────────
function clientHasPermission(user: any, permId: string): boolean {
  if (!user) return false
  // Admin: role_id === 1, role name 'Administrator', or type === 1 → full access
  const roleName = (user.role?.name || '').toLowerCase()
  if (user.role_id === 1 || roleName === 'administrator' || roleName === 'admin' || user.type === 1) return true
  if (!user.role?.permissions) return false
  return user.role.permissions.some((p: any) => p.permission === permId)
}

// Maps sidebar section labels → the required permission ID
const sectionPermissionMap: Record<string, string> = {
  // Workspace
  'Dashboard': 'dashboard.view',
  // Chats
  'Messenger': 'chat.view',
  // AI
  'AI Assistant': 'ai_chat.view',
  // Work
  'Project': 'projects.view',
  'Kanban': 'kanban.view',
  'Tasks': 'tasks.view',
  'My Tasks': 'my_tasks.view',
  'Calendar': 'calendar.view',
  // Apps
  'Meetings': 'meetings.view',
  'Slip Gaji': 'payslip.view',
  // Finance (all finance sections require finance.view)
  'Finance Dashboard': 'finance.view',
  'Finance Overview': 'finance.view',
  'Beranda': 'finance.view',
  'Kas & Bank': 'finance.view',
  'Cash & Bank': 'finance.view',
  'Akun Perkiraan': 'finance.view',
  'Chart of Accounts': 'finance.view',
  'Penjualan': 'finance.view',
  'Sales': 'finance.view',
  'Faktur Penjualan': 'finance.view',
  'Sales Invoice': 'finance.view',
  'Pelanggan': 'finance.view',
  'Customers': 'finance.view',
  'Piutang Usaha': 'finance.view',
  'Pembelian': 'finance.view',
  'Purchases': 'finance.view',
  'Faktur Pembelian': 'finance.view',
  'Purchase Invoice': 'finance.view',
  'Pemasok': 'finance.view',
  'Suppliers': 'finance.view',
  'Utang Usaha': 'finance.view',
  'Pengeluaran': 'finance.view',
  'Pengeluaran Operasional': 'finance.view',
  'Expenses': 'finance.view',
  'Reimbursement': 'finance.view',
  'Barang & Jasa': 'finance.view',
  'Products & Services': 'finance.view',
  'Anggaran': 'finance.view',
  'Budget': 'finance.view',
  'Jurnal Umum': 'finance.view',
  'Journal': 'finance.view',
  'Laporan': 'finance.view',
  'Laporan Keuangan': 'finance.view',
  'Reports': 'finance.view',
  'Import Data': 'finance.view',
  // HR
  'HR Overview': 'hr.view',
  'Employees': 'hr.view',
  'Attendance & Leave': 'hr.view',
  'Leave & Rekap Absensi': 'hr.view',
  'Payroll': 'hr.view',
  // Smart Attendance
  'Smart Attendance': 'attendance.view',
  'Attendance Monitoring': 'attendance.admin.view',
  'Attendance Settings': 'attendance.admin.settings',
  // CRM
  'CRM Overview': 'crm.view',
  'Leads': 'crm.view',
  'Clients': 'crm.view',
  'Pipeline': 'crm.view',
  // Administration
  'Roles & Permissions': 'roles.view',
  'User Management': 'users.view',
  'Activity Log': 'activity_log.view',
  // Folder & Settings
  'File Manager': 'files.view',
  'Settings': 'settings.view',
}

function clientCanAccess(user: any, sectionLabel: string): boolean {
  if (sectionLabel === 'Account Settings') return true
  const permId = sectionPermissionMap[sectionLabel]
  if (!permId) return false
  return clientHasPermission(user, permId)
}

function AccessDenied({ section }: { section: string }) {
  return (
    <div className="flex flex-col items-center justify-center h-[60vh] text-center gap-4">
      <ShieldAlert className="size-16 text-muted-foreground/40" />
      <div>
        <h2 className="text-xl font-bold text-foreground">Akses Ditolak</h2>
        <p className="text-muted-foreground mt-1 text-sm">Kamu tidak punya izin untuk mengakses <strong>{section}</strong>.</p>
        <p className="text-xs text-muted-foreground mt-1">Hubungi Administrator untuk mendapatkan akses.</p>
      </div>
    </div>
  )
}

function getAvatarSrc(avatar?: string | null): string | undefined {
  if (!avatar) return undefined
  if (avatar.startsWith('http') || avatar.startsWith('/') || avatar.startsWith('data:')) return avatar
  return `/avatars/${avatar}`
}

function Icon({ icon: I, className = '' }: { icon: React.ElementType; className?: string }) { return <I className={className} aria-hidden="true" /> }

function ChatPageWithCall() {
  const { startCall } = useCall()
  return <ChatPage onStartCall={startCall} />
}

function HaiMotionDashboard({ initialSection = 'Dashboard', user, slug }: { initialSection?: string, user?: any, slug?: string[] }) {
  const { t } = useLanguage()
  const router = useRouter()
  useChatPresence(user?.id, false)

  const [collapsed, setCollapsed] = useState(false)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [section, setSection] = useState(initialSection)
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({})
  const [isAccountOpen, setIsAccountOpen] = useState(false)
  const [importFinanceOpen, setImportFinanceOpen] = useState(false)
  const [openFinanceGroups, setOpenFinanceGroups] = useState<Record<string, boolean>>({ 'Overview': true })

  // Workspace Profile Logo State
  const [workspaceLogo, setWorkspaceLogo] = useState('/haisys-logo.png')

  useEffect(() => {
    const loadWorkspaceLogo = () => {
      const stored = localStorage.getItem('workspace_profile')
      if (stored) {
        try {
          const parsed = JSON.parse(stored)
          if (parsed.logo && parsed.logo !== '/logohm-transparent.png') {
            setWorkspaceLogo(parsed.logo)
          }
        } catch (e) {}
      }
    }
    loadWorkspaceLogo()
    window.addEventListener('workspace-profile-updated', loadWorkspaceLogo)
    return () => window.removeEventListener('workspace-profile-updated', loadWorkspaceLogo)
  }, [])

  // Call state & signaling are managed globally by CallProvider

  const toggleFinanceGroup = (group: string) => {
    setOpenFinanceGroups(prev => ({ ...prev, [group]: !prev[group] }))
  }

  // Keep state in sync with URL prop changes (e.g. browser back button)
  useEffect(() => {
    setSection(initialSection)
    // Auto-buka grup parent jika initialSection adalah sub-item finance
    const parentGroup = financeMenu.find(item => item.subItems?.some(s => s.label === initialSection))
    if (parentGroup) {
      setOpenGroups(prev => ({ ...prev, [parentGroup.label]: true }))
    }
    if (slug && slug.length > 0 && initialSection === 'Dashboard' && slug[0].toLowerCase() !== 'dashboard') {
      router.replace('/', { scroll: false })
    }
  }, [initialSection, slug, router])

  // Unread Chat Count
  const { data: unreadChatCount, refetch: refetchUnreadChatCount } = useQuery({
    queryKey: ['unreadChatCount', user?.id],
    queryFn: async () => {
      const res = await getUnreadChatCount();
      return res.count || 0;
    },
    enabled: !!user?.id,
    refetchInterval: 30000
  })


  const sidebarRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (sidebarRef.current) {
      const savedScroll = sessionStorage.getItem('sidebarScroll')
      if (savedScroll) {
        sidebarRef.current.scrollTop = parseInt(savedScroll, 10)
      }
    }
  }, [])

  const handleSidebarScroll = (e: React.UIEvent<HTMLDivElement>) => {
    sessionStorage.setItem('sidebarScroll', e.currentTarget.scrollTop.toString())
  }

  const handleNavigate = (newSection: string) => {
    if (newSection === 'Import Data') {
      setImportFinanceOpen(true)
      return
    }
    setSection(newSection)

    // Custom routing for finance module
    const financeRouteMap: Record<string, string> = {
      'Beranda': 'finance/overview',
      'Finance Overview': 'finance/overview',
      'Finance Dashboard': 'finance/overview',
      'Kas & Bank': 'finance/cash-bank',
      'Cash & Bank': 'finance/cash-bank',
      'Akun Perkiraan': 'finance/chart-of-accounts',
      'Chart of Accounts': 'finance/chart-of-accounts',
      'Penjualan': 'finance/sales/faktur',
      'Sales': 'finance/sales/faktur',
      'Faktur Penjualan': 'finance/sales/faktur',
      'Sales Invoice': 'finance/sales/faktur',
      'Pelanggan': 'finance/sales/pelanggan',
      'Customers': 'finance/sales/pelanggan',
      'Piutang Usaha': 'finance/sales/piutang',
      'Pembelian': 'finance/purchases/faktur',
      'Purchases': 'finance/purchases/faktur',
      'Faktur Pembelian': 'finance/purchases/faktur',
      'Purchase Invoice': 'finance/purchases/faktur',
      'Pemasok': 'finance/purchases/pemasok',
      'Suppliers': 'finance/purchases/pemasok',
      'Utang Usaha': 'finance/purchases/utang',
      'Barang & Jasa': 'finance/products-services',
      'Products & Services': 'finance/products-services',
      'Pengeluaran': 'finance/expenses',
      'Pengeluaran Operasional': 'finance/expenses',
      'Operational Expenses': 'finance/expenses',
      'Expenses': 'finance/expenses',
      'Reimbursement': 'finance/reimbursement',
      'Laporan': 'finance/reports',
      'Laporan Keuangan': 'finance/reports',
      'Reports': 'finance/reports',
      'Anggaran': 'finance/anggaran',
      'Budget': 'finance/anggaran',
      'Jurnal Umum': 'finance/jurnal',
      'Journal': 'finance/jurnal',
    }

    // Custom routing for HR module
    const hrRouteMap: Record<string, string> = {
      'HR Overview': 'hr/overview',
      'Employees': 'hr/employees',
      'Attendance & Leave': 'hr/attendance',
      'Leave & Rekap Absensi': 'hr/attendance',
      'Payroll': 'hr/payroll'
    }

    // Custom routing for CRM module
    const crmRouteMap: Record<string, string> = {
      'CRM Overview': 'crm/overview',
      'Leads': 'crm/leads',
      'Clients': 'crm/clients',
      'Pipeline': 'crm/pipeline',
    }

    if (financeRouteMap[newSection]) {
      router.push('/' + financeRouteMap[newSection], { scroll: false })
    } else if (hrRouteMap[newSection]) {
      router.push('/' + hrRouteMap[newSection], { scroll: false })
    } else if (crmRouteMap[newSection]) {
      router.push('/' + crmRouteMap[newSection], { scroll: false })
    } else {
      const slug = newSection.toLowerCase().replace(/ & /g, '-').replace(/ /g, '-')
      router.push('/' + (slug === 'dashboard' ? '' : slug), { scroll: false })
    }

    // Auto-buka grup parent jika sub-item finance dipilih
    const parentGroup = financeMenu.find(item => item.subItems?.some(s => s.label === newSection))
    if (parentGroup) {
      setOpenGroups(prev => ({ ...prev, [parentGroup.label]: true }))
    }

    // Close mobile menu on navigate
    setMobileMenuOpen(false)
  }

  const handleLogout = async () => {
    try {
      const userDisplayName = user?.name || `${user?.firstname || ''} ${user?.lastname || ''}`.trim() || user?.email || 'User';
      const userId = user?.id ? (typeof user.id === 'string' ? parseInt(user.id, 10) : user.id) : undefined;
      await fetch('/api/activity-log', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          activityType: 'logout', 
          description: `User ${userDisplayName} logged out`,
          userId
        })
      });
    } catch (e) {
      console.error('Failed to log logout activity', e);
    }
    localStorage.removeItem('auth_state')
    localStorage.removeItem('auth_user')
    await authClient.signOut()
    window.location.reload()
  }

  const [command, setCommand] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')

  useEffect(() => {
    if (!command) setSearchQuery('')
  }, [command])

  const allSearchableItems = useMemo(() => {
    return [
      ...nav,
      ...chatsMenu,
      ...aiMenu,
      ...workMenu,
      ...apps,
      ...financeMenu,
      ...hrMenu,
      ...attendanceMenu,
      ...crmMenu,
      ...administration,
      { label: 'Settings', icon: Settings },
      { label: 'File Manager', icon: Folder }
    ]
  }, [])

  const searchResults = useMemo(() => {
    if (!searchQuery.trim()) return allSearchableItems.slice(0, 5) // Show top 5 by default
    const lowerQ = searchQuery.toLowerCase()
    return allSearchableItems.filter(item => item.label.toLowerCase().includes(lowerQ))
  }, [searchQuery, allSearchableItems])

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key === 'k' && (e.metaKey || e.ctrlKey)) {
        e.preventDefault()
        setCommand((open) => !open)
      }
      if (e.key === 'Escape') {
        setCommand(false)
      }
    }
    document.addEventListener('keydown', down)
    return () => document.removeEventListener('keydown', down)
  }, [])
  const [customizerOpen, setCustomizerOpen] = useState(false)
  const [activeColor, setActiveColor] = useState(() => typeof window !== 'undefined' ? localStorage.getItem('pref_theme_color') || 'Green' : 'Green')
  const [activeRadius, setActiveRadius] = useState(() => typeof window !== 'undefined' ? localStorage.getItem('pref_theme_radius') || '0.5' : '0.5')
  const [activeFont, setActiveFont] = useState(() => typeof window !== 'undefined' ? localStorage.getItem('pref_font_family') || 'Inter' : 'Inter')

  const [themeMode, setThemeMode] = useState<'light' | 'dark' | 'system' | 'hacker' | 'cewek'>(() => typeof window !== 'undefined' ? (localStorage.getItem('pref_theme_mode') as any) || 'system' : 'system')
  const [contentWidth, setContentWidth] = useState<'centered' | 'full'>(() => typeof window !== 'undefined' ? (localStorage.getItem('pref_content_width') as any) || 'full' : 'full')
  const [headerStyle, setHeaderStyle] = useState<'sticky' | 'scroll' | 'inset'>(() => typeof window !== 'undefined' ? (localStorage.getItem('pref_header_style') as any) || 'sticky' : 'sticky')
  const [sidebarStyle, setSidebarStyle] = useState<'sidebar' | 'floating' | 'icon' | 'offcanvas'>(() => typeof window !== 'undefined' ? (localStorage.getItem('pref_sidebar_style') as any) || 'sidebar' : 'sidebar')
  const [resolvedDark, setResolvedDark] = useState(false)
  const [timezone, setTimezone] = useState(() => typeof window !== 'undefined' ? localStorage.getItem('pref_timezone') || Intl.DateTimeFormat().resolvedOptions().timeZone : 'Asia/Jakarta')
  const [clockTime, setClockTime] = useState('')

  const [range, setRange] = useState('Last 30 days')

  useThemeSounds(themeMode)

  // --- PREFERENCES LOGIC ---
  useQuery({
    queryKey: ['user-preferences', user?.id],
    queryFn: async () => {
      if (!user?.id) return null
      const res = await fetch(`/api/user/preferences?userId=${user.id}`, { cache: 'no-store' })
      if (!res.ok) return null
      const data = await res.json()
      const pref = data.preference
      if (pref) {
        if (pref.theme_color) { setActiveColor(pref.theme_color); localStorage.setItem('pref_theme_color', pref.theme_color); }
        if (pref.theme_radius) { setActiveRadius(pref.theme_radius); localStorage.setItem('pref_theme_radius', pref.theme_radius); }
        if (pref.font_family) { setActiveFont(pref.font_family); localStorage.setItem('pref_font_family', pref.font_family); }
        if (pref.theme_mode) { setThemeMode(pref.theme_mode as any); localStorage.setItem('pref_theme_mode', pref.theme_mode); }
        if (pref.content_width) { setContentWidth(pref.content_width as any); localStorage.setItem('pref_content_width', pref.content_width); }
        if (pref.header_style) { setHeaderStyle(pref.header_style as any); localStorage.setItem('pref_header_style', pref.header_style); }
        if (pref.sidebar_style) { setSidebarStyle(pref.sidebar_style as any); localStorage.setItem('pref_sidebar_style', pref.sidebar_style); }
        if (pref.timezone) { setTimezone(pref.timezone); localStorage.setItem('pref_timezone', pref.timezone); }
      }
      return pref
    },
    enabled: !!user?.id
  })

  const updatePreference = useMutation({
    mutationFn: async (newPrefs: any) => {
      if (!user?.id) return
      await fetch('/api/user/preferences', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: user.id, ...newPrefs })
      })
    }
  })

  const handlePrefChange = (key: string, value: string, setter: (val: any) => void) => {
    setter(value)
    if (typeof window !== 'undefined') {
      localStorage.setItem(`pref_${key}`, value)
    }
    try { updatePreference.mutate({ [key]: value }) } catch (_) {}
  }

  useEffect(() => {
    const onExternalPrefUpdate = (e: Event) => {
      const detail = (e as CustomEvent)?.detail || {}
      if (detail.theme_mode) setThemeMode(detail.theme_mode)
      if (detail.theme_color) setActiveColor(detail.theme_color)
      if (detail.theme_radius) setActiveRadius(detail.theme_radius)
      if (detail.sidebar_style) setSidebarStyle(detail.sidebar_style)
      if (detail.header_style) setHeaderStyle(detail.header_style)
      if (detail.content_width) setContentWidth(detail.content_width)
      if (detail.font_family) setActiveFont(detail.font_family)
    }
    window.addEventListener('user-preferences-updated', onExternalPrefUpdate)
    return () => window.removeEventListener('user-preferences-updated', onExternalPrefUpdate)
  }, [])

  // -------------------------

  // --- CLOCK ---
  useEffect(() => {
    const updateClock = () => {
      const now = new Date()
      const formatted = now.toLocaleTimeString('en-US', {
        timeZone: timezone,
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
      })
      setClockTime(formatted)
    }
    updateClock()
    const interval = setInterval(updateClock, 1000)
    return () => clearInterval(interval)
  }, [timezone])

  useEffect(() => {
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)')
    const handleChange = () => {
      document.documentElement.classList.remove('light', 'dark', 'hacker', 'cewek')
      document.body.classList.remove('light', 'dark', 'hacker', 'cewek')

      if (themeMode === 'system') {
        const isDark = mediaQuery.matches
        setResolvedDark(isDark)
        document.documentElement.classList.add(isDark ? 'dark' : 'light')
      } else if (themeMode === 'hacker') {
        setResolvedDark(true)
        document.documentElement.classList.add('hacker')
      } else if (themeMode === 'cewek') {
        setResolvedDark(true)
        document.documentElement.classList.add('cewek', 'dark')
        document.body.classList.add('cewek', 'dark')
      } else {
        const isDark = themeMode === 'dark'
        setResolvedDark(isDark)
        document.documentElement.classList.add(themeMode)
      }
    }
    handleChange()
    mediaQuery.addEventListener('change', handleChange)
    return () => mediaQuery.removeEventListener('change', handleChange)
  }, [themeMode])

  const isFiles = section === 'File Manager'

  const isSidebarMini = sidebarStyle === 'icon' || collapsed
  const effectiveCollapsed = isSidebarMini && !mobileMenuOpen

  const asideClasses = `${mobileMenuOpen ? 'flex flex-col absolute z-50' : 'hidden'} relative overflow-hidden transition-all duration-300 md:flex md:relative md:flex-col bg-sidebar/95 hm-sidebar-glow backdrop-blur-xl shrink-0 ${sidebarStyle === 'offcanvas' ? '!hidden' : ''} ${sidebarStyle === 'floating' ? 'm-4 rounded-xl border border-sidebar-border shadow-sm h-[calc(100vh-2rem)]' : 'border-r border-sidebar-border h-screen'} ${effectiveCollapsed && !mobileMenuOpen ? 'w-20' : 'w-64'}`
  const headerClasses = `relative flex shrink-0 items-center justify-between border-border/60 bg-background/45 px-4 backdrop-blur-xl md:px-6 z-20 ${headerStyle === 'sticky' ? 'h-16 border-b sticky top-0' : ''} ${headerStyle === 'scroll' ? 'h-16 border-b' : ''} ${headerStyle === 'inset' ? 'h-14 mx-4 mt-4 rounded-xl border sticky top-4' : ''}`

  const colorPresets: Record<string, string> = useMemo(() => ({
    Zinc: 'oklch(0.4 0.02 260)',
    Rose: 'oklch(0.55 0.2 20)',
    Blue: 'oklch(0.5 0.15 250)',
    Green: 'oklch(0.52 0.16 155)',
    Orange: 'oklch(0.65 0.18 50)'
  }), [])

  useEffect(() => {
    if (themeMode === 'cewek') {
      document.documentElement.style.removeProperty('--primary');
    } else {
      document.documentElement.style.setProperty('--primary', colorPresets[activeColor]);
    }
    document.documentElement.style.setProperty('--radius', `${activeRadius}rem`);
  }, [activeColor, activeRadius, colorPresets, themeMode])

  return <CallProvider user={user} onUnreadChatRefresh={refetchUnreadChatCount}>
    <div
    className={`h-screen bg-background overflow-hidden ${themeMode === 'hacker' ? 'hacker' : themeMode === 'cewek' ? 'cewek' : resolvedDark ? 'dark' : ''}`}
    style={{
      ...(themeMode !== 'cewek' ? { '--primary': colorPresets[activeColor] } : {}),
      '--radius': `${activeRadius}rem`,
      fontFamily: `var(--font-${activeFont.toLowerCase().replace(' ', '-')})`
    } as React.CSSProperties}
  >
    <div className="flex h-screen overflow-hidden text-foreground relative">
      {/* Mobile Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/50 md:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}
        <aside className={asideClasses}>
          <SidebarAmbientRibbons />
          <button
            type="button"
            onClick={() => window.location.reload()}
            title="Refresh halaman"
            className={`relative z-10 flex w-full items-center justify-center px-2 overflow-hidden cursor-pointer hover:opacity-90 transition-opacity ${sidebarStyle === 'floating' ? 'h-16' : 'h-20'}`}
          >
            {effectiveCollapsed
              ? <img src={workspaceLogo === '/haisys-logo.png' ? '/haisys-favicon.png' : workspaceLogo} alt="Logo" className="h-9 w-9 object-contain rounded-lg" />
              : <img src={workspaceLogo} alt="Workspace Logo" className="w-48 h-auto object-contain" />
            }
          </button>
          <div className="hm-gradient-divider relative z-10" />
          <div ref={sidebarRef} onScroll={handleSidebarScroll} className="relative z-10 flex flex-1 flex-col gap-7 px-3 py-6 overflow-y-auto">
            {nav.some(({ label }) => clientCanAccess(user, label)) && (
            <div className="flex flex-col gap-1"><p className={`px-3 pb-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground ${effectiveCollapsed ? 'sr-only' : ''}`}>{t('Workspace')}</p>
              {nav.filter(({ label }) => clientCanAccess(user, label)).map(({ label, icon, badge }) => <button key={label} onClick={() => handleNavigate(label)} className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors ${section === label ? 'hm-nav-active font-semibold rounded-xl' : 'text-muted-foreground hover:bg-sidebar-accent hover:text-foreground'}`}><Icon icon={icon} className="size-4 shrink-0" />{!effectiveCollapsed && <><span className="flex-1 text-left">{t(label)}</span>{badge && <span className="rounded-md bg-primary/10 px-1.5 py-0.5 text-[10px] text-primary">{badge}</span>}</>}</button>)}
            </div>
            )}
            {chatsMenu.some(({ label }) => clientCanAccess(user, label)) && (
            <div className="flex flex-col gap-1"><p className={`px-3 pb-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground ${effectiveCollapsed ? 'sr-only' : ''}`}>{t('Chats')}</p>
              {chatsMenu.filter(({ label }) => clientCanAccess(user, label)).map(({ label, icon, badge }) => {
                const displayBadge = label === 'Messenger' ? (unreadChatCount || undefined) : badge;
                return (
                  <button key={label} onClick={() => handleNavigate(label)} className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors ${section === label ? 'hm-nav-active font-semibold rounded-xl' : 'text-muted-foreground hover:bg-sidebar-accent hover:text-foreground'}`}>
                    <Icon icon={icon} className="size-4 shrink-0" />
                    {!effectiveCollapsed && (
                      <>
                        <span className="flex-1 text-left">{t(label)}</span>
                        {displayBadge && <span className="rounded-md bg-accent px-1.5 py-0.5 text-[10px] font-semibold text-accent-foreground">{displayBadge}</span>}
                      </>
                    )}
                  </button>
                )
              })}
            </div>
            )}
            {aiMenu.some(({ label }) => clientCanAccess(user, label)) && (
            <div className="flex flex-col gap-1"><p className={`px-3 pb-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground ${effectiveCollapsed ? 'sr-only' : ''}`}>{t('AI')}</p>
              {aiMenu.filter(({ label }) => clientCanAccess(user, label)).map(({ label, icon, badge }) => {
                return (
                  <button key={label} onClick={() => handleNavigate(label)} className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors ${section === label ? 'hm-nav-active font-semibold rounded-xl' : 'text-muted-foreground hover:bg-sidebar-accent hover:text-foreground'}`}>
                    <Icon icon={icon} className="size-4 shrink-0" />
                    {!effectiveCollapsed && (
                      <>
                        <span className="flex-1 text-left">{t(label)}</span>
                        {badge && <span className="rounded-md bg-accent px-1.5 py-0.5 text-[10px] font-semibold text-accent-foreground">{badge}</span>}
                      </>
                    )}
                  </button>
                )
              })}
            </div>
            )}
            {/* Work menu - only show items user can access */}
            {workMenu.some(({ label }) => clientCanAccess(user, label)) && (
            <div className="flex flex-col gap-1"><p className={`px-3 pb-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground ${effectiveCollapsed ? 'sr-only' : ''}`}>{t('Work')}</p>
              {workMenu.filter(({ label }) => clientCanAccess(user, label)).map(({ label, icon, badge }) => {
                return (
                  <button key={label} onClick={() => handleNavigate(label)} className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors ${section === label ? 'hm-nav-active font-semibold rounded-xl' : 'text-muted-foreground hover:bg-sidebar-accent hover:text-foreground'}`}>
                    <Icon icon={icon} className="size-4 shrink-0" />
                    {!effectiveCollapsed && (
                      <>
                        <span className="flex-1 text-left">{t(label)}</span>
                        {badge && <span className="rounded-md bg-accent px-1.5 py-0.5 text-[10px] font-semibold text-accent-foreground">{badge}</span>}
                      </>
                    )}
                  </button>
                )
              })}
            </div>
            )}
            {apps.some(({ label }) => clientCanAccess(user, label)) && (
            <div className="flex flex-col gap-1"><p className={`px-3 pb-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground ${effectiveCollapsed ? 'sr-only' : ''}`}>{t('Apps')}</p>
              {apps.filter(({ label }) => clientCanAccess(user, label)).map(({ label, icon, badge }) => {
                return (
                  <button key={label} onClick={() => handleNavigate(label)} className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors ${section === label ? 'hm-nav-active font-semibold rounded-xl' : 'text-muted-foreground hover:bg-sidebar-accent hover:text-foreground'}`}>
                    <Icon icon={icon} className="size-4 shrink-0" />
                    {!effectiveCollapsed && (
                      <>
                        <span className="flex-1 text-left">{t(label)}</span>
                        {badge && <span className="rounded-md bg-accent px-1.5 py-0.5 text-[10px] font-semibold text-accent-foreground">{badge}</span>}
                      </>
                    )}
                  </button>
                )
              })}
            </div>
            )}
                        {/* Finance menu - hide entire section if no access */}
            {clientCanAccess(user, 'Beranda') && (
            <div className="flex flex-col gap-1"><p className={`px-3 pb-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground ${effectiveCollapsed ? 'sr-only' : ''}`}>{t('Finance')}</p>
              {financeMenu.map(({ label, icon, subItems }) => {
                const isOpen = openGroups[label] || false;
                const isSubActive = subItems?.some(s => s.label === section) ?? false;
                const isGroupActive = !subItems ? section === label : isSubActive;
                return (
                  <div key={label} className="flex flex-col gap-1">
                    <button
                      onClick={() => subItems ? setOpenGroups({ ...openGroups, [label]: !isOpen }) : handleNavigate(label)}
                      className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors ${isGroupActive ? 'hm-nav-active font-semibold rounded-xl' : 'text-muted-foreground hover:bg-sidebar-accent hover:text-foreground'}`}
                    >
                      <Icon icon={icon} className="size-4 shrink-0" />
                      {!effectiveCollapsed && <span className="flex-1 text-left">{t(label)}</span>}
                      {subItems && !effectiveCollapsed && (
                        <svg className={`size-4 shrink-0 transition-transform ${isOpen ? 'rotate-90' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" /></svg>
                      )}
                    </button>
                    {subItems && isOpen && !effectiveCollapsed && (
                      <div className="flex flex-col gap-1 pl-9 pr-3">
                        {subItems.map((sub) => (
                          <button
                            key={sub.label}
                            onClick={() => handleNavigate(sub.label)}
                            className={`flex items-center gap-2 rounded-lg px-2.5 py-2 text-sm transition-colors ${section === sub.label ? 'bg-sidebar-accent text-foreground font-semibold' : 'text-muted-foreground hover:bg-sidebar-accent/50 hover:text-foreground'}`}
                          >
                            <span className={`size-1.5 rounded-full shrink-0 ${section === sub.label ? 'bg-primary' : 'bg-transparent'}`} />
                            <span className="flex-1 text-left truncate">{t(sub.label)}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
            )}
                        {/* HR menu - hide if no hr.view permission */}
            {clientCanAccess(user, 'HR Overview') && (
            <div className="flex flex-col gap-1"><p className={`px-3 pb-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground ${effectiveCollapsed ? 'sr-only' : ''}`}>{t('Human Resources')}</p>
              {hrMenu.map(({ label, icon }) => <button key={label} onClick={() => handleNavigate(label)} className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors ${section === label ? 'hm-nav-active font-semibold rounded-xl' : 'text-muted-foreground hover:bg-sidebar-accent hover:text-foreground'}`}><Icon icon={icon} className="size-4 shrink-0" />{!effectiveCollapsed && <span className="flex-1 text-left">{t(label)}</span>}</button>)}
            </div>
            )}
            {/* Smart Attendance menu group */}
            {attendanceMenu.some(({ label }) => clientCanAccess(user, label)) && (
            <div className="flex flex-col gap-1"><p className={`px-3 pb-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground ${effectiveCollapsed ? 'sr-only' : ''}`}>{t('Smart Attendance')}</p>
              {attendanceMenu.filter(({ label }) => clientCanAccess(user, label)).map(({ label, icon }) => <button key={label} onClick={() => handleNavigate(label)} className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors ${section === label ? 'hm-nav-active font-semibold rounded-xl' : 'text-muted-foreground hover:bg-sidebar-accent hover:text-foreground'}`}><Icon icon={icon} className="size-4 shrink-0" />{!effectiveCollapsed && <span className="flex-1 text-left">{t(label)}</span>}</button>)}
            </div>
            )}
            {/* CRM menu - hide if no crm.view permission */}
            {clientCanAccess(user, 'CRM Overview') && (
            <div className="flex flex-col gap-1"><p className={`px-3 pb-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground ${effectiveCollapsed ? 'sr-only' : ''}`}>{t('CRM')}</p>
              {crmMenu.map(({ label, icon }) => <button key={label} onClick={() => handleNavigate(label)} className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors ${section === label ? 'hm-nav-active font-semibold rounded-xl' : 'text-muted-foreground hover:bg-sidebar-accent hover:text-foreground'}`}><Icon icon={icon} className="size-4 shrink-0" />{!effectiveCollapsed && <span className="flex-1 text-left">{t(label)}</span>}</button>)}
            </div>
            )}

            {administration.some(({ label }) => clientCanAccess(user, label)) && (
            <div className="flex flex-col gap-1"><p className={`px-3 pb-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground ${effectiveCollapsed ? 'sr-only' : ''}`}>{t('Administration')}</p>
              {administration.filter(({ label }) => clientCanAccess(user, label)).map(({ label, icon }) => <button key={label} onClick={() => handleNavigate(label)} className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors ${section === label ? 'hm-nav-active font-semibold rounded-xl' : 'text-muted-foreground hover:bg-sidebar-accent hover:text-foreground'}`}><Icon icon={icon} className="size-4 shrink-0" />{!effectiveCollapsed && <span className="flex-1 text-left">{t(label)}</span>}</button>)}
            </div>
            )}
            {(clientCanAccess(user, 'File Manager') || clientCanAccess(user, 'Settings')) && (
            <div className="flex flex-col gap-1"><p className={`px-3 pb-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground ${effectiveCollapsed ? 'sr-only' : ''}`}>{t('Folder & Settings')}</p>{clientCanAccess(user, 'File Manager') && <button onClick={() => handleNavigate('File Manager')} className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm ${isFiles ? 'hm-nav-active font-semibold rounded-xl' : 'text-muted-foreground hover:bg-sidebar-accent hover:text-foreground'}`}><FolderOpen className="size-4 shrink-0" />{!effectiveCollapsed && <span>{t('File Manager')}</span>}</button>}{clientCanAccess(user, 'Settings') && <button onClick={() => handleNavigate('Settings')} className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors ${section === 'Settings' ? 'hm-nav-active font-semibold rounded-xl' : 'text-muted-foreground hover:bg-sidebar-accent hover:text-foreground'}`}><Settings className="size-4 shrink-0" />{!effectiveCollapsed && <span>{t('Settings')}</span>}</button>}</div>
            )}
          </div>
          <div className="hm-gradient-divider relative z-10" />
          <div className="relative z-10 p-3">
            <div className="flex flex-col gap-1">
              {/* <button className="flex w-full items-center gap-3 rounded-lg p-2 text-left hover:bg-sidebar-accent">
                <Avatar className="size-8">
                  <AvatarImage src={user?.avatar || undefined} />
                  <AvatarFallback className="bg-accent text-xs font-semibold text-accent-foreground">
                    {user?.firstname ? (user.firstname[0] + (user.lastname?.[0] || '')).toUpperCase() : 'A'}
                  </AvatarFallback>
                </Avatar>
                {!effectiveCollapsed && (
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{user?.firstname ? `${user.firstname} ${user.lastname || ''}` : 'Admin'}</p>
                    <p className="truncate text-xs text-muted-foreground">{user?.email || 'Admin account'}</p>
                  </div>
                )}
              </button> */}
              <button onClick={handleLogout} className="flex w-full items-center gap-3 rounded-lg p-2 text-left text-red-500 hover:bg-red-500/10">
                <div className="flex size-8 shrink-0 items-center justify-center rounded-full"><LogOut className="size-4" /></div>
                {!effectiveCollapsed && <span className="text-sm font-medium">{t('Log out')}</span>}
              </button>
            </div>
          </div>
        </aside>
      <main className="min-w-0 flex-1 h-screen overflow-y-auto overflow-x-hidden relative hm-ambient-bg flex flex-col">
        <MainAmbientRibbons />
        <header className={headerClasses}>
          <div className="flex items-center gap-3">
            <button onClick={() => setMobileMenuOpen(!mobileMenuOpen)} className="rounded-lg p-2 hover:bg-muted md:hidden" aria-label="Open menu"><Menu className="size-5" /></button>
            <button onClick={() => setCollapsed(!collapsed)} className="hidden rounded-lg p-2 text-muted-foreground hover:bg-muted hover:text-foreground md:block" aria-label="Toggle sidebar"><PanelLeft className="size-4" /></button>
            <div className="hidden h-5 w-px bg-border md:block" />
            <div className="hm-gradient-border rounded-xl bg-card/45">
              <GlobalSearch />
            </div>
          </div>

          {/* Center Clock */}
          <div className="absolute left-1/2 -translate-x-1/2 hidden xl:flex flex-col items-center select-none pointer-events-none">
            <span className="text-sm font-semibold tabular-nums tracking-widest text-foreground font-mono">
              {clockTime}
            </span>
            <span className="text-[10px] text-muted-foreground leading-none mt-0.5">
              {timezone.replace(/_/g, ' ')}
            </span>
          </div>

          <div className="flex items-center gap-1">
            <button onClick={() => setCustomizerOpen(true)} className="rounded-lg p-2.5 text-muted-foreground hover:bg-muted hover:text-foreground" aria-label="Preferences"><Settings className="size-4" /></button>
            <DropdownMenu>
              <DropdownMenuTrigger className="rounded-lg p-2.5 text-muted-foreground hover:bg-muted hover:text-foreground outline-none cursor-pointer" aria-label="Toggle theme">
                <Sun className="size-4" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {['light', 'dark', 'system', 'hacker', 'cewek'].map(t => (
                  <DropdownMenuItem key={t} onClick={() => handlePrefChange('theme_mode', t, setThemeMode)} className="capitalize cursor-pointer">
                    {t}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
            <NotificationBell />
            <div className="mx-2 hidden h-5 w-px bg-border sm:block" />
            <div className="flex items-center gap-2">
              <DropdownMenu>
                <DropdownMenuTrigger className="flex size-8 items-center justify-center rounded-full hover:ring-2 hover:ring-ring outline-none cursor-pointer transition-all">
                  <Avatar className="size-8">
                    <AvatarImage src={getAvatarSrc(user?.avatar)} />
                    <AvatarFallback className="bg-accent text-xs font-semibold text-accent-foreground">
                      {user?.firstname ? (user.firstname[0] + (user.lastname?.[0] || '')).toUpperCase() : (user?.name ? user.name.slice(0, 2).toUpperCase() : 'A')}
                    </AvatarFallback>
                  </Avatar>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56">
                  <div className="px-2 py-1.5 border-b mb-1">
                    <p className="text-sm font-semibold truncate">{user?.name || `${user?.firstname || ''} ${user?.lastname || ''}`.trim() || 'User'}</p>
                    <p className="text-xs text-muted-foreground truncate">{user?.email}</p>
                  </div>
                  <DropdownMenuItem onClick={() => handleNavigate('Account Settings')} className="cursor-pointer gap-2">
                    <Settings className="size-4" />
                    <span>{t('Account Settings')}</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={handleLogout} className="cursor-pointer gap-2 text-red-500 focus:text-red-500 focus:bg-red-500/10">
                    <LogOut className="size-4" />
                    <span>{t('Log out')}</span>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>
        </header>
        <div className={`relative z-10 flex-1 p-4 md:p-5 lg:p-6 ${contentWidth === 'centered' ? 'w-full' : 'w-full max-w-full min-w-0'}`}>
          <PushNotificationBanner />
          {isFiles ? (clientCanAccess(user, 'File Manager') ? <FileManager user={user} /> : <AccessDenied section="File Manager" />) : (() => {
            switch (section) {
              case 'Dashboard': return clientCanAccess(user, 'Dashboard') ? <MainDashboard user={user} /> : <AccessDenied section="Dashboard" />
              case 'Messenger': return clientCanAccess(user, 'Messenger') ? <ChatPageWithCall /> : <AccessDenied section="Messenger" />
              case 'Kanban': return clientCanAccess(user, 'Kanban') ? <KanbanPage user={user} /> : <AccessDenied section="Kanban" />
              case 'Calendar': return clientCanAccess(user, 'Calendar') ? <CalendarPage /> : <AccessDenied section="Calendar" />
              case 'Settings': return clientCanAccess(user, 'Settings') ? <SettingsPage user={user} /> : <AccessDenied section="Settings" />
              case 'Project': return clientCanAccess(user, 'Project') ? <ProjectPage slug={slug} /> : <AccessDenied section="Project" />
              case 'Tasks': return clientCanAccess(user, 'Tasks') ? <TasksPage mode="all" /> : <AccessDenied section="Tasks" />
              case 'My Tasks': return clientCanAccess(user, 'My Tasks') ? <TasksPage mode="my-tasks" /> : <AccessDenied section="My Tasks" />
              case 'AI Assistant': return clientCanAccess(user, 'AI Assistant') ? <AiPage /> : <AccessDenied section="AI Assistant" />
              case 'Finance Dashboard': return clientCanAccess(user, 'Beranda') ? <FinanceOverviewPage user={user} /> : <AccessDenied section="Finance Dashboard" />
              case 'Finance Overview': return clientCanAccess(user, 'Beranda') ? <FinanceOverviewPage user={user} /> : <AccessDenied section="Finance Overview" />
              case 'Beranda': return clientCanAccess(user, 'Beranda') ? <FinanceOverviewPage user={user} /> : <AccessDenied section="Beranda" />
              case 'Kas & Bank': return clientCanAccess(user, 'Beranda') ? <CashBankPage /> : <AccessDenied section="Kas & Bank" />
              case 'Cash & Bank': return clientCanAccess(user, 'Beranda') ? <CashBankPage /> : <AccessDenied section="Cash & Bank" />
              case 'Akun Perkiraan': return clientCanAccess(user, 'Beranda') ? <AkunPerkiraanPage /> : <AccessDenied section="Akun Perkiraan" />
              case 'Chart of Accounts': return clientCanAccess(user, 'Beranda') ? <AkunPerkiraanPage /> : <AccessDenied section="Chart of Accounts" />

              case 'Penjualan': return clientCanAccess(user, 'Beranda') ? <FakturPenjualanPage /> : <AccessDenied section="Penjualan" />
              case 'Sales': return clientCanAccess(user, 'Beranda') ? <FakturPenjualanPage /> : <AccessDenied section="Sales" />
              case 'Faktur Penjualan': return clientCanAccess(user, 'Beranda') ? <FakturPenjualanPage /> : <AccessDenied section="Faktur Penjualan" />
              case 'Sales Invoice': return clientCanAccess(user, 'Beranda') ? <FakturPenjualanPage /> : <AccessDenied section="Sales Invoice" />
              case 'Pelanggan': return clientCanAccess(user, 'Beranda') ? <PelangganPage /> : <AccessDenied section="Pelanggan" />
              case 'Customers': return clientCanAccess(user, 'Beranda') ? <PelangganPage /> : <AccessDenied section="Customers" />
              case 'Piutang Usaha': return clientCanAccess(user, 'Beranda') ? <FakturPenjualanPage outstandingOnly /> : <AccessDenied section="Piutang Usaha" />

              case 'Pembelian': return clientCanAccess(user, 'Beranda') ? <FakturPembelianPage /> : <AccessDenied section="Pembelian" />
              case 'Purchases': return clientCanAccess(user, 'Beranda') ? <FakturPembelianPage /> : <AccessDenied section="Purchases" />
              case 'Faktur Pembelian': return clientCanAccess(user, 'Beranda') ? <FakturPembelianPage /> : <AccessDenied section="Faktur Pembelian" />
              case 'Purchase Invoice': return clientCanAccess(user, 'Beranda') ? <FakturPembelianPage /> : <AccessDenied section="Purchase Invoice" />
              case 'Pemasok': return clientCanAccess(user, 'Beranda') ? <PemasokPage /> : <AccessDenied section="Pemasok" />
              case 'Suppliers': return clientCanAccess(user, 'Beranda') ? <PemasokPage /> : <AccessDenied section="Suppliers" />
              case 'Utang Usaha': return clientCanAccess(user, 'Beranda') ? <FakturPembelianPage outstandingOnly /> : <AccessDenied section="Utang Usaha" />

              case 'Barang & Jasa': return clientCanAccess(user, 'Beranda') ? <BarangJasaPage /> : <AccessDenied section="Barang & Jasa" />
              case 'Products & Services': return clientCanAccess(user, 'Beranda') ? <BarangJasaPage /> : <AccessDenied section="Products & Services" />

              case 'Pengeluaran': return clientCanAccess(user, 'Beranda') ? <ExpensesPage /> : <AccessDenied section="Pengeluaran" />
              case 'Pengeluaran Operasional': return clientCanAccess(user, 'Beranda') ? <ExpensesPage /> : <AccessDenied section="Pengeluaran Operasional" />
              case 'Expenses': return clientCanAccess(user, 'Beranda') ? <ExpensesPage /> : <AccessDenied section="Expenses" />
              case 'Reimbursement': return clientCanAccess(user, 'Beranda') ? <ReimbursementPage user={user} /> : <AccessDenied section="Reimbursement" />
              case 'Laporan': return clientCanAccess(user, 'Beranda') ? <ReportsPage /> : <AccessDenied section="Laporan" />
              case 'Laporan Keuangan': return clientCanAccess(user, 'Beranda') ? <ReportsPage /> : <AccessDenied section="Laporan Keuangan" />
              case 'Reports': return clientCanAccess(user, 'Beranda') ? <ReportsPage /> : <AccessDenied section="Reports" />
              case 'Anggaran': return clientCanAccess(user, 'Beranda') ? <AnggaranPage /> : <AccessDenied section="Anggaran" />
              case 'Budget': return clientCanAccess(user, 'Beranda') ? <AnggaranPage /> : <AccessDenied section="Budget" />
              case 'Jurnal Umum': return clientCanAccess(user, 'Beranda') ? <JurnalPage /> : <AccessDenied section="Jurnal Umum" />
              case 'Journal': return clientCanAccess(user, 'Beranda') ? <JurnalPage /> : <AccessDenied section="Journal" />
              case 'HR Overview': return clientCanAccess(user, 'HR Overview') ? <HROverviewPage /> : <AccessDenied section="HR Overview" />
              case 'Employees': return clientCanAccess(user, 'HR Overview') ? <EmployeesPage /> : <AccessDenied section="Employees" />
              case 'Leave & Rekap Absensi':
              case 'Attendance & Leave': return clientCanAccess(user, 'HR Overview') ? <AttendancePage /> : <AccessDenied section="Leave & Rekap Absensi" />
              case 'Payroll': return clientCanAccess(user, 'HR Overview') ? <PayrollPage /> : <AccessDenied section="Payroll" />

              // CRM Routes
              case 'CRM Overview': return clientCanAccess(user, 'CRM Overview') ? <CrmOverviewPage /> : <AccessDenied section="CRM Overview" />
              case 'Leads': return clientCanAccess(user, 'CRM Overview') ? <CrmLeadsPage /> : <AccessDenied section="Leads" />
              case 'Clients': return clientCanAccess(user, 'CRM Overview') ? <CrmClientsPage /> : <AccessDenied section="Clients" />
              case 'Pipeline': return clientCanAccess(user, 'CRM Overview') ? <CrmPipelinePage /> : <AccessDenied section="Pipeline" />

              case 'Roles & Permissions': return clientCanAccess(user, 'Roles & Permissions') ? <RolesPermissionsPage /> : <AccessDenied section="Roles & Permissions" />
              case 'User Management': return clientCanAccess(user, 'User Management') ? <UsersPage /> : <AccessDenied section="User Management" />
              case 'Activity Log': return clientCanAccess(user, 'Activity Log') ? <ActivityLogPage /> : <AccessDenied section="Activity Log" />
              case 'Account Settings': return (
                <div className="relative min-h-[85vh] w-full">
                  {/* Background Bubbles */}
                  {getAvatarSrc(user?.avatar) && (
                    <div className="absolute inset-0 pointer-events-none overflow-hidden">
                      <img src={getAvatarSrc(user?.avatar)} className="bg-bubble" style={{ width: '250px', height: '250px', top: '2%', left: '5%', animationDelay: '0s' }} alt="" />
                      <img src={getAvatarSrc(user?.avatar)} className="bg-bubble" style={{ width: '350px', height: '350px', top: '15%', right: '-2%', animationDelay: '-3s' }} alt="" />
                      <img src={getAvatarSrc(user?.avatar)} className="bg-bubble" style={{ width: '180px', height: '180px', top: '35%', left: '15%', animationDelay: '-7s' }} alt="" />
                      <img src={getAvatarSrc(user?.avatar)} className="bg-bubble" style={{ width: '280px', height: '280px', top: '55%', right: '10%', animationDelay: '-12s' }} alt="" />
                      <img src={getAvatarSrc(user?.avatar)} className="bg-bubble" style={{ width: '150px', height: '150px', top: '70%', left: '35%', animationDelay: '-5s' }} alt="" />
                      <img src={getAvatarSrc(user?.avatar)} className="bg-bubble" style={{ width: '220px', height: '220px', top: '85%', right: '25%', animationDelay: '-9s' }} alt="" />
                      <img src={getAvatarSrc(user?.avatar)} className="bg-bubble" style={{ width: '120px', height: '120px', top: '25%', left: '45%', animationDelay: '-1s' }} alt="" />
                    </div>
                  )}

                  <div className="mx-auto max-w-4xl pt-4 relative z-10">
                    <div className="mb-6 flex items-center gap-2 text-xs text-muted-foreground">
                      <span>{t('Workspace')}</span><span>/</span><span className="text-foreground">{t('Account Settings')}</span>
                    </div>
                    <AccountSettings user={user} />
                  </div>
                </div>
              )
              case 'Meetings': return clientCanAccess(user, 'Meetings') ? <MeetingsPage slug={slug} /> : <AccessDenied section="Meetings" />
              case 'Slip Gaji': return clientCanAccess(user, 'Slip Gaji') ? <PayslipPage user={user} /> : <AccessDenied section="Slip Gaji" />
              case 'Smart Attendance': return clientCanAccess(user, 'Smart Attendance') ? <SmartAttendancePage /> : <AccessDenied section="Smart Attendance" />
              case 'Attendance Monitoring': return clientCanAccess(user, 'Attendance Monitoring') ? <SmartAttendanceAdmin initialTab="overview" standalone /> : <AccessDenied section="Attendance Monitoring" />
              case 'Attendance Settings': return clientCanAccess(user, 'Attendance Settings') ? <SmartAttendanceAdmin initialTab="settings" standalone /> : <AccessDenied section="Attendance Settings" />
              default: return clientCanAccess(user, 'Dashboard') ? <MainDashboard user={user} /> : <AccessDenied section="Dashboard" />
            }
          })()}
        </div>
        <footer className="relative z-10 mt-auto border-t border-border/40 bg-background/50 backdrop-blur-xs px-6 py-3 text-xs text-muted-foreground flex items-center justify-between shrink-0">
          <span>
            © 2026 <span className="font-semibold text-foreground/80">PT HAI MOTION KREATIF</span> All rights reserved.
          </span>
        </footer>
      </main>
    </div>
    <ImportFinanceModal open={importFinanceOpen} onOpenChange={setImportFinanceOpen} />
    {command && <div className="fixed inset-0 z-[90] flex items-start justify-center bg-foreground/20 px-4 pt-[15vh]" onClick={() => setCommand(false)}>
      <div className="w-full max-w-xl rounded-2xl border border-border bg-popover p-2 shadow-2xl" onClick={e => e.stopPropagation()}>
        <div className="flex items-center gap-3 border-b border-border px-3 py-3">
          <Search className="size-4 text-muted-foreground" />
          <input
            autoFocus
            placeholder="Search pages, apps, settings..."
            className="flex-1 bg-transparent text-sm outline-none"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
          <kbd className="text-xs text-muted-foreground">ESC</kbd>
        </div>
        <div className="flex flex-col gap-1 p-2 max-h-[60vh] overflow-y-auto custom-scrollbar">
          {searchResults.length > 0 ? (
            searchResults.map((item) => (
              <button
                key={item.label}
                onClick={() => { handleNavigate(item.label); setCommand(false); }}
                className="flex items-center gap-3 rounded-lg px-3 py-3 text-sm hover:bg-muted"
              >
                <item.icon className="size-4" />
                Go to {item.label}
              </button>
            ))
          ) : (
            <div className="py-6 text-center text-sm text-muted-foreground">
              No results found for "{searchQuery}"
            </div>
          )}
        </div>
      </div>
    </div>}

    {customizerOpen && (
      <div className="fixed inset-0 z-[90] flex justify-end bg-transparent" onClick={() => setCustomizerOpen(false)}>
        <div className="w-[360px] bg-background border-l border-border p-6 shadow-2xl h-screen overflow-y-auto" onClick={e => e.stopPropagation()}>
          <div className="flex items-start justify-between">
            <div>
              <h2 className="text-lg font-semibold tracking-tight">Preferences</h2>
              <p className="text-xs text-muted-foreground">Customize your dashboard layout preferences.</p>
            </div>
            <button onClick={() => setCustomizerOpen(false)} className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"><X className="size-4" /></button>
          </div>
          <div className="mt-8 space-y-8">
            <div>
              <h3 className="text-sm font-medium mb-3">Theme</h3>
              <div className="grid grid-cols-3 gap-2">
                {['light', 'dark', 'system', 'hacker', 'cewek'].map(t => (
                  <button key={t} onClick={() => handlePrefChange('theme_mode', t, setThemeMode)} className={`flex items-center justify-center rounded-md border py-2 text-xs font-medium capitalize transition-colors ${themeMode === t ? 'border-primary bg-primary/10 text-primary' : 'border-border hover:bg-muted hover:border-primary/50'}`}>{t}</button>
                ))}
              </div>
            </div>
            <div>
              <h3 className="text-sm font-medium mb-3">Typography</h3>
              <div className="grid grid-cols-2 gap-2">
                {['Inter', 'Roboto', 'Outfit', 'Playfair', 'Fira Code', 'Oswald'].map(font => (
                  <button key={font} onClick={() => handlePrefChange('font_family', font, setActiveFont)} className={`flex items-center justify-center rounded-md border py-2 text-xs font-medium transition-colors ${activeFont === font ? 'border-primary bg-primary/10 text-primary' : 'border-border hover:bg-muted hover:border-primary/50'}`} style={{ fontFamily: `var(--font-${font.toLowerCase().replace(' ', '-')})` }}>
                    {font}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <h3 className="text-sm font-medium mb-3">Sidebar</h3>
              <div className="grid grid-cols-2 gap-2">
                {['sidebar', 'floating', 'icon', 'offcanvas'].map(s => (
                  <button key={s} onClick={() => handlePrefChange('sidebar_style', s, setSidebarStyle)} className={`flex items-center justify-center rounded-md border py-2 text-xs font-medium capitalize transition-colors ${sidebarStyle === s ? 'border-primary bg-primary/10 text-primary' : 'border-border hover:bg-muted hover:border-primary/50'}`}>{s}</button>
                ))}
              </div>
            </div>
            <div>
              <h3 className="text-sm font-medium mb-3">Header</h3>
              <div className="grid grid-cols-3 gap-2">
                {['sticky', 'scroll', 'inset'].map(h => (
                  <button key={h} onClick={() => handlePrefChange('header_style', h, setHeaderStyle)} className={`flex items-center justify-center rounded-md border py-2 text-xs font-medium capitalize transition-colors ${headerStyle === h ? 'border-primary bg-primary/10 text-primary' : 'border-border hover:bg-muted hover:border-primary/50'}`}>{h}</button>
                ))}
              </div>
            </div>
            <div>
              <h3 className="text-sm font-medium mb-3">Content Width</h3>
              <div className="grid grid-cols-2 gap-2">
                {['centered', 'full'].map(w => (
                  <button key={w} onClick={() => handlePrefChange('content_width', w, setContentWidth)} className={`flex items-center justify-center rounded-md border py-2 text-xs font-medium capitalize transition-colors ${contentWidth === w ? 'border-primary bg-primary/10 text-primary' : 'border-border hover:bg-muted hover:border-primary/50'}`}>{w}</button>
                ))}
              </div>
            </div>
            <hr className="border-border" />
            <div>
              <h3 className="text-sm font-medium mb-3">Timezone</h3>
              <select
                value={timezone}
                onChange={e => {
                  const tz = e.target.value
                  setTimezone(tz)
                  localStorage.setItem('pref_timezone', tz)
                  try { updatePreference.mutate({ timezone: tz }) } catch (_) {}
                }}
                className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
              >
                {[
                  'Asia/Jakarta', 'Asia/Makassar', 'Asia/Jayapura',
                  'Asia/Singapore', 'Asia/Tokyo', 'Asia/Seoul',
                  'Asia/Shanghai', 'Asia/Kolkata', 'Asia/Dubai',
                  'Europe/London', 'Europe/Paris', 'Europe/Berlin',
                  'America/New_York', 'America/Chicago', 'America/Denver', 'America/Los_Angeles',
                  'America/Sao_Paulo', 'Africa/Cairo', 'Pacific/Auckland', 'Australia/Sydney',
                ].map(tz => (
                  <option key={tz} value={tz}>{tz.replace(/_/g, ' ')}</option>
                ))}
              </select>
            </div>
            <div>
              <h3 className="text-sm font-medium mb-3">Color Preset</h3>
              <div className="grid grid-cols-3 gap-2">
                {Object.keys(colorPresets).map(color => (
                  <button key={color} onClick={() => handlePrefChange('theme_color', color, setActiveColor)} className={`flex items-center justify-center rounded-md border py-2 text-xs font-medium transition-colors ${activeColor === color ? 'border-primary bg-primary/10 text-primary' : 'border-border hover:bg-muted hover:border-primary/50'}`}>
                    <span className="mr-2 flex size-3 items-center justify-center rounded-full" style={{ backgroundColor: colorPresets[color] }} />{color}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <h3 className="text-sm font-medium mb-3">Radius</h3>
              <div className="grid grid-cols-5 gap-2">
                {['0', '0.3', '0.5', '0.75', '1.0'].map(rad => (
                  <button key={rad} onClick={() => handlePrefChange('theme_radius', rad, setActiveRadius)} className={`flex items-center justify-center rounded-md border py-2 text-xs font-medium transition-colors ${activeRadius === rad ? 'border-primary bg-primary/10 text-primary' : 'border-border hover:bg-muted hover:border-primary/50'}`}>{rad}</button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    )}
  </div>
  </CallProvider>
}

export default function HaiMotionDashboardWithNotifications(props: { initialSection?: string, user?: any, slug?: string[] }) {
  return (
    <NotificationProvider userId={props.user?.id}>
      <CalendarAlarmWatcher userId={props.user?.id} />
      <HaiMotionDashboard {...props} />
    </NotificationProvider>
  )
}

