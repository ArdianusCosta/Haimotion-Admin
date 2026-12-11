import type { GeofenceEvaluationResult, GpsSubmissionPayload, RiskSignal } from './types';

const EARTH_RADIUS_METERS = 6371000;

export interface OfficeGeofenceConfig {
  id: number;
  name: string;
  latitude: number;
  longitude: number;
  geofence_radius_m: number;
  max_accuracy_m: number;
  max_location_age_sec: number;
  is_active: boolean;
}

export interface PreviousAttendancePoint {
  latitude: number;
  longitude: number;
  server_timestamp: Date;
}

/**
 * Computes great-circle distance between two WGS84 coordinates in meters using the Haversine formula.
 */
export function calculateHaversineDistanceMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(EARTH_RADIUS_METERS * c * 100) / 100;
}

export function isValidCoordinate(lat: number, lng: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180 &&
    !(lat === 0 && lng === 0)
  );
}

/**
 * Evaluates GPS coordinates against active office geofence rules and computes risk signals.
 * Note: GPS cannot distinguish building floors (e.g., ground floor vs. 2nd floor).
 */
export function evaluateGeofence(params: {
  gps: GpsSubmissionPayload;
  offices: OfficeGeofenceConfig[];
  serverNow?: Date;
  blockMockLocation?: boolean;
  previousPoint?: PreviousAttendancePoint | null;
}): GeofenceEvaluationResult {
  const serverNow = params.serverNow ?? new Date();
  const activeOffices = params.offices.filter((o) => o.is_active);
  const riskSignals: RiskSignal[] = [];
  let riskScore = 0;

  if (activeOffices.length === 0) {
    return {
      valid: false,
      officeId: null,
      officeName: null,
      distanceMeters: 0,
      allowedRadiusMeters: 0,
      maxAccuracyMeters: 0,
      locationAgeSeconds: 0,
      maxLocationAgeSeconds: 0,
      statusCode: 'NO_ACTIVE_OFFICE',
      message: 'No active office attendance location is configured. Please contact HR/Admin.',
      riskSignals: [],
      riskScore: 0,
    };
  }

  const { latitude, longitude, accuracyMeters, locationTimestamp, isMockLocation } = params.gps;

  if (!isValidCoordinate(latitude, longitude) || !Number.isFinite(accuracyMeters) || accuracyMeters < 0) {
    return {
      valid: false,
      officeId: null,
      officeName: null,
      distanceMeters: 0,
      allowedRadiusMeters: 0,
      maxAccuracyMeters: 0,
      locationAgeSeconds: 0,
      maxLocationAgeSeconds: 0,
      statusCode: 'INVALID_COORDINATES',
      message: 'Invalid GPS coordinates or accuracy reading.',
      riskSignals: [{ code: 'INVALID_GPS', severity: 'high', message: 'Invalid GPS payload' }],
      riskScore: 80,
    };
  }

  // Pick nearest active office
  let nearest = activeOffices[0];
  let minDistance = calculateHaversineDistanceMeters(
    latitude,
    longitude,
    nearest.latitude,
    nearest.longitude,
  );
  for (let i = 1; i < activeOffices.length; i++) {
    const candidate = activeOffices[i];
    const dist = calculateHaversineDistanceMeters(
      latitude,
      longitude,
      candidate.latitude,
      candidate.longitude,
    );
    if (dist < minDistance) {
      minDistance = dist;
      nearest = candidate;
    }
  }

  const locDate = new Date(locationTimestamp);
  const locationAgeSeconds = Number.isNaN(locDate.getTime())
    ? Infinity
    : Math.max(0, Math.round((serverNow.getTime() - locDate.getTime()) / 1000));

  // Mock location signal
  if (isMockLocation) {
    riskSignals.push({
      code: 'MOCK_LOCATION_FLAG',
      severity: 'high',
      message: 'Device reported mock/simulated location provider.',
    });
    riskScore += 70;
    if (params.blockMockLocation !== false) {
      return {
        valid: false,
        officeId: nearest.id,
        officeName: nearest.name,
        distanceMeters: minDistance,
        allowedRadiusMeters: nearest.geofence_radius_m,
        maxAccuracyMeters: nearest.max_accuracy_m,
        locationAgeSeconds,
        maxLocationAgeSeconds: nearest.max_location_age_sec,
        statusCode: 'MOCK_LOCATION_DETECTED',
        message: 'Mock location is not permitted for attendance.',
        riskSignals,
        riskScore: Math.min(100, riskScore),
      };
    }
  }

  // Suspiciously exact/zero accuracy
  if (accuracyMeters > 0 && accuracyMeters < 1) {
    riskSignals.push({
      code: 'SUSPICIOUS_PERFECT_ACCURACY',
      severity: 'medium',
      message: `Unusually precise GPS accuracy reported (${accuracyMeters}m).`,
    });
    riskScore += 20;
  }

  // Repeated identical coordinates & impossible travel check
  if (params.previousPoint) {
    const prevDist = calculateHaversineDistanceMeters(
      latitude,
      longitude,
      params.previousPoint.latitude,
      params.previousPoint.longitude,
    );
    const elapsedSec = Math.max(
      1,
      (serverNow.getTime() - params.previousPoint.server_timestamp.getTime()) / 1000,
    );
    if (latitude === params.previousPoint.latitude && longitude === params.previousPoint.longitude) {
      riskSignals.push({
        code: 'IDENTICAL_COORDINATES',
        severity: 'low',
        message: 'Exact same latitude and longitude as previous attendance event.',
      });
      riskScore += 15;
    }
    const speedMps = prevDist / elapsedSec;
    if (elapsedSec < 3600 && prevDist > 5000 && speedMps > 80) {
      riskSignals.push({
        code: 'IMPOSSIBLE_TRAVEL',
        severity: 'high',
        message: `Implausible travel speed detected (${Math.round(speedMps * 3.6)} km/h since last event).`,
      });
      riskScore += 50;
    }
  }

  // Stale location check
  if (!Number.isFinite(locationAgeSeconds) || locationAgeSeconds > nearest.max_location_age_sec) {
    riskSignals.push({
      code: 'STALE_LOCATION',
      severity: 'medium',
      message: `Location reading is ${locationAgeSeconds}s old (max ${nearest.max_location_age_sec}s).`,
    });
    riskScore += 25;
    return {
      valid: false,
      officeId: nearest.id,
      officeName: nearest.name,
      distanceMeters: minDistance,
      allowedRadiusMeters: nearest.geofence_radius_m,
      maxAccuracyMeters: nearest.max_accuracy_m,
      locationAgeSeconds,
      maxLocationAgeSeconds: nearest.max_location_age_sec,
      statusCode: 'STALE_LOCATION',
      message: 'GPS location is too old. Please refresh your location and try again.',
      riskSignals,
      riskScore: Math.min(100, riskScore),
    };
  }

  // Accuracy check
  if (accuracyMeters > nearest.max_accuracy_m) {
    return {
      valid: false,
      officeId: nearest.id,
      officeName: nearest.name,
      distanceMeters: minDistance,
      allowedRadiusMeters: nearest.geofence_radius_m,
      maxAccuracyMeters: nearest.max_accuracy_m,
      locationAgeSeconds,
      maxLocationAgeSeconds: nearest.max_location_age_sec,
      statusCode: 'ACCURACY_INSUFFICIENT',
      message: `GPS accuracy (${Math.round(accuracyMeters)}m) exceeds the maximum allowed (${nearest.max_accuracy_m}m). Move to an open area and retry.`,
      riskSignals,
      riskScore: Math.min(100, riskScore),
    };
  }

  // Geofence radius check
  if (minDistance > nearest.geofence_radius_m) {
    return {
      valid: false,
      officeId: nearest.id,
      officeName: nearest.name,
      distanceMeters: minDistance,
      allowedRadiusMeters: nearest.geofence_radius_m,
      maxAccuracyMeters: nearest.max_accuracy_m,
      locationAgeSeconds,
      maxLocationAgeSeconds: nearest.max_location_age_sec,
      statusCode: 'OUTSIDE_GEOFENCE',
      message: `You are ${Math.round(minDistance)}m away from ${nearest.name} (allowed radius: ${nearest.geofence_radius_m}m).`,
      riskSignals,
      riskScore: Math.min(100, riskScore),
    };
  }

  return {
    valid: true,
    officeId: nearest.id,
    officeName: nearest.name,
    distanceMeters: minDistance,
    allowedRadiusMeters: nearest.geofence_radius_m,
    maxAccuracyMeters: nearest.max_accuracy_m,
    locationAgeSeconds,
    maxLocationAgeSeconds: nearest.max_location_age_sec,
    statusCode: 'LOCATION_VERIFIED',
    message: `Location verified at ${nearest.name} (${Math.round(minDistance)}m).`,
    riskSignals,
    riskScore: Math.min(100, riskScore),
  };
}
