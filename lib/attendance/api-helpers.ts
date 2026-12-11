import { NextResponse } from 'next/server';
import { hasPermission } from '@/lib/auth/authorization';

export function requireAnyPermission(user: any, permissions: string[]) {
  if (permissions.some((p) => hasPermission(user, p))) return;
  throw new Error(`Forbidden: Missing one of permissions [${permissions.join(', ')}]`);
}

export function handleAttendanceApiError(err: any) {
  const msg = String(err?.message || 'Internal Server Error');

  if (msg.startsWith('Unauthorized') || msg.includes('Unauthorized')) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }
  if (msg.startsWith('FORBIDDEN:') || msg.includes('Forbidden')) {
    return NextResponse.json({ error: msg.replace(/^FORBIDDEN:\s*/, '') }, { status: 403 });
  }
  if (msg.startsWith('NOT_FOUND:')) {
    return NextResponse.json({ error: msg.replace(/^NOT_FOUND:\s*/, '') }, { status: 404 });
  }
  if (msg.startsWith('RATE_LIMITED:')) {
    return NextResponse.json({ error: msg.replace(/^RATE_LIMITED:\s*/, '') }, { status: 429 });
  }
  if (msg.startsWith('PROVIDER_UNAVAILABLE:')) {
    return NextResponse.json(
      {
        error: msg.replace(/^PROVIDER_UNAVAILABLE:\s*/, ''),
        code: 'PROVIDER_UNAVAILABLE',
      },
      { status: 503 },
    );
  }

  const clientErrorPrefixes = [
    'EMPLOYEE_NOT_LINKED:',
    'EMPLOYEE_INACTIVE:',
    'CONSENT_REQUIRED:',
    'INVALID_IMAGE:',
    'ENROLLMENT_FAILED:',
    'INVALID_IDEMPOTENCY_KEY:',
    'ALREADY_CHECKED_IN:',
    'CHECK_IN_REQUIRED:',
    'ALREADY_CHECKED_OUT:',
    'GEOFENCE_FAILED:',
    'FACE_NOT_REGISTERED:',
  ];

  for (const prefix of clientErrorPrefixes) {
    if (msg.startsWith(prefix)) {
      return NextResponse.json(
        { error: msg.slice(prefix.length).trim(), code: prefix.slice(0, -1) },
        { status: 400 },
      );
    }
  }

  console.error('[Attendance API Error]', err);
  return NextResponse.json({ error: 'An unexpected error occurred.' }, { status: 500 });
}

export function parsePlatform(val: unknown): 'WEB' | 'ANDROID' {
  return String(val || '').toUpperCase() === 'ANDROID' ? 'ANDROID' : 'WEB';
}
