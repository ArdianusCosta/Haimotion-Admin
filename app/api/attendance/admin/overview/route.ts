import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth/authorization';
import { handleAttendanceApiError, requireAnyPermission } from '@/lib/attendance/api-helpers';
import { getAdminAttendanceOverview } from '@/lib/attendance/admin-service';

export async function GET() {
  try {
    const user = await requireAuth();
    requireAnyPermission(user, ['attendance.admin.view', 'hr.view']);
    const data = await getAdminAttendanceOverview();
    return NextResponse.json(data);
  } catch (err) {
    return handleAttendanceApiError(err);
  }
}
