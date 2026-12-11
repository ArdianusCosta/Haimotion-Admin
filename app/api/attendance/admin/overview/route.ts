import { NextResponse } from 'next/server';
import { requireAuth, requirePermission } from '@/lib/auth/authorization';
import { handleAttendanceApiError } from '@/lib/attendance/api-helpers';
import { getAdminAttendanceOverview } from '@/lib/attendance/admin-service';

export async function GET() {
  try {
    const user = await requireAuth();
    requirePermission(user, 'hr.view');
    const data = await getAdminAttendanceOverview();
    return NextResponse.json(data);
  } catch (err) {
    return handleAttendanceApiError(err);
  }
}
