import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth/authorization';
import { handleAttendanceApiError, requireAnyPermission } from '@/lib/attendance/api-helpers';
import {
  getAdminSettingsAndLocations,
  updateAdminPolicySettings,
} from '@/lib/attendance/admin-service';

export async function GET() {
  try {
    const user = await requireAuth();
    requireAnyPermission(user, ['attendance.admin.settings', 'attendance.admin.view', 'hr.view']);
    const data = await getAdminSettingsAndLocations();
    return NextResponse.json(data);
  } catch (err) {
    return handleAttendanceApiError(err);
  }
}

export async function PUT(req: NextRequest) {
  try {
    const user = await requireAuth();
    requireAnyPermission(user, ['attendance.admin.settings', 'settings.update']);
    const body = await req.json();

    const allowed: Record<string, any> = {};
    const boolFields = [
      'require_liveness',
      'require_face_match',
      'block_mock_location',
      'allow_review_on_soft_fail',
    ];
    for (const f of boolFields) {
      if (typeof body?.[f] === 'boolean') allowed[f] = body[f];
    }
    const numFields = [
      'face_match_threshold',
      'liveness_threshold',
      'evidence_retention_days',
      'late_grace_minutes',
    ];
    for (const f of numFields) {
      if (typeof body?.[f] === 'number' && Number.isFinite(body[f])) allowed[f] = body[f];
    }
    if (typeof body?.work_start_time === 'string') allowed.work_start_time = body.work_start_time.slice(0, 10);
    if (typeof body?.work_end_time === 'string') allowed.work_end_time = body.work_end_time.slice(0, 10);

    const updated = await updateAdminPolicySettings(Number(user.id), allowed);
    return NextResponse.json({ settings: updated });
  } catch (err) {
    return handleAttendanceApiError(err);
  }
}
