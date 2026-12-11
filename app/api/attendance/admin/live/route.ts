import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth/authorization';
import { handleAttendanceApiError, requireAnyPermission } from '@/lib/attendance/api-helpers';
import { getAdminLiveMonitoring } from '@/lib/attendance/admin-service';

export async function GET(req: NextRequest) {
  try {
    const user = await requireAuth();
    requireAnyPermission(user, ['attendance.admin.view', 'hr.view']);
    const { searchParams } = new URL(req.url);
    const limit = Number(searchParams.get('limit') || 25);
    const items = await getAdminLiveMonitoring(Number(user.id), limit);
    return NextResponse.json({ items, serverTime: new Date().toISOString() });
  } catch (err) {
    return handleAttendanceApiError(err);
  }
}
