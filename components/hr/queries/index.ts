import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  getHrOverview,
  getEmployees,
  createEmployee,
  updateEmployee,
  deleteEmployee,
  importEmployees,
  getLeaves,
  updateLeaveStatus,
  createLeaveRequest,
  updateLeaveRequest,
  deleteLeaveRequest,
  getAttendances,
  createAttendance,
  updateAttendance,
  updateAttendanceApproval,
  deleteAttendance,
  importAttendances,
  getPayrolls,
  createPayroll,
  updatePayroll,
  deletePayroll,
  restorePayroll,
  importPayrolls,
  getCandidates,
  updateCandidateStatus,
  createCandidate,
  getAttendanceSummaries,
  createAttendanceSummary,
  updateAttendanceSummary,
  deleteAttendanceSummary,
  importAttendanceSummaries,
  generatePayrollsFromAttendance
} from '@/app/actions/hr';

// Employee Queries & Mutations
export function useEmployees(filters?: { search?: string; status?: string }) {
  return useQuery({
    queryKey: ['hr-employees', filters],
    queryFn: () => getEmployees(filters),
  });
}

export function useCreateEmployee() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: any) => createEmployee(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['hr-employees'] });
      queryClient.invalidateQueries({ queryKey: ['hr-overview'] });
    },
  });
}

export function useUpdateEmployee() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: number; data: any }) =>
      updateEmployee(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['hr-employees'] });
      queryClient.invalidateQueries({ queryKey: ['hr-overview'] });
    },
  });
}

export function useDeleteEmployee() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => deleteEmployee(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['hr-employees'] });
      queryClient.invalidateQueries({ queryKey: ['hr-overview'] });
    },
  });
}

export function useImportEmployees() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (rows: any[]) => importEmployees(rows),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['hr-employees'] });
      queryClient.invalidateQueries({ queryKey: ['hr-overview'] });
    },
  });
}

// Leaves Queries & Mutations
export function useLeaves() {
  return useQuery({
    queryKey: ['hr-leaves'],
    queryFn: () => getLeaves(),
  });
}

export function useCreateLeaveRequest() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: any) => createLeaveRequest(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['hr-leaves'] });
      queryClient.invalidateQueries({ queryKey: ['hr-overview'] });
    },
  });
}

export function useUpdateLeaveRequest() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: number; data: any }) => updateLeaveRequest(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['hr-leaves'] });
      queryClient.invalidateQueries({ queryKey: ['hr-overview'] });
    },
  });
}

export function useUpdateLeaveStatus() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, status }: { id: number; status: string }) =>
      updateLeaveStatus(id, status),
    onMutate: async ({ id, status }) => {
      await queryClient.cancelQueries({ queryKey: ['hr-leaves'] });
      const previousLeaves = queryClient.getQueryData(['hr-leaves']);
      queryClient.setQueryData(['hr-leaves'], (old: any[] = []) =>
        old.map((leave) =>
          leave.id === id ? { ...leave, status } : leave
        )
      );
      return { previousLeaves };
    },
    onError: (_err, _variables, context: any) => {
      if (context?.previousLeaves) {
        queryClient.setQueryData(['hr-leaves'], context.previousLeaves);
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['hr-leaves'] });
      queryClient.invalidateQueries({ queryKey: ['hr-overview'] });
    },
  });
}

export function useDeleteLeaveRequest() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => deleteLeaveRequest(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['hr-leaves'] });
      queryClient.invalidateQueries({ queryKey: ['hr-overview'] });
    },
  });
}

// Attendance Queries & Mutations
export function useAttendances(filters?: { period?: string; year?: number; month?: number; abnormalOnly?: boolean }) {
  return useQuery({
    queryKey: ['hr-attendances', filters],
    queryFn: () => getAttendances(filters),
  });
}

export function useCreateAttendance() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: any) => createAttendance(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['hr-attendances'] });
      queryClient.invalidateQueries({ queryKey: ['hr-overview'] });
    },
  });
}

export function useUpdateAttendance() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: number; data: any }) => updateAttendance(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['hr-attendances'] });
      queryClient.invalidateQueries({ queryKey: ['hr-overview'] });
    },
  });
}

export function useUpdateAttendanceApproval() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, approval_status }: { id: number; approval_status: string }) =>
      updateAttendanceApproval(id, approval_status),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['hr-attendances'] });
      queryClient.invalidateQueries({ queryKey: ['hr-overview'] });
    },
  });
}

export function useDeleteAttendance() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => deleteAttendance(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['hr-attendances'] });
      queryClient.invalidateQueries({ queryKey: ['hr-overview'] });
    },
  });
}

export function useImportAttendances() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: any) => importAttendances(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['hr-attendances'] });
      queryClient.invalidateQueries({ queryKey: ['hr-attendance-summaries'] });
      queryClient.invalidateQueries({ queryKey: ['hr-overview'] });
    },
  });
}

// Attendance Summary Queries & Mutations
export function useAttendanceSummaries(filters?: { period?: string; year?: number; month?: number }) {
  return useQuery({
    queryKey: ['hr-attendance-summaries', filters],
    queryFn: () => getAttendanceSummaries(filters),
  });
}

export function useCreateAttendanceSummary() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: any) => createAttendanceSummary(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['hr-attendance-summaries'] });
      queryClient.invalidateQueries({ queryKey: ['hr-overview'] });
    },
  });
}

export function useUpdateAttendanceSummary() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: number; data: any }) => updateAttendanceSummary(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['hr-attendance-summaries'] });
      queryClient.invalidateQueries({ queryKey: ['hr-overview'] });
    },
  });
}

export function useDeleteAttendanceSummary() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => deleteAttendanceSummary(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['hr-attendance-summaries'] });
      queryClient.invalidateQueries({ queryKey: ['hr-overview'] });
    },
  });
}

export function useImportAttendanceSummaries() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: any) => importAttendanceSummaries(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['hr-attendance-summaries'] });
      queryClient.invalidateQueries({ queryKey: ['hr-overview'] });
    },
  });
}

// Payroll Queries & Mutations
export function usePayrolls(filters?: { onlyDeleted?: boolean; period?: string }) {
  return useQuery({
    queryKey: ['hr-payrolls', filters],
    queryFn: () => getPayrolls(filters),
  });
}

export function useCreatePayroll() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: any) => createPayroll(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['hr-payrolls'] });
      queryClient.invalidateQueries({ queryKey: ['hr-overview'] });
      queryClient.invalidateQueries({ queryKey: ['finance'] });
    },
  });
}

export function useUpdatePayroll() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: any) => updatePayroll(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['hr-payrolls'] });
      queryClient.invalidateQueries({ queryKey: ['hr-overview'] });
      queryClient.invalidateQueries({ queryKey: ['finance'] });
    },
  });
}

export function useDeletePayroll() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => deletePayroll(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['hr-payrolls'] });
      queryClient.invalidateQueries({ queryKey: ['hr-overview'] });
      queryClient.invalidateQueries({ queryKey: ['finance'] });
    },
  });
}

export function useRestorePayroll() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => restorePayroll(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['hr-payrolls'] });
      queryClient.invalidateQueries({ queryKey: ['hr-overview'] });
      queryClient.invalidateQueries({ queryKey: ['finance'] });
    },
  });
}

export function useImportPayrolls() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (rows: any[]) => importPayrolls(rows),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['hr-payrolls'] });
      queryClient.invalidateQueries({ queryKey: ['hr-overview'] });
      queryClient.invalidateQueries({ queryKey: ['finance'] });
    },
  });
}

export function useGeneratePayrollsFromAttendance() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (period: string) => generatePayrollsFromAttendance(period),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['hr-payrolls'] });
      queryClient.invalidateQueries({ queryKey: ['hr-overview'] });
      queryClient.invalidateQueries({ queryKey: ['finance'] });
    },
  });
}

// ATS / Recruitment Queries & Mutations
export function useCandidates(filters?: { search?: string }) {
  return useQuery({
    queryKey: ['hr-candidates', filters],
    queryFn: () => getCandidates(filters),
  });
}

export function useUpdateCandidateStatus() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, status }: { id: number; status: string }) =>
      updateCandidateStatus(id, status),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['hr-candidates'] });
      queryClient.invalidateQueries({ queryKey: ['hr-overview'] });
    },
  });
}

export function useCreateCandidate() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: any) => createCandidate(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['hr-candidates'] });
      queryClient.invalidateQueries({ queryKey: ['hr-overview'] });
    },
  });
}

// Overview Queries
export function useHrOverview() {
  return useQuery({
    queryKey: ['hr-overview'],
    queryFn: () => getHrOverview(),
  });
}
