import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth/authorization';
import { handleAttendanceApiError, requireAnyPermission } from '@/lib/attendance/api-helpers';
import { upsertOfficeLocation } from '@/lib/attendance/admin-service';
import prisma from '@/lib/prisma';

async function handleUpsert(req: NextRequest) {
  const user = await requireAuth();
  requireAnyPermission(user, ['attendance.admin.settings', 'settings.update']);
  const body = await req.json();

  if (!body?.name || !body?.address || !Number.isFinite(Number(body?.latitude)) || !Number.isFinite(Number(body?.longitude))) {
    return NextResponse.json(
      { error: 'Office name, address, latitude, and longitude are required.' },
      { status: 400 },
    );
  }

  const location = await upsertOfficeLocation(Number(user.id), {
    id: body.id ? Number(body.id) : undefined,
    name: String(body.name).trim(),
    address: String(body.address).trim(),
    latitude: Number(body.latitude),
    longitude: Number(body.longitude),
    geofence_radius_m: Math.max(10, Number(body.geofence_radius_m || 50)),
    max_accuracy_m: Math.max(5, Number(body.max_accuracy_m || 20)),
    max_location_age_sec: Math.max(10, Number(body.max_location_age_sec || 60)),
    gps_timeout_sec: Math.max(5, Number(body.gps_timeout_sec || 30)),
    is_active: body.is_active !== false,
    floor_notes: typeof body.floor_notes === 'string' ? body.floor_notes : undefined,
  });

  return NextResponse.json({ location });
}

export async function POST(req: NextRequest) {
  try {
    return await handleUpsert(req);
  } catch (err) {
    return handleAttendanceApiError(err);
  }
}

export async function PUT(req: NextRequest) {
  try {
    return await handleUpsert(req);
  } catch (err) {
    return handleAttendanceApiError(err);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const user = await requireAuth();
    requireAnyPermission(user, ['attendance.admin.settings', 'settings.update']);
    const idParam = req.nextUrl.searchParams.get('id');
    const id = Number(idParam);
    if (!Number.isFinite(id) || id <= 0) {
      return NextResponse.json({ error: 'Valid location id is required.' }, { status: 400 });
    }

    await prisma.attendanceOfficeLocation.delete({ where: { id } });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleAttendanceApiError(err);
  }
}
