import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth/authorization';
import { handleAttendanceApiError, parsePlatform, requireAnyPermission } from '@/lib/attendance/api-helpers';
import { extractTrustedClientIp } from '@/lib/attendance/security';
import { registerEmployeeFace } from '@/lib/attendance/service';

export async function POST(req: NextRequest) {
  try {
    const user = await requireAuth();
    requireAnyPermission(user, ['attendance.checkin', 'attendance.view', 'hr.create']);
    const form = await req.formData();
    const photo = form.get('photo');
    if (!(photo instanceof File)) {
      throw new Error('INVALID_IMAGE: Live face photo is required.');
    }

    const imageBuffer = Buffer.from(await photo.arrayBuffer());
    const consentAccepted = String(form.get('consentAccepted') || 'false') === 'true';
    const platform = parsePlatform(form.get('platform'));

    const profile = await registerEmployeeFace({
      user: { id: Number(user.id), email: user.email },
      imageBuffer,
      mimeType: photo.type || 'image/jpeg',
      platform,
      ipAddress: extractTrustedClientIp(req),
      consentAccepted,
    });

    return NextResponse.json({ profile }, { status: 201 });
  } catch (err) {
    return handleAttendanceApiError(err);
  }
}
