import { useQuery } from '@tanstack/react-query'
import { ActivityLog } from '@/types/activity-log'
import { apiFetch } from '@/lib/api-client'
import { queryKeys } from '@/lib/query-keys'

export function useActivityLogs() {
  return useQuery<ActivityLog[]>({
    queryKey: queryKeys.activityLog.all,
    queryFn: () => apiFetch<ActivityLog[]>('/api/activity-log'),
  })
}
