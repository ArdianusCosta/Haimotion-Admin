import { AuthWrapper } from '@/components/auth-wrapper'
import { getUserSession } from '@/lib/auth/authorization'

export default async function Page({ params }: { params: Promise<{ slug?: string[] }> }) {
  const resolvedParams = await params
  // Convert slug back to section name (e.g., ['user-management'] -> 'User Management')
  const rawSlug = resolvedParams.slug?.[0] || ''
  const fullUser = await getUserSession()
  
  let initialSection = 'Dashboard'
  if (resolvedParams.slug && resolvedParams.slug.length > 0) {
    if (resolvedParams.slug[0].toLowerCase() === 'finance' && resolvedParams.slug.length > 1) {
      const fullSubRoute = resolvedParams.slug.slice(1).join('/').toLowerCase()
      const subRoute = resolvedParams.slug[1].toLowerCase()

      // Comprehensive mappings for all finance nested routes
      const financeRouteMap: Record<string, string> = {
        // Overview / Dashboard
        'overview': 'Beranda',
        'beranda': 'Beranda',
        'dashboard': 'Beranda',
        'home': 'Beranda',

        // Kas & Bank
        'cash-bank': 'Kas & Bank',
        'kas-bank': 'Kas & Bank',
        'cash': 'Kas & Bank',
        'kas': 'Kas & Bank',
        'bank': 'Kas & Bank',
        'cash-and-bank': 'Kas & Bank',

        // Akun Perkiraan / Chart of Accounts
        'chart-of-accounts': 'Chart of Accounts',
        'akun-perkiraan': 'Chart of Accounts',
        'coa': 'Chart of Accounts',
        'accounts': 'Chart of Accounts',

        // Penjualan / Sales
        'sales': 'Sales Invoice',
        'penjualan': 'Sales Invoice',
        'sales/faktur': 'Sales Invoice',
        'faktur-penjualan': 'Sales Invoice',
        'sales/invoice': 'Sales Invoice',
        'sales/invoices': 'Sales Invoice',
        'invoices': 'Sales Invoice',
        'sales/penawaran': 'Sales Invoice',
        'penawaran': 'Sales Invoice',
        'sales/quote': 'Sales Invoice',
        'sales/uang-muka': 'Sales Invoice',
        'uang-muka': 'Sales Invoice',
        'sales/penerimaan': 'Sales Invoice',
        'penerimaan-penjualan': 'Sales Invoice',
        'sales/pelanggan': 'Customers',
        'pelanggan': 'Customers',
        'sales/customers': 'Customers',
        'customers': 'Customers',
        'sales/piutang': 'Piutang Usaha',
        'piutang': 'Piutang Usaha',

        // Pembelian / Purchases
        'purchases': 'Purchase Invoice',
        'pembelian': 'Purchase Invoice',
        'purchases/faktur': 'Purchase Invoice',
        'faktur-pembelian': 'Purchase Invoice',
        'purchases/invoice': 'Purchase Invoice',
        'purchases/invoices': 'Purchase Invoice',
        'purchases/pesanan': 'Purchase Invoice',
        'pesanan': 'Purchase Invoice',
        'purchases/uang-muka': 'Purchase Invoice',
        'uang-muka-pembelian': 'Purchase Invoice',
        'purchases/pembayaran': 'Purchase Invoice',
        'pembayaran': 'Purchase Invoice',
        'purchases/pemasok': 'Suppliers',
        'pemasok': 'Suppliers',
        'purchases/suppliers': 'Suppliers',
        'suppliers': 'Suppliers',
        'purchases/utang': 'Utang Usaha',
        'utang': 'Utang Usaha',

        // Barang & Jasa / Products & Services
        'products-services': 'Products & Services',
        'barang-jasa': 'Products & Services',
        'products': 'Products & Services',
        'services': 'Products & Services',

        // Pengeluaran / Expenses & Reimbursement
        'expenses': 'Pengeluaran Operasional',
        'pengeluaran': 'Pengeluaran Operasional',
        'expenses/operasional': 'Pengeluaran Operasional',
        'pengeluaran-operasional': 'Pengeluaran Operasional',
        'operational-expenses': 'Pengeluaran Operasional',
        'expenses/faktur-pembelian': 'Purchase Invoice',
        'expenses/pemasok': 'Suppliers',
        'reimbursement': 'Reimbursement',
        'reimbursements': 'Reimbursement',

        // Laporan Keuangan
        'reports': 'Laporan Keuangan',
        'laporan': 'Laporan Keuangan',
        'general-ledger': 'Laporan Keuangan',
        'buku-besar': 'Laporan Keuangan',
        'ledger': 'Laporan Keuangan',

        // Anggaran & Jurnal Umum
        'anggaran': 'Anggaran',
        'budget': 'Anggaran',
        'jurnal': 'Jurnal Umum',
        'journal': 'Jurnal Umum',

        // Karyawan finance lama diarahkan ke modul HR
        'employees': 'Employees',
        'karyawan': 'Employees'
      }
      initialSection = financeRouteMap[fullSubRoute] || financeRouteMap[subRoute] || 'Beranda'
    } else if (resolvedParams.slug[0].toLowerCase() === 'hr' && resolvedParams.slug.length > 1) {
      const subRoute = resolvedParams.slug[1].toLowerCase()
      // Special mappings for hr nested routes
      const hrRouteMap: Record<string, string> = {
        'overview': 'HR Overview',
        'employees': 'Employees',
        'attendance': 'Leave & Rekap Absensi',
        'attendance-monitoring': 'Attendance Monitoring',
        'attendance-settings': 'Attendance Settings',
        'smart-attendance': 'Smart Attendance',
        'leave': 'Leave & Rekap Absensi',
        'leaves': 'Leave & Rekap Absensi',
        'payroll': 'Payroll',
        'recruitment': 'HR Overview'
      }
      initialSection = hrRouteMap[subRoute] || 'HR Overview'
    } else if (resolvedParams.slug[0].toLowerCase() === 'crm' && resolvedParams.slug.length > 1) {
      const subRoute = resolvedParams.slug[1].toLowerCase()
      const crmRouteMap: Record<string, string> = {
        'overview': 'CRM Overview',
        'leads': 'Leads',
        'clients': 'Clients',
        'pipeline': 'Pipeline',
        'follow-ups': 'CRM Overview',
        'activities': 'CRM Overview',
        'broadcast': 'CRM Overview'
      }
      initialSection = crmRouteMap[subRoute] || 'CRM Overview'
    } else {
      const rawSlug = resolvedParams.slug[0].toLowerCase()
      const topLevelRouteMap: Record<string, string> = {
        'dashboard': 'Dashboard',
        'messenger': 'Messenger',
        'chat': 'Messenger',
        'ai-assistant': 'AI Assistant',
        'project': 'Project',
        'projects': 'Project',
        'kanban': 'Kanban',
        'tasks': 'Tasks',
        'my-tasks': 'My Tasks',
        'mytasks': 'My Tasks',
        'calendar': 'Calendar',
        'meetings': 'Meetings',
        'slip-gaji': 'Slip Gaji',
        'payslip': 'Slip Gaji',
        'attendance-monitoring': 'Attendance Monitoring',
        'attendance-settings': 'Attendance Settings',
        'smart-attendance': 'Smart Attendance',
        'layouts': 'Layouts',
        'settings': 'Settings',
        'finance': 'Beranda',
        'cash-bank': 'Kas & Bank',
        'kas-bank': 'Kas & Bank',
        'chart-of-accounts': 'Akun Perkiraan',
        'akun-perkiraan': 'Akun Perkiraan',
        'hr': 'HR Overview',
        'crm': 'CRM Overview',
        'roles-permissions': 'Roles & Permissions',
        'user-management': 'User Management',
        'activity-log': 'Activity Log',
        'account-settings': 'Account Settings',
        'file-manager': 'File Manager'
      }
      initialSection = topLevelRouteMap[rawSlug] || 'Dashboard'
    }
  }

  return <AuthWrapper initialSection={initialSection} slug={resolvedParams.slug} serverUser={fullUser} />
}
