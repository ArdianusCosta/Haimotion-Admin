import crypto from 'crypto';
import prisma from '@/lib/prisma';
import { getBiometricProvider, getBiometricProviderHealth } from './biometric-provider';
import { createSignedEvidencePath, storePrivateEvidence } from './evidence-storage';
import { evaluateGeofence } from './geofence';
import { checkRateLimit, sha256Hex, validateSelfieBuffer } from './security';
import { generateWatermarkedEvidence } from './watermark';
import type {
  AttendanceEventType,
  AttendancePlatform,
  DeviceMetadataPayload,
  GpsSubmissionPayload,
  VerificationOutcomeStatus,
} from './types';

const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;

function toWib(date: Date): Date {
  return new Date(date.getTime() + WIB_OFFSET_MS);
}

function getTodayDateOnly(now = new Date()): Date {
  // Use WIB (Asia/Jakarta, UTC+7) date boundary consistently
  const iso = toWib(now).toISOString().slice(0, 10);
  return new Date(`${iso}T00:00:00.000Z`);
}

function formatTimeHHMM(date: Date): string {
  return toWib(date).toISOString().slice(11, 16);
}

function formatPeriodYYYYMM(date: Date): string {
  return toWib(date).toISOString().slice(0, 7);
}

function generateReferenceNumber(eventType: AttendanceEventType): string {
  const prefix = eventType === 'CHECK_IN' ? 'ATT-IN' : 'ATT-OUT';
  const datePart = toWib(new Date()).toISOString().slice(0, 10).replace(/-/g, '');
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `${prefix}-${datePart}-${rand}`;
}

export async function resolveActiveEmployeeForUser(user: { id: number | string; email: string }) {
  const uid = Number(user.id);
  let employee = await prisma.hrEmployee.findFirst({
    where: { user_id: uid },
  });

  if (!employee && user.email) {
    employee = await prisma.hrEmployee.findFirst({
      where: {
        OR: [{ login_email: user.email }, { email: user.email }],
      },
    });
    if (employee && !employee.user_id) {
      employee = await prisma.hrEmployee.update({
        where: { id: employee.id },
        data: { user_id: uid },
      });
    }
  }

  if (!employee) {
    throw new Error('EMPLOYEE_NOT_LINKED: Your account is not linked to an active HR employee profile.');
  }

  if (employee.status.toLowerCase() === 'resign' || employee.status.toLowerCase() === 'inactive') {
    throw new Error('EMPLOYEE_INACTIVE: Your employee status is not active for attendance.');
  }

  return employee;
}

export async function getOrInitPolicySettings() {
  let settings = await prisma.attendancePolicySetting.findFirst({
    orderBy: { id: 'asc' },
  });
  if (!settings) {
    settings = await prisma.attendancePolicySetting.create({
      data: {
        require_liveness: true,
        require_face_match: true,
        face_match_threshold: 0.75,
        liveness_threshold: 0.75,
        block_mock_location: true,
        allow_review_on_soft_fail: true,
        evidence_retention_days: 180,
        work_start_time: '09:00',
        work_end_time: '17:00',
        late_grace_minutes: 15,
      },
    });
  }
  return settings;
}

export async function getEmployeeAttendanceStatus(user: { id: number; email: string }) {
  const serverNow = new Date();
  const today = getTodayDateOnly(serverNow);

  const [employee, offices, settings] = await Promise.all([
    resolveActiveEmployeeForUser(user),
    prisma.attendanceOfficeLocation.findMany({
      where: { is_active: true },
      orderBy: { id: 'asc' },
      select: {
        id: true,
        name: true,
        address: true,
        latitude: true,
        longitude: true,
        geofence_radius_m: true,
        max_accuracy_m: true,
        max_location_age_sec: true,
        gps_timeout_sec: true,
        floor_notes: true,
      },
    }),
    getOrInitPolicySettings(),
  ]);

  const [faceProfile, todayEvents] = await Promise.all([
    prisma.employeeFaceProfile.findFirst({
      where: { employee_id: employee.id, enrollment_status: 'Active' },
      orderBy: { registered_at: 'desc' },
      select: {
        id: true,
        provider_name: true,
        enrollment_status: true,
        liveness_passed: true,
        registered_at: true,
        registered_platform: true,
      },
    }),
    prisma.attendanceEvent.findMany({
      where: {
        employee_id: employee.id,
        attendance_date: today,
      },
      orderBy: { server_timestamp: 'asc' },
      include: {
        office: { select: { id: true, name: true } },
        evidence: { select: { id: true } },
      },
    }),
  ]);

  const checkInEvent = todayEvents.find(
    (e) => e.event_type === 'CHECK_IN' && e.verification_status !== 'Failed',
  );
  const checkOutEvent = todayEvents.find(
    (e) => e.event_type === 'CHECK_OUT' && e.verification_status !== 'Failed',
  );

  return {
    serverTime: serverNow.toISOString(),
    attendanceDate: today.toISOString().slice(0, 10),
    employee: {
      id: employee.id,
      employeeCode: employee.employee_code || `EMP-${employee.id}`,
      name: employee.name,
      department: employee.department,
      position: employee.position,
    },
    faceProfile: faceProfile || null,
    providerHealth: getBiometricProviderHealth(),
    policy: {
      requireLiveness: settings.require_liveness,
      requireFaceMatch: settings.require_face_match,
      workStartTime: settings.work_start_time,
      workEndTime: settings.work_end_time,
    },
    offices,
    todayStatus: {
      hasCheckedIn: Boolean(checkInEvent),
      hasCheckedOut: Boolean(checkOutEvent),
      canCheckIn: !checkInEvent,
      canCheckOut: Boolean(checkInEvent) && !checkOutEvent,
    },
    todayEvents: todayEvents.map((ev) => ({
      id: ev.id,
      referenceNumber: ev.reference_number,
      eventType: ev.event_type,
      serverTimestamp: ev.server_timestamp.toISOString(),
      platform: ev.platform,
      officeName: ev.office?.name || null,
      distanceMeters: ev.distance_from_office_m,
      gpsAccuracyMeters: ev.gps_accuracy_m,
      livenessStatus: ev.liveness_status,
      faceMatchStatus: ev.face_match_status,
      verificationStatus: ev.verification_status,
      reviewStatus: ev.review_status,
      watermarkedUrl: ev.evidence
        ? createSignedEvidencePath(ev.id, 'watermarked', user.id, 300)
        : null,
    })),
  };
}

export async function getEmployeeAttendanceHistory(
  user: { id: number; email: string },
  page: number = 1,
  pageSize: number = 20,
) {
  const employee = await resolveActiveEmployeeForUser(user);
  const safePage = Math.max(1, page);
  const safeSize = Math.min(50, Math.max(1, pageSize));
  const skip = (safePage - 1) * safeSize;

  const [total, items] = await Promise.all([
    prisma.attendanceEvent.count({ where: { employee_id: employee.id } }),
    prisma.attendanceEvent.findMany({
      where: { employee_id: employee.id },
      orderBy: { server_timestamp: 'desc' },
      skip,
      take: safeSize,
      include: {
        office: { select: { id: true, name: true } },
        evidence: { select: { id: true } },
      },
    }),
  ]);

  return {
    total,
    page: safePage,
    pageSize: safeSize,
    items: items.map((ev) => ({
      id: ev.id,
      referenceNumber: ev.reference_number,
      eventType: ev.event_type,
      attendanceDate: ev.attendance_date.toISOString().slice(0, 10),
      serverTimestamp: ev.server_timestamp.toISOString(),
      platform: ev.platform,
      officeName: ev.office?.name || null,
      distanceMeters: ev.distance_from_office_m,
      gpsAccuracyMeters: ev.gps_accuracy_m,
      livenessStatus: ev.liveness_status,
      faceMatchStatus: ev.face_match_status,
      verificationStatus: ev.verification_status,
      reviewStatus: ev.review_status,
      watermarkedUrl: ev.evidence
        ? createSignedEvidencePath(ev.id, 'watermarked', user.id, 300)
        : null,
    })),
  };
}

export async function registerEmployeeFace(params: {
  user: { id: number; email: string };
  imageBuffer: Buffer;
  mimeType: string;
  platform: AttendancePlatform;
  ipAddress: string;
  consentAccepted: boolean;
}) {
  if (!params.consentAccepted) {
    throw new Error('CONSENT_REQUIRED: Biometric processing consent must be accepted before registration.');
  }

  const rate = checkRateLimit(`face-enroll:${params.user.id}`, 5, 10 * 60 * 1000);
  if (!rate.allowed) {
    throw new Error(`RATE_LIMITED: Too many registration attempts. Try again in ${rate.retryAfterSec}s.`);
  }

  const validation = validateSelfieBuffer(params.imageBuffer, params.mimeType);
  if (!validation.valid) {
    throw new Error(`INVALID_IMAGE: ${validation.error}`);
  }

  const employee = await resolveActiveEmployeeForUser(params.user);
  const provider = getBiometricProvider();

  const enrollResult = await provider.enrollFace({
    employeeId: employee.id,
    employeeCode: employee.employee_code,
    imageBuffer: params.imageBuffer,
    mimeType: validation.detectedMime,
    platform: params.platform,
  });

  await prisma.attendanceVerificationLog.create({
    data: {
      employee_id: employee.id,
      user_id: params.user.id,
      step: 'FACE_ENROLL',
      provider_name: enrollResult.providerName,
      provider_request_id: enrollResult.providerRequestId || null,
      outcome: enrollResult.status,
      confidence_score: enrollResult.qualityScore,
      error_code: enrollResult.errorCode || null,
      safe_message: enrollResult.safeMessage,
      latency_ms: enrollResult.latencyMs,
    },
  });

  if (enrollResult.status === 'Provider Unavailable') {
    throw new Error(`PROVIDER_UNAVAILABLE: ${enrollResult.safeMessage}`);
  }

  if (!enrollResult.enrolled || !enrollResult.providerSubjectId) {
    throw new Error(`ENROLLMENT_FAILED: ${enrollResult.safeMessage}`);
  }

  const ext = validation.detectedMime === 'image/png' ? 'png' : 'jpg';
  const refKey = `face-profiles/${employee.id}/${Date.now()}-${crypto.randomUUID()}.${ext}`;
  const storedKey = await storePrivateEvidence(params.imageBuffer, refKey, validation.detectedMime);

  // Revoke previous active face profiles and insert the new one
  const profile = await prisma.$transaction(async (tx) => {
    await tx.employeeFaceProfile.updateMany({
      where: { employee_id: employee.id, enrollment_status: 'Active' },
      data: {
        enrollment_status: 'Replaced',
        revoked_at: new Date(),
        revoked_by: params.user.id,
      },
    });

    return tx.employeeFaceProfile.create({
      data: {
        employee_id: employee.id,
        user_id: params.user.id,
        provider_name: enrollResult.providerName,
        provider_subject_id: enrollResult.providerSubjectId!,
        enrollment_status: 'Active',
        liveness_passed: enrollResult.livenessPassed,
        quality_score: enrollResult.qualityScore,
        reference_photo_key: storedKey,
        registered_platform: params.platform,
        registered_ip: params.ipAddress,
        consent_accepted_at: new Date(),
      },
    });
  });

  await prisma.attendanceAuditLog.create({
    data: {
      actor_user_id: params.user.id,
      target_employee_id: employee.id,
      action: 'FACE_PROFILE_REGISTERED',
      details_json: JSON.stringify({
        profileId: profile.id,
        provider: enrollResult.providerName,
      }),
      ip_address: params.ipAddress,
      platform: params.platform,
    },
  });

  return {
    id: profile.id,
    enrollmentStatus: profile.enrollment_status,
    providerName: profile.provider_name,
    livenessPassed: profile.liveness_passed,
    registeredAt: profile.registered_at.toISOString(),
  };
}

export async function submitAttendanceEvent(params: {
  user: { id: number; email: string };
  eventType: AttendanceEventType;
  idempotencyKey: string;
  gps: GpsSubmissionPayload;
  device: DeviceMetadataPayload;
  imageBuffer: Buffer;
  mimeType: string;
  ipAddress: string;
  userAgent: string;
}) {
  if (!params.idempotencyKey || params.idempotencyKey.length < 8) {
    throw new Error('INVALID_IDEMPOTENCY_KEY: A valid idempotency key is required.');
  }

  // Idempotency check
  const existingByKey = await prisma.attendanceEvent.findUnique({
    where: { idempotency_key: params.idempotencyKey },
    include: { office: { select: { name: true } }, evidence: { select: { id: true } } },
  });
  if (existingByKey) {
    if (existingByKey.user_id !== params.user.id) {
      throw new Error('FORBIDDEN: Idempotency key belongs to another user.');
    }
    return {
      deduplicated: true,
      event: {
        id: existingByKey.id,
        referenceNumber: existingByKey.reference_number,
        eventType: existingByKey.event_type,
        attendanceDate: existingByKey.attendance_date.toISOString().slice(0, 10),
        serverTimestamp: existingByKey.server_timestamp.toISOString(),
        officeName: existingByKey.office?.name || null,
        distanceMeters: existingByKey.distance_from_office_m,
        livenessStatus: existingByKey.liveness_status,
        faceMatchStatus: existingByKey.face_match_status,
        verificationStatus: existingByKey.verification_status,
        reviewStatus: existingByKey.review_status,
        watermarkedUrl: existingByKey.evidence
          ? createSignedEvidencePath(existingByKey.id, 'watermarked', params.user.id, 300)
          : null,
      },
    };
  }

  const rate = checkRateLimit(`attendance-submit:${params.user.id}`, 10, 60 * 1000);
  if (!rate.allowed) {
    throw new Error(`RATE_LIMITED: Too many attendance attempts. Try again in ${rate.retryAfterSec}s.`);
  }

  const imgValidation = validateSelfieBuffer(params.imageBuffer, params.mimeType);
  if (!imgValidation.valid) {
    throw new Error(`INVALID_IMAGE: ${imgValidation.error}`);
  }

  const serverNow = new Date();
  const today = getTodayDateOnly(serverNow);
  const employee = await resolveActiveEmployeeForUser(params.user);
  const settings = await getOrInitPolicySettings();

  // Business state checks (no duplicate check-in; check-out requires check-in)
  const todayEvents = await prisma.attendanceEvent.findMany({
    where: { employee_id: employee.id, attendance_date: today },
    orderBy: { server_timestamp: 'asc' },
  });
  const activeCheckIn = todayEvents.find(
    (e) => e.event_type === 'CHECK_IN' && e.verification_status !== 'Failed',
  );
  const activeCheckOut = todayEvents.find(
    (e) => e.event_type === 'CHECK_OUT' && e.verification_status !== 'Failed',
  );

  if (params.eventType === 'CHECK_IN' && activeCheckIn) {
    throw new Error('ALREADY_CHECKED_IN: You have already checked in today.');
  }
  if (params.eventType === 'CHECK_OUT' && !activeCheckIn) {
    throw new Error('CHECK_IN_REQUIRED: You must check in before checking out.');
  }
  if (params.eventType === 'CHECK_OUT' && activeCheckOut) {
    throw new Error('ALREADY_CHECKED_OUT: You have already checked out today.');
  }

  // Geofence validation
  const [offices, previousEvent] = await Promise.all([
    prisma.attendanceOfficeLocation.findMany({ where: { is_active: true } }),
    prisma.attendanceEvent.findFirst({
      where: { employee_id: employee.id },
      orderBy: { server_timestamp: 'desc' },
      select: { latitude: true, longitude: true, server_timestamp: true },
    }),
  ]);

  const geo = evaluateGeofence({
    gps: params.gps,
    offices,
    serverNow,
    blockMockLocation: settings.block_mock_location,
    previousPoint: previousEvent,
  });

  await prisma.attendanceVerificationLog.create({
    data: {
      employee_id: employee.id,
      user_id: params.user.id,
      step: 'GEOFENCE',
      outcome: geo.valid ? 'Passed' : 'Failed',
      error_code: geo.valid ? null : geo.statusCode,
      safe_message: geo.message,
    },
  });

  if (!geo.valid || !geo.officeId) {
    throw new Error(`GEOFENCE_FAILED: ${geo.message}`);
  }

  // Biometric checks
  const provider = getBiometricProvider();
  let livenessStatus: VerificationOutcomeStatus = 'Passed';
  let faceMatchStatus: VerificationOutcomeStatus = 'Passed';
  let livenessScore: number | null = null;
  let faceMatchScore: number | null = null;

  if (settings.require_liveness) {
    const liv = await provider.verifyLiveness({
      employeeId: employee.id,
      imageBuffer: params.imageBuffer,
      mimeType: imgValidation.detectedMime,
      platform: params.device.platform,
      threshold: settings.liveness_threshold,
    });
    livenessStatus = liv.status;
    livenessScore = liv.score;

    await prisma.attendanceVerificationLog.create({
      data: {
        employee_id: employee.id,
        user_id: params.user.id,
        step: 'LIVENESS',
        provider_name: liv.providerName,
        provider_request_id: liv.providerRequestId || null,
        outcome: liv.status,
        confidence_score: liv.score,
        error_code: liv.errorCode || null,
        safe_message: liv.safeMessage,
        latency_ms: liv.latencyMs,
      },
    });

    if (liv.status === 'Provider Unavailable') {
      throw new Error(`PROVIDER_UNAVAILABLE: ${liv.safeMessage}`);
    }
  }

  if (settings.require_face_match) {
    const faceProfile = await prisma.employeeFaceProfile.findFirst({
      where: { employee_id: employee.id, enrollment_status: 'Active' },
      orderBy: { registered_at: 'desc' },
    });

    if (!faceProfile) {
      throw new Error('FACE_NOT_REGISTERED: Please register your face profile before submitting attendance.');
    }

    const match = await provider.matchFace({
      employeeId: employee.id,
      providerSubjectId: faceProfile.provider_subject_id,
      referencePhotoKey: faceProfile.reference_photo_key,
      imageBuffer: params.imageBuffer,
      mimeType: imgValidation.detectedMime,
      threshold: settings.face_match_threshold,
    });
    faceMatchStatus = match.status;
    faceMatchScore = match.similarityScore;

    await prisma.attendanceVerificationLog.create({
      data: {
        employee_id: employee.id,
        user_id: params.user.id,
        step: 'FACE_MATCH',
        provider_name: match.providerName,
        provider_request_id: match.providerRequestId || null,
        outcome: match.status,
        confidence_score: match.similarityScore,
        error_code: match.errorCode || null,
        safe_message: match.safeMessage,
        latency_ms: match.latencyMs,
      },
    });

    if (match.status === 'Provider Unavailable') {
      throw new Error(`PROVIDER_UNAVAILABLE: ${match.safeMessage}`);
    }
  }

  // Overall verification status
  let verificationStatus: VerificationOutcomeStatus = 'Passed';
  let reviewStatus: 'None' | 'Pending' = 'None';

  if (livenessStatus === 'Failed' || faceMatchStatus === 'Failed') {
    if (settings.allow_review_on_soft_fail) {
      verificationStatus = 'Review Required';
      reviewStatus = 'Pending';
    } else {
      verificationStatus = 'Failed';
    }
  } else if (geo.riskScore >= 40) {
    verificationStatus = 'Review Required';
    reviewStatus = 'Pending';
  }

  const referenceNumber = generateReferenceNumber(params.eventType);
  const employeeCode = employee.employee_code || `EMP-${employee.id}`;
  const attendanceDateStr = today.toISOString().slice(0, 10);
  const deviceLabel = [params.device.deviceModel, params.device.osVersion].filter(Boolean).join(' / ') || 'Unknown Device';

  // Generate watermarked evidence on the backend
  const watermarkedBuffer = await generateWatermarkedEvidence(params.imageBuffer, {
    employeeName: employee.name,
    employeeCode,
    referenceNumber,
    eventType: params.eventType,
    attendanceDate: attendanceDateStr,
    serverTimestampIso: serverNow.toISOString(),
    officeName: geo.officeName || 'Registered Office',
    latitude: params.gps.latitude,
    longitude: params.gps.longitude,
    distanceMeters: geo.distanceMeters,
    accuracyMeters: params.gps.accuracyMeters,
    ipAddress: params.ipAddress,
    deviceInfo: deviceLabel,
    platform: params.device.platform,
    livenessStatus,
    faceMatchStatus,
    verificationStatus,
  });

  const dateFolder = attendanceDateStr;
  const origExt = imgValidation.detectedMime === 'image/png' ? 'png' : 'jpg';
  const origKey = `events/${dateFolder}/${referenceNumber}-orig.${origExt}`;
  const wmKey = `events/${dateFolder}/${referenceNumber}-wm.jpg`;

  const [storedOrigKey, storedWmKey] = await Promise.all([
    storePrivateEvidence(params.imageBuffer, origKey, imgValidation.detectedMime),
    storePrivateEvidence(watermarkedBuffer, wmKey, 'image/jpeg'),
  ]);

  // Sync with HrAttendance so existing HR & Payroll modules remain integrated
  const wibNow = toWib(serverNow);
  const timeStr = formatTimeHHMM(serverNow);
  const periodStr = formatPeriodYYYYMM(serverNow);
  const [startH, startM] = settings.work_start_time.split(':').map(Number);
  const startThresholdMins = (startH || 9) * 60 + (startM || 0) + settings.late_grace_minutes;
  const checkInMins = wibNow.getUTCHours() * 60 + wibNow.getUTCMinutes();
  const isLateCheckIn = checkInMins > startThresholdMins;
  let hrAttendanceId: number | null = activeCheckIn?.hr_attendance_id ?? null;

  if (params.eventType === 'CHECK_IN') {
    const hrRec = await prisma.hrAttendance.create({
      data: {
        employee_id: params.user.id,
        hr_employee_id: employee.id,
        employee_name: employee.name,
        department: employee.department,
        period: periodStr,
        year: wibNow.getUTCFullYear(),
        month: wibNow.getUTCMonth() + 1,
        date: today,
        time_in: timeStr,
        source_format: `SMART_${params.device.platform}`,
        status: verificationStatus === 'Passed' ? (isLateCheckIn ? 'Late' : 'Present') : 'Review',
        approval_status: verificationStatus === 'Passed' ? 'Approved' : 'Pending',
        notes: `Smart Attendance Ref: ${referenceNumber} (${geo.officeName})`,
      },
    });
    hrAttendanceId = hrRec.id;
  } else if (params.eventType === 'CHECK_OUT' && hrAttendanceId) {
    await prisma.hrAttendance.update({
      where: { id: hrAttendanceId },
      data: {
        time_out: timeStr,
      },
    });
  }

  const retentionUntil = new Date(
    serverNow.getTime() + settings.evidence_retention_days * 24 * 60 * 60 * 1000,
  );

  const createdEvent = await prisma.attendanceEvent.create({
    data: {
      reference_number: referenceNumber,
      idempotency_key: params.idempotencyKey,
      employee_id: employee.id,
      user_id: params.user.id,
      hr_attendance_id: hrAttendanceId,
      office_id: geo.officeId,
      event_type: params.eventType,
      attendance_date: today,
      server_timestamp: serverNow,
      platform: params.device.platform,
      ip_address: params.ipAddress,
      user_agent: params.userAgent.slice(0, 500),
      device_id: params.device.deviceId || null,
      device_model: params.device.deviceModel || null,
      os_version: params.device.osVersion || null,
      app_version: params.device.appVersion || null,
      latitude: params.gps.latitude,
      longitude: params.gps.longitude,
      gps_accuracy_m: params.gps.accuracyMeters,
      location_timestamp: new Date(params.gps.locationTimestamp),
      distance_from_office_m: geo.distanceMeters,
      geofence_valid: geo.valid,
      is_mock_location_suspected: Boolean(params.gps.isMockLocation),
      risk_score: geo.riskScore,
      risk_signals_json: JSON.stringify(geo.riskSignals),
      liveness_status: livenessStatus,
      face_match_status: faceMatchStatus,
      verification_status: verificationStatus,
      review_status: reviewStatus,
      evidence: {
        create: {
          original_storage_key: storedOrigKey,
          watermarked_storage_key: storedWmKey,
          mime_type: imgValidation.detectedMime,
          original_size_bytes: params.imageBuffer.length,
          watermarked_size_bytes: watermarkedBuffer.length,
          sha256_original: sha256Hex(params.imageBuffer),
          capture_timestamp: serverNow,
          retention_until: retentionUntil,
          metadata_json: JSON.stringify({
            livenessScore,
            faceMatchScore,
            officeName: geo.officeName,
          }),
        },
      },
    },
    include: {
      office: { select: { name: true } },
    },
  });

  await prisma.attendanceAuditLog.create({
    data: {
      actor_user_id: params.user.id,
      target_employee_id: employee.id,
      event_id: createdEvent.id,
      action: `ATTENDANCE_${params.eventType}`,
      details_json: JSON.stringify({
        referenceNumber,
        verificationStatus,
        distanceMeters: geo.distanceMeters,
        riskScore: geo.riskScore,
      }),
      ip_address: params.ipAddress,
      platform: params.device.platform,
    },
  });

  return {
    deduplicated: false,
    event: {
      id: createdEvent.id,
      referenceNumber: createdEvent.reference_number,
      eventType: createdEvent.event_type,
      attendanceDate: attendanceDateStr,
      serverTimestamp: createdEvent.server_timestamp.toISOString(),
      officeName: createdEvent.office?.name || null,
      distanceMeters: createdEvent.distance_from_office_m,
      livenessStatus: createdEvent.liveness_status,
      faceMatchStatus: createdEvent.face_match_status,
      verificationStatus: createdEvent.verification_status,
      reviewStatus: createdEvent.review_status,
      watermarkedUrl: createSignedEvidencePath(createdEvent.id, 'watermarked', params.user.id, 300),
    },
  };
}
