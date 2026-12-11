import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth/authorization';
import { handleAttendanceApiError, parsePlatform, requireAnyPermission } from '@/lib/attendance/api-helpers';
import { extractTrustedClientIp } from '@/lib/attendance/security';
import { submitAttendanceEvent } from '@/lib/attendance/service';

async function parseAttendanceForm(req: NextRequest) {
  const form = await req.formData();
  const photo = form.get('photo');
  if (!(photo instanceof File)) {
    throw new Error('INVALID_IMAGE: Live selfie photo is required.');
  }

  const buffer = Buffer.from(await photo.arrayBuffer());
  const idempotencyKey = String(form.get('idempotencyKey') || '');
  const latitude = Number(form.get('latitude'));
  const longitude = Number(form.get('longitude'));
  const accuracyMeters = Number(form.get('accuracyMeters'));
  const locationTimestamp = String(form.get('locationTimestamp') || new Date().toISOString());
  const isMockLocation = String(form.get('isMockLocation') || 'false') === 'true';

  const platform = parsePlatform(form.get('platform'));
  const deviceId = form.get('deviceId') ? String(form.get('deviceId')) : undefined;
  const deviceModel = form.get('deviceModel') ? String(form.get('deviceModel')) : undefined;
  const osVersion = form.get('osVersion') ? String(form.get('osVersion')) : undefined;
  const appVersion = form.get('appVersion') ? String(form.get('appVersion')) : undefined;

  return {
    imageBuffer: buffer,
    mimeType: photo.type || 'image/jpeg',
    idempotencyKey,
    gps: {
      latitude,
      longitude,
      accuracyMeters,
      locationTimestamp,
      isMockLocation,
    },
    device: {
      platform,
      deviceId,
      deviceModel,
      osVersion,
      appVersion,
    },
  };
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireAuth();
    requireAnyPermission(user, ['attendance.checkin', 'attendance.view', 'hr.create']);
    const parsed = await parseAttendanceForm(req);
    const ipAddress = extractTrustedClientIp(req);
    const userAgent = req.headers.get('user-agent') || '';

    const result = await submitAttendanceEvent({
      user: { id: Number(user.id), email: user.email },
      eventType: 'CHECK_IN',
      idempotencyKey: parsed.idempotencyKey,
      gps: parsed.gps,
      device: parsed.device,
      imageBuffer: parsed.imageBuffer,
      mimeType: parsed.mimeType,
      ipAddress,
      userAgent,
    });

    return NextResponse.json(result, { status: result.deduplicated ? 200 : 201 });
  } catch (err) {
    return handleAttendanceApiError(err);
  }
}
