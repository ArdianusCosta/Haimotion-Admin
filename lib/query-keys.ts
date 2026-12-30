/**
 * Centralized TanStack Query Key Factory for HAISYS.
 * Every module must use these keys so cache invalidation and optimistic updates
 * stay consistent across components and hooks.
 */
export const queryKeys = {
  auth: {
    me: () => ['auth', 'me'] as const,
  },
  dashboard: {
    all: ['dashboard'] as const,
    summary: (filters?: Record<string, unknown>) => ['dashboard', 'summary', filters ?? {}] as const,
    kpi: (period?: string) => ['dashboard', 'kpi', period ?? 'default'] as const,
  },
  tasks: {
    all: ['tasksData'] as const,
    list: (filters?: Record<string, unknown>) => ['tasksData', 'list', filters ?? {}] as const,
    comments: (taskId: number | string) => ['task-comments', String(taskId)] as const,
    dependencies: (taskId: number | string) => ['task-dependencies', String(taskId)] as const,
  },
  kanban: {
    all: ['kanbanTasks'] as const,
    board: (projectId?: number | string | null) => ['kanbanTasks', projectId ?? 'all'] as const,
  },
  projects: {
    all: ['projects'] as const,
    detail: (id: number | string) => ['projects', String(id)] as const,
    milestones: (projectId: number | string) => ['projects', String(projectId), 'milestones'] as const,
  },
  crm: {
    all: ['crm'] as const,
    clients: (filters?: Record<string, unknown>) => ['crm', 'clients', filters ?? {}] as const,
    leads: (filters?: Record<string, unknown>) => ['crm', 'leads', filters ?? {}] as const,
    deals: (filters?: Record<string, unknown>) => ['crm', 'deals', filters ?? {}] as const,
    pipelines: () => ['crm', 'pipelines'] as const,
  },
  finance: {
    all: ['finance'] as const,
    overview: () => ['finance', 'overview'] as const,
    bankAccounts: () => ['finance', 'bankAccounts'] as const,
    transactions: (filters?: Record<string, unknown>) => ['finance', 'transactions', filters ?? {}] as const,
    expenses: (filters?: Record<string, unknown>) => ['finance', 'expenses', filters ?? {}] as const,
    invoices: (filters?: Record<string, unknown>) => ['finance', 'invoices', filters ?? {}] as const,
    contacts: (filters?: Record<string, unknown>) => ['finance', 'contacts', filters ?? {}] as const,
    productsServices: (filters?: Record<string, unknown>) => ['finance', 'productsServices', filters ?? {}] as const,
    chartOfAccounts: (filters?: Record<string, unknown>) => ['finance', 'chartOfAccounts', filters ?? {}] as const,
    budgets: (projectId?: number) => ['finance', 'budgets', projectId ?? 'all'] as const,
    journals: () => ['finance', 'journals'] as const,
    reports: (params: Record<string, unknown>) => ['finance', 'reports', params] as const,
    reimbursements: (filters?: Record<string, unknown>) => ['finance', 'reimbursements', filters ?? {}] as const,
  },
  hr: {
    all: ['hr'] as const,
    employees: (filters?: Record<string, unknown>) => ['hr', 'employees', filters ?? {}] as const,
    attendance: (filters?: Record<string, unknown>) => ['hr', 'attendance', filters ?? {}] as const,
    leaveRequests: (filters?: Record<string, unknown>) => ['hr', 'leaveRequests', filters ?? {}] as const,
    payroll: (period?: string) => ['hr', 'payroll', period ?? 'all'] as const,
    candidates: () => ['hr', 'candidates'] as const,
  },
  chat: {
    conversations: (userId?: number | string) => ['conversations', userId] as const,
    messages: (chatKey?: string | null) => ['messages', chatKey] as const,
    unreadCount: () => ['chat', 'unreadCount'] as const,
  },
  meetings: {
    all: ['meetings'] as const,
    detail: (code: string) => ['meetings', code] as const,
  },
  calendar: {
    all: ['calendar'] as const,
    events: (range?: Record<string, unknown>) => ['calendar', 'events', range ?? {}] as const,
  },
  fileManager: {
    folders: (userId?: number, parentId?: number | null, filter?: string | null, query?: string) =>
      ['file-manager-folders', userId, parentId ?? null, filter ?? null, query ?? ''] as const,
    files: (userId?: number, folderId?: number | null, query?: string, filter?: string | null) =>
      ['file-manager-files', userId, folderId ?? null, query ?? '', filter ?? null] as const,
    stats: (userId?: number) => ['file-manager-stats', userId] as const,
    prefs: (userId?: number) => ['file-manager-prefs', userId] as const,
  },
  users: {
    all: ['users'] as const,
    list: (filters?: Record<string, unknown>) => ['users', 'list', filters ?? {}] as const,
    preferences: () => ['user', 'preferences'] as const,
  },
  roles: {
    all: ['roles'] as const,
    permissions: () => ['permissions'] as const,
  },
  activityLog: {
    all: ['activity-logs'] as const,
  },
  notifications: {
    all: ['notifications'] as const,
    preferences: () => ['notifications', 'preferences'] as const,
  },
} as const
