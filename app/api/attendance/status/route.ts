import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth/authorization';
import { handleAttendanceApiError, requireAnyPermission } from '@/lib/attendance/api-helpers';
import { getEmployeeAttendanceStatus } from '@/lib/attendance/service';

export async function GET() {
  try {
    const user = await requireAuth();
    requireAnyPermission(user, ['attendance.view', 'attendance.checkin', 'hr.view']);
    const data = await getEmployeeAttendanceStatus({ id: Number(user.id), email: user.email });
    return NextResponse.json(data);
  } catch (err) {
    return handleAttendanceApiError(err);
  }
}
