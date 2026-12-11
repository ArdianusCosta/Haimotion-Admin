import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth/authorization';
import { handleAttendanceApiError, requireAnyPermission } from '@/lib/attendance/api-helpers';
import { getAdminAttendanceRecords } from '@/lib/attendance/admin-service';

export async function GET(req: NextRequest) {
  try {
    const user = await requireAuth();
    requireAnyPermission(user, ['attendance.admin.view', 'hr.view']);
    const { searchParams } = new URL(req.url);

    const data = await getAdminAttendanceRecords({
      viewerUserId: Number(user.id),
      search: searchParams.get('search') || undefined,
      department: searchParams.get('department') || undefined,
      eventType: searchParams.get('eventType') || undefined,
      verificationStatus: searchParams.get('verificationStatus') || undefined,
      dateFrom: searchParams.get('dateFrom') || undefined,
      dateTo: searchParams.get('dateTo') || undefined,
      page: Number(searchParams.get('page') || 1),
      pageSize: Number(searchParams.get('pageSize') || 20),
    });

    return NextResponse.json(data);
  } catch (err) {
    return handleAttendanceApiError(err);
  }
}
