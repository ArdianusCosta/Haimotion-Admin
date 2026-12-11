import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth/authorization';
import { handleAttendanceApiError, parsePlatform, requireAnyPermission } from '@/lib/attendance/api-helpers';
import { extractTrustedClientIp } from '@/lib/attendance/security';
import { submitAttendanceEvent } from '@/lib/attendance/service';

export async function POST(req: NextRequest) {
  try {
    const user = await requireAuth();
    requireAnyPermission(user, ['attendance.checkin', 'attendance.view', 'hr.create']);
    const form = await req.formData();
    const photo = form.get('photo');
    if (!(photo instanceof File)) {
      throw new Error('INVALID_IMAGE: Live selfie photo is required.');
    }

    const imageBuffer = Buffer.from(await photo.arrayBuffer());
    const result = await submitAttendanceEvent({
      user: { id: Number(user.id), email: user.email },
      eventType: 'CHECK_OUT',
      idempotencyKey: String(form.get('idempotencyKey') || ''),
      gps: {
        latitude: Number(form.get('latitude')),
        longitude: Number(form.get('longitude')),
        accuracyMeters: Number(form.get('accuracyMeters')),
        locationTimestamp: String(form.get('locationTimestamp') || new Date().toISOString()),
        isMockLocation: String(form.get('isMockLocation') || 'false') === 'true',
      },
      device: {
        platform: parsePlatform(form.get('platform')),
        deviceId: form.get('deviceId') ? String(form.get('deviceId')) : undefined,
        deviceModel: form.get('deviceModel') ? String(form.get('deviceModel')) : undefined,
        osVersion: form.get('osVersion') ? String(form.get('osVersion')) : undefined,
        appVersion: form.get('appVersion') ? String(form.get('appVersion')) : undefined,
      },
      imageBuffer,
      mimeType: photo.type || 'image/jpeg',
      ipAddress: extractTrustedClientIp(req),
      userAgent: req.headers.get('user-agent') || '',
    });

    return NextResponse.json(result, { status: result.deduplicated ? 200 : 201 });
  } catch (err) {
    return handleAttendanceApiError(err);
  }
}
