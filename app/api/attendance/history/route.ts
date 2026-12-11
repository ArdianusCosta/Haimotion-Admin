import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth/authorization';
import { handleAttendanceApiError, requireAnyPermission } from '@/lib/attendance/api-helpers';
import { getEmployeeAttendanceHistory } from '@/lib/attendance/service';

export async function GET(req: NextRequest) {
  try {
    const user = await requireAuth();
    requireAnyPermission(user, ['attendance.view', 'attendance.checkin', 'hr.view']);
    const { searchParams } = new URL(req.url);
    const page = Number(searchParams.get('page') || 1);
    const pageSize = Number(searchParams.get('pageSize') || 20);
    const data = await getEmployeeAttendanceHistory(
      { id: Number(user.id), email: user.email },
      page,
      pageSize,
    );
    return NextResponse.json(data);
  } catch (err) {
    return handleAttendanceApiError(err);
  }
}
