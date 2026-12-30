import prisma from '@/lib/prisma';
import { getBiometricProviderHealth } from './biometric-provider';
import { createSignedEvidencePath } from './evidence-storage';
import { getOrInitPolicySettings } from './service';

const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;

function toWib(date: Date): Date {
  return new Date(date.getTime() + WIB_OFFSET_MS);
}

function getTodayDateOnly(now = new Date()): Date {
  const iso = toWib(now).toISOString().slice(0, 10);
  return new Date(`${iso}T00:00:00.000Z`);
}

export async function getAdminAttendanceOverview() {
  const today = getTodayDateOnly();
  const settings = await getOrInitPolicySettings();

  const [
    totalActiveEmployees,
    todayEvents,
    pendingReviews,
    failedToday,
  ] = await Promise.all([
    prisma.hrEmployee.count({
      where: { status: { notIn: ['Resign', 'resign', 'Inactive', 'inactive'] } },
    }),
    prisma.attendanceEvent.findMany({
      where: { attendance_date: today },
      select: {
        employee_id: true,
        event_type: true,
        verification_status: true,
        server_timestamp: true,
      },
    }),
    prisma.attendanceEvent.count({
      where: {
        OR: [{ verification_status: 'Review Required' }, { review_status: 'Pending' }],
      },
    }),
    prisma.attendanceEvent.count({
      where: {
        attendance_date: today,
        verification_status: 'Failed',
      },
    }),
  ]);

  const checkedInSet = new Set<number>();
  const checkedOutSet = new Set<number>();
  let lateArrivals = 0;
  let earlyDepartures = 0;

  const [startH, startM] = settings.work_start_time.split(':').map(Number);
  const [endH, endM] = settings.work_end_time.split(':').map(Number);
  const startMinutes = (startH || 9) * 60 + (startM || 0) + settings.late_grace_minutes;
  const endMinutes = (endH || 17) * 60 + (endM || 0);

  for (const ev of todayEvents) {
    if (ev.verification_status === 'Failed') continue;
    const wib = toWib(ev.server_timestamp);
    const mins = wib.getUTCHours() * 60 + wib.getUTCMinutes();
    if (ev.event_type === 'CHECK_IN') {
      if (!checkedInSet.has(ev.employee_id)) {
        checkedInSet.add(ev.employee_id);
        if (mins > startMinutes) lateArrivals++;
      }
    } else if (ev.event_type === 'CHECK_OUT') {
      if (!checkedOutSet.has(ev.employee_id)) {
        checkedOutSet.add(ev.employee_id);
        if (mins < endMinutes) earlyDepartures++;
      }
    }
  }

  const presentToday = checkedInSet.size;
  const notYetCheckedIn = Math.max(0, totalActiveEmployees - presentToday);

  return {
    date: today.toISOString().slice(0, 10),
    totalEmployees: totalActiveEmployees,
    presentToday,
    notYetCheckedIn,
    lateArrivals,
    earlyDepartures,
    checkOutCompleted: checkedOutSet.size,
    verificationFailures: failedToday,
    requiringReview: pendingReviews,
  };
}

export async function getAdminAttendanceRecords(params: {
  viewerUserId: number;
  search?: string;
  department?: string;
  eventType?: string;
  verificationStatus?: string;
  dateFrom?: string;
  dateTo?: string;
  page?: number;
  pageSize?: number;
}) {
  const page = Math.max(1, params.page || 1);
  const pageSize = Math.min(100, Math.max(1, params.pageSize || 20));
  const skip = (page - 1) * pageSize;

  const where: any = {};
  if (params.eventType && params.eventType !== 'ALL') {
    where.event_type = params.eventType;
  }
  if (params.verificationStatus && params.verificationStatus !== 'ALL') {
    where.verification_status = params.verificationStatus;
  }
  if (params.dateFrom || params.dateTo) {
    where.attendance_date = {};
    if (params.dateFrom) where.attendance_date.gte = new Date(`${params.dateFrom}T00:00:00.000Z`);
    if (params.dateTo) where.attendance_date.lte = new Date(`${params.dateTo}T23:59:59.999Z`);
  }
  if (params.department && params.department !== 'ALL') {
    where.employee = { ...(where.employee || {}), department: params.department };
  }
  if (params.search && params.search.trim()) {
    const q = params.search.trim();
    where.OR = [
      { reference_number: { contains: q } },
      { employee: { name: { contains: q } } },
      { employee: { employee_code: { contains: q } } },
    ];
  }

  const [total, events] = await Promise.all([
    prisma.attendanceEvent.count({ where }),
    prisma.attendanceEvent.findMany({
      where,
      orderBy: { server_timestamp: 'desc' },
      skip,
      take: pageSize,
      include: {
        employee: {
          select: { id: true, name: true, employee_code: true, department: true, position: true },
        },
        office: { select: { id: true, name: true } },
        evidence: { select: { id: true } },
      },
    }),
  ]);

  return {
    total,
    page,
    pageSize,
    items: events.map((ev) => ({
      id: ev.id,
      referenceNumber: ev.reference_number,
      eventType: ev.event_type,
      attendanceDate: ev.attendance_date.toISOString().slice(0, 10),
      serverTimestamp: ev.server_timestamp.toISOString(),
      platform: ev.platform,
      employee: ev.employee,
      officeName: ev.office?.name || null,
      latitude: ev.latitude,
      longitude: ev.longitude,
      gpsAccuracyMeters: ev.gps_accuracy_m,
      distanceMeters: ev.distance_from_office_m,
      ipAddress: ev.ip_address,
      deviceModel: ev.device_model,
      osVersion: ev.os_version,
      livenessStatus: ev.liveness_status,
      faceMatchStatus: ev.face_match_status,
      verificationStatus: ev.verification_status,
      reviewStatus: ev.review_status,
      riskScore: ev.risk_score,
      riskSignals: ev.risk_signals_json ? JSON.parse(ev.risk_signals_json) : [],
      watermarkedUrl: ev.evidence
        ? createSignedEvidencePath(ev.id, 'watermarked', params.viewerUserId, 300)
        : null,
      originalUrl: ev.evidence
        ? createSignedEvidencePath(ev.id, 'original', params.viewerUserId, 300)
        : null,
    })),
  };
}

export async function getAdminLiveMonitoring(viewerUserId: number, limit: number = 25) {
  const events = await prisma.attendanceEvent.findMany({
    orderBy: { server_timestamp: 'desc' },
    take: Math.min(50, Math.max(5, limit)),
    include: {
      employee: { select: { id: true, name: true, employee_code: true, department: true } },
      office: { select: { id: true, name: true } },
      evidence: { select: { id: true } },
    },
  });

  return events.map((ev) => ({
    id: ev.id,
    referenceNumber: ev.reference_number,
    eventType: ev.event_type,
    serverTimestamp: ev.server_timestamp.toISOString(),
    platform: ev.platform,
    employee: ev.employee,
    officeName: ev.office?.name || null,
    distanceMeters: ev.distance_from_office_m,
    verificationStatus: ev.verification_status,
    reviewStatus: ev.review_status,
    riskScore: ev.risk_score,
    watermarkedUrl: ev.evidence
      ? createSignedEvidencePath(ev.id, 'watermarked', viewerUserId, 300)
      : null,
  }));
}

export async function getAdminEventReviewDetail(eventId: number, viewerUserId: number) {
  const ev = await prisma.attendanceEvent.findUnique({
    where: { id: eventId },
    include: {
      employee: { select: { id: true, name: true, employee_code: true, department: true, position: true } },
      office: { select: { id: true, name: true, address: true, geofence_radius_m: true } },
      evidence: true,
      verification_logs: { orderBy: { created_at: 'asc' } },
    },
  });
  if (!ev) return null;

  return {
    id: ev.id,
    referenceNumber: ev.reference_number,
    eventType: ev.event_type,
    attendanceDate: ev.attendance_date.toISOString().slice(0, 10),
    serverTimestamp: ev.server_timestamp.toISOString(),
    platform: ev.platform,
    employee: ev.employee,
    office: ev.office,
    latitude: ev.latitude,
    longitude: ev.longitude,
    gpsAccuracyMeters: ev.gps_accuracy_m,
    distanceMeters: ev.distance_from_office_m,
    locationTimestamp: ev.location_timestamp.toISOString(),
    isMockLocationSuspected: ev.is_mock_location_suspected,
    ipAddress: ev.ip_address,
    deviceModel: ev.device_model,
    osVersion: ev.os_version,
    appVersion: ev.app_version,
    livenessStatus: ev.liveness_status,
    faceMatchStatus: ev.face_match_status,
    verificationStatus: ev.verification_status,
    reviewStatus: ev.review_status,
    reviewedBy: ev.reviewed_by,
    reviewedAt: ev.reviewed_at?.toISOString() || null,
    reviewNotes: ev.review_notes,
    riskScore: ev.risk_score,
    riskSignals: ev.risk_signals_json ? JSON.parse(ev.risk_signals_json) : [],
    verificationLogs: ev.verification_logs,
    watermarkedUrl: ev.evidence
      ? createSignedEvidencePath(ev.id, 'watermarked', viewerUserId, 300)
      : null,
    originalUrl: ev.evidence
      ? createSignedEvidencePath(ev.id, 'original', viewerUserId, 300)
      : null,
  };
}

export async function reviewAttendanceEvent(params: {
  eventId: number;
  reviewerUserId: number;
  decision: 'Approved' | 'Rejected';
  notes?: string;
  ipAddress: string;
}) {
  const existing = await prisma.attendanceEvent.findUnique({
    where: { id: params.eventId },
  });
  if (!existing) {
    throw new Error('NOT_FOUND: Attendance event not found.');
  }

  const nextVerification = params.decision === 'Approved' ? 'Passed' : 'Failed';
  const updated = await prisma.attendanceEvent.update({
    where: { id: params.eventId },
    data: {
      review_status: params.decision,
      verification_status: nextVerification,
      reviewed_by: params.reviewerUserId,
      reviewed_at: new Date(),
      review_notes: params.notes || null,
    },
  });

  if (existing.hr_attendance_id) {
    await prisma.hrAttendance.update({
      where: { id: existing.hr_attendance_id },
      data: {
        approval_status: params.decision,
        status: params.decision === 'Approved' ? 'Present' : 'Rejected',
      },
    });
  }

  await prisma.attendanceAuditLog.create({
    data: {
      actor_user_id: params.reviewerUserId,
      target_employee_id: existing.employee_id,
      event_id: existing.id,
      action: `ADMIN_REVIEW_${params.decision.toUpperCase()}`,
      details_json: JSON.stringify({ notes: params.notes || null }),
      ip_address: params.ipAddress,
      platform: 'WEB',
    },
  });

  return updated;
}

export async function getAdminSettingsAndLocations() {
  const [settings, locations] = await Promise.all([
    getOrInitPolicySettings(),
    prisma.attendanceOfficeLocation.findMany({ orderBy: { id: 'asc' } }),
  ]);

  return {
    settings,
    locations,
    providerHealth: getBiometricProviderHealth(),
  };
}

export async function updateAdminPolicySettings(
  userId: number,
  data: Partial<{
    require_liveness: boolean;
    require_face_match: boolean;
    face_match_threshold: number;
    liveness_threshold: number;
    block_mock_location: boolean;
    allow_review_on_soft_fail: boolean;
    evidence_retention_days: number;
    work_start_time: string;
    work_end_time: string;
    late_grace_minutes: number;
  }>,
) {
  const existing = await getOrInitPolicySettings();
  return prisma.attendancePolicySetting.update({
    where: { id: existing.id },
    data: {
      ...data,
      updated_by: userId,
    },
  });
}

export async function upsertOfficeLocation(
  userId: number,
  data: {
    id?: number;
    name: string;
    address: string;
    latitude: number;
    longitude: number;
    geofence_radius_m: number;
    max_accuracy_m: number;
    max_location_age_sec: number;
    gps_timeout_sec: number;
    is_active: boolean;
    floor_notes?: string;
  },
) {
  if (data.id) {
    return prisma.attendanceOfficeLocation.update({
      where: { id: data.id },
      data: {
        name: data.name,
        address: data.address,
        latitude: data.latitude,
        longitude: data.longitude,
        geofence_radius_m: data.geofence_radius_m,
        max_accuracy_m: data.max_accuracy_m,
        max_location_age_sec: data.max_location_age_sec,
        gps_timeout_sec: data.gps_timeout_sec,
        is_active: data.is_active,
        floor_notes: data.floor_notes || null,
      },
    });
  }
  return prisma.attendanceOfficeLocation.create({
    data: {
      name: data.name,
      address: data.address,
      latitude: data.latitude,
      longitude: data.longitude,
      geofence_radius_m: data.geofence_radius_m,
      max_accuracy_m: data.max_accuracy_m,
      max_location_age_sec: data.max_location_age_sec,
      gps_timeout_sec: data.gps_timeout_sec,
      is_active: data.is_active,
      floor_notes: data.floor_notes || null,
      created_by: userId,
    },
  });
}
