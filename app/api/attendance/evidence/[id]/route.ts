import { NextRequest, NextResponse } from 'next/server';
import { Readable } from 'stream';
import prisma from '@/lib/prisma';
import { hasPermission, requireAuth } from '@/lib/auth/authorization';
import { handleAttendanceApiError } from '@/lib/attendance/api-helpers';
import {
  readPrivateEvidenceStream,
  verifySignedEvidenceToken,
} from '@/lib/attendance/evidence-storage';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const user = await requireAuth();
    const { id } = await context.params;
    const eventId = Number(id);
    if (!Number.isInteger(eventId) || eventId <= 0) {
      return NextResponse.json({ error: 'Invalid event ID' }, { status: 400 });
    }

    const { searchParams } = new URL(req.url);
    const variant = searchParams.get('variant') === 'original' ? 'original' : 'watermarked';
    const uid = Number(searchParams.get('uid'));
    const exp = Number(searchParams.get('exp'));
    const sig = searchParams.get('sig') || '';

    const userId = Number(user.id);
    if (uid !== userId || !verifySignedEvidenceToken(eventId, variant, uid, exp, sig)) {
      return NextResponse.json({ error: 'Invalid or expired evidence token' }, { status: 403 });
    }

    const event = await prisma.attendanceEvent.findUnique({
      where: { id: eventId },
      include: { evidence: true },
    });

    if (!event || !event.evidence || event.evidence.deleted_at) {
      return NextResponse.json({ error: 'Evidence not found' }, { status: 404 });
    }

    const isHrAdmin =
      hasPermission(user, 'attendance.admin.view') ||
      hasPermission(user, 'attendance.admin.review') ||
      hasPermission(user, 'hr.view') ||
      hasPermission(user, 'hr.update');
    if (event.user_id !== userId && !isHrAdmin) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    // Only HR/Admins may access the unwatermarked original photo
    if (variant === 'original' && !isHrAdmin) {
      return NextResponse.json({ error: 'Forbidden: Original evidence restricted to HR/Admin' }, { status: 403 });
    }

    const storageKey =
      variant === 'original'
        ? event.evidence.original_storage_key
        : event.evidence.watermarked_storage_key;

    const stream = (await readPrivateEvidenceStream(storageKey)) as any;
    const body = stream && typeof stream.read === 'function' ? Readable.toWeb(stream) : stream;

    const headers = new Headers();
    headers.set('Content-Type', variant === 'watermarked' ? 'image/jpeg' : event.evidence.mime_type);
    headers.set('X-Content-Type-Options', 'nosniff');
    headers.set('Cache-Control', 'private, no-store');

    return new NextResponse(body as any, { headers });
  } catch (err) {
    return handleAttendanceApiError(err);
  }
}
