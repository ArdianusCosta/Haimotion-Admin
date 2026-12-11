import { NextRequest, NextResponse } from 'next/server';
import { requireAuth, requirePermission } from '@/lib/auth/authorization';
import { handleAttendanceApiError } from '@/lib/attendance/api-helpers';
import {
  getAdminEventReviewDetail,
  reviewAttendanceEvent,
} from '@/lib/attendance/admin-service';
import { extractTrustedClientIp } from '@/lib/attendance/security';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const user = await requireAuth();
    requirePermission(user, 'hr.view');
    const { id } = await context.params;
    const eventId = Number(id);
    const detail = await getAdminEventReviewDetail(eventId, Number(user.id));
    if (!detail) {
      return NextResponse.json({ error: 'Attendance event not found' }, { status: 404 });
    }
    return NextResponse.json(detail);
  } catch (err) {
    return handleAttendanceApiError(err);
  }
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const user = await requireAuth();
    requirePermission(user, 'hr.update');
    const { id } = await context.params;
    const eventId = Number(id);
    const body = await req.json();
    const decision = body?.decision === 'Approved' ? 'Approved' : body?.decision === 'Rejected' ? 'Rejected' : null;
    if (!decision) {
      return NextResponse.json({ error: 'Invalid review decision' }, { status: 400 });
    }

    const updated = await reviewAttendanceEvent({
      eventId,
      reviewerUserId: Number(user.id),
      decision,
      notes: typeof body?.notes === 'string' ? body.notes : undefined,
      ipAddress: extractTrustedClientIp(req),
    });

    return NextResponse.json({ event: updated });
  } catch (err) {
    return handleAttendanceApiError(err);
  }
}
