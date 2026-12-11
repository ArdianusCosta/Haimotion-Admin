export type AttendancePlatform = 'WEB' | 'ANDROID';
export type AttendanceEventType = 'CHECK_IN' | 'CHECK_OUT';

export type VerificationOutcomeStatus =
  | 'Pending'
  | 'Passed'
  | 'Failed'
  | 'Review Required'
  | 'Provider Unavailable';

export type ReviewDecisionStatus = 'None' | 'Pending' | 'Approved' | 'Rejected';

export interface GpsSubmissionPayload {
  latitude: number;
  longitude: number;
  accuracyMeters: number;
  locationTimestamp: string; // ISO string from device
  isMockLocation?: boolean;
  provider?: string;
}

export interface DeviceMetadataPayload {
  platform: AttendancePlatform;
  deviceId?: string;
  deviceModel?: string;
  osVersion?: string;
  appVersion?: string;
  playIntegrityToken?: string;
}

export interface RiskSignal {
  code: string;
  severity: 'low' | 'medium' | 'high';
  message: string;
}

export interface GeofenceEvaluationResult {
  valid: boolean;
  officeId: number | null;
  officeName: string | null;
  distanceMeters: number;
  allowedRadiusMeters: number;
  maxAccuracyMeters: number;
  locationAgeSeconds: number;
  maxLocationAgeSeconds: number;
  statusCode:
    | 'LOCATION_VERIFIED'
    | 'NO_ACTIVE_OFFICE'
    | 'INVALID_COORDINATES'
    | 'ACCURACY_INSUFFICIENT'
    | 'STALE_LOCATION'
    | 'OUTSIDE_GEOFENCE'
    | 'MOCK_LOCATION_DETECTED';
  message: string;
  riskSignals: RiskSignal[];
  riskScore: number;
}

export interface BiometricLivenessResult {
  status: VerificationOutcomeStatus;
  passed: boolean;
  score: number | null;
  providerName: string;
  providerRequestId?: string;
  errorCode?: string;
  safeMessage: string;
  latencyMs: number;
}

export interface BiometricFaceMatchResult {
  status: VerificationOutcomeStatus;
  matched: boolean;
  similarityScore: number | null;
  threshold: number;
  providerName: string;
  providerRequestId?: string;
  errorCode?: string;
  safeMessage: string;
  latencyMs: number;
}

export interface BiometricEnrollResult {
  status: VerificationOutcomeStatus;
  enrolled: boolean;
  providerName: string;
  providerSubjectId?: string;
  livenessPassed: boolean;
  qualityScore: number | null;
  providerRequestId?: string;
  errorCode?: string;
  safeMessage: string;
  latencyMs: number;
}
