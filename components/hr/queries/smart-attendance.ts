import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

export const smartAttendanceKeys = {
  all: ['smart-attendance'] as const,
  status: () => [...smartAttendanceKeys.all, 'status'] as const,
  history: (page: number, pageSize: number) =>
    [...smartAttendanceKeys.all, 'history', { page, pageSize }] as const,
  adminOverview: () => [...smartAttendanceKeys.all, 'admin', 'overview'] as const,
  adminLive: (limit: number) => [...smartAttendanceKeys.all, 'admin', 'live', limit] as const,
  adminRecords: (filters: Record<string, unknown>) =>
    [...smartAttendanceKeys.all, 'admin', 'records', filters] as const,
  adminReviewDetail: (id: number | null) =>
    [...smartAttendanceKeys.all, 'admin', 'review', id] as const,
  adminSettings: () => [...smartAttendanceKeys.all, 'admin', 'settings'] as const,
};

async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data?.error || `Request failed (${res.status})`) as Error & {
      code?: string;
      status?: number;
    };
    err.code = data?.code;
    err.status = res.status;
    throw err;
  }
  return data as T;
}

export function useSmartAttendanceStatus() {
  return useQuery({
    queryKey: smartAttendanceKeys.status(),
    queryFn: () => fetchJson<any>('/api/attendance/status'),
    staleTime: 15_000,
    retry: 1,
  });
}

export function useSmartAttendanceHistory(page = 1, pageSize = 10) {
  return useQuery({
    queryKey: smartAttendanceKeys.history(page, pageSize),
    queryFn: () =>
      fetchJson<any>(`/api/attendance/history?page=${page}&pageSize=${pageSize}`),
    staleTime: 30_000,
  });
}

export function useRegisterFaceProfile() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (formData: FormData) =>
      fetchJson<any>('/api/attendance/face/register', {
        method: 'POST',
        body: formData,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: smartAttendanceKeys.status() });
    },
  });
}

export function useSubmitSmartAttendance(type: 'CHECK_IN' | 'CHECK_OUT') {
  const queryClient = useQueryClient();
  const endpoint =
    type === 'CHECK_IN' ? '/api/attendance/check-in' : '/api/attendance/check-out';
  return useMutation({
    mutationFn: (formData: FormData) =>
      fetchJson<any>(endpoint, {
        method: 'POST',
        body: formData,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: smartAttendanceKeys.status() });
      queryClient.invalidateQueries({ queryKey: [...smartAttendanceKeys.all, 'history'] });
      queryClient.invalidateQueries({ queryKey: [...smartAttendanceKeys.all, 'admin'] });
      queryClient.invalidateQueries({ queryKey: ['hr-attendances'] });
    },
  });
}

// ============ ADMIN HOOKS ============

export function useAdminAttendanceOverview() {
  return useQuery({
    queryKey: smartAttendanceKeys.adminOverview(),
    queryFn: () => fetchJson<any>('/api/attendance/admin/overview'),
    refetchInterval: 45_000, // 45s overview refresh
  });
}

export function useAdminLiveMonitoring(limit = 25) {
  return useQuery({
    queryKey: smartAttendanceKeys.adminLive(limit),
    queryFn: () => fetchJson<any>(`/api/attendance/admin/live?limit=${limit}`),
    refetchInterval: 20_000, // 20s live monitoring polling
  });
}

export function useAdminAttendanceRecords(filters: {
  search?: string;
  department?: string;
  eventType?: string;
  verificationStatus?: string;
  dateFrom?: string;
  dateTo?: string;
  page?: number;
  pageSize?: number;
}) {
  const params = new URLSearchParams();
  Object.entries(filters).forEach(([k, v]) => {
    if (v !== undefined && v !== '' && v !== 'ALL') {
      params.set(k, String(v));
    }
  });
  return useQuery({
    queryKey: smartAttendanceKeys.adminRecords(filters),
    queryFn: () => fetchJson<any>(`/api/attendance/admin/records?${params.toString()}`),
  });
}

export function useAdminReviewDetail(eventId: number | null) {
  return useQuery({
    queryKey: smartAttendanceKeys.adminReviewDetail(eventId),
    queryFn: () => fetchJson<any>(`/api/attendance/admin/review/${eventId}`),
    enabled: Boolean(eventId),
  });
}

export function useReviewAttendanceEvent() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      eventId,
      decision,
      notes,
    }: {
      eventId: number;
      decision: 'Approved' | 'Rejected';
      notes?: string;
    }) =>
      fetchJson<any>(`/api/attendance/admin/review/${eventId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ decision, notes }),
      }),
    onSuccess: (_data, vars) => {
      queryClient.invalidateQueries({ queryKey: [...smartAttendanceKeys.all, 'admin'] });
      queryClient.invalidateQueries({
        queryKey: smartAttendanceKeys.adminReviewDetail(vars.eventId),
      });
    },
  });
}

export function useAdminAttendanceSettings() {
  return useQuery({
    queryKey: smartAttendanceKeys.adminSettings(),
    queryFn: () => fetchJson<any>('/api/attendance/admin/settings'),
  });
}

export function useUpdateAdminPolicySettings() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: Record<string, unknown>) =>
      fetchJson<any>('/api/attendance/admin/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: smartAttendanceKeys.adminSettings() });
      queryClient.invalidateQueries({ queryKey: smartAttendanceKeys.status() });
    },
  });
}

export function useUpsertOfficeLocation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: Record<string, unknown>) =>
      fetchJson<any>('/api/attendance/admin/locations', {
        method: payload.id ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: smartAttendanceKeys.adminSettings() });
      queryClient.invalidateQueries({ queryKey: smartAttendanceKeys.status() });
    },
  });
}

export function useDeleteOfficeLocation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) =>
      fetchJson<any>(`/api/attendance/admin/locations?id=${id}`, {
        method: 'DELETE',
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: smartAttendanceKeys.adminSettings() });
      queryClient.invalidateQueries({ queryKey: smartAttendanceKeys.status() });
    },
  });
}
