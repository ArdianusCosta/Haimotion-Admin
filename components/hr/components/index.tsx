import { LeaveStatus, EmploymentStatus } from '../types';

export function HRPageHeader({ title, description, children }: { title: string, description: string, children?: React.ReactNode }) {
  return (
    <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 mb-6">
      <div className="min-w-0">
        <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
        <p className="text-sm text-muted-foreground mt-0.5">{description}</p>
      </div>
      {children && (
        <div className="flex flex-wrap md:flex-nowrap items-center gap-2 shrink-0">
          {children}
        </div>
      )}
    </div>
  );
}

export function EmployeeStatusBadge({ status }: { status: EmploymentStatus | string }) {
  let colorClass = 'bg-gray-100 text-gray-800 dark:bg-gray-800 dark:text-gray-300';
  if (status === 'Active') colorClass = 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30';
  else if (status === 'Resign') colorClass = 'bg-rose-500/15 text-rose-400 border border-rose-500/30';
  else if (status === 'Cut') colorClass = 'bg-amber-500/15 text-amber-400 border border-amber-500/30';
  else if (status === 'On Leave') colorClass = 'bg-yellow-500/15 text-yellow-400 border border-yellow-500/30';
  else if (status === 'Terminated') colorClass = 'bg-red-500/15 text-red-400 border border-red-500/30';

  return (
    <span className={`px-2 py-0.5 rounded-full text-[11px] font-medium whitespace-nowrap ${colorClass}`}>
      {status}
    </span>
  );
}

export function LeaveStatusBadge({ status }: { status: LeaveStatus }) {
  let colorClass = 'bg-gray-100 text-gray-800 dark:bg-gray-800 dark:text-gray-300';
  if (status === 'Approved') colorClass = 'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400';
  if (status === 'Pending') colorClass = 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-400';
  if (status === 'Rejected') colorClass = 'bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400';

  return (
    <span className={`px-2 py-1 rounded-full text-[10px] font-medium ${colorClass}`}>
      {status}
    </span>
  );
}
