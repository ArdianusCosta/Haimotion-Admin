import assert from 'node:assert/strict';
import {
  calculateHaversineDistanceMeters,
  evaluateGeofence,
  type OfficeGeofenceConfig,
} from '../lib/attendance/geofence';
import { checkRateLimit, validateSelfieBuffer } from '../lib/attendance/security';
import {
  createSignedEvidencePath,
  verifySignedEvidenceToken,
} from '../lib/attendance/evidence-storage';
import { getBiometricProvider } from '../lib/attendance/biometric-provider';

const office: OfficeGeofenceConfig = {
  id: 1,
  name: 'HQ Jakarta',
  latitude: -6.2088,
  longitude: 106.8456,
  geofence_radius_m: 50,
  max_accuracy_m: 20,
  max_location_age_sec: 60,
  is_active: true,
};

const now = new Date('2026-12-12T02:00:00.000Z');

// 1. Inside geofence
const inside = evaluateGeofence({
  gps: {
    latitude: -6.20885,
    longitude: 106.84565,
    accuracyMeters: 10,
    locationTimestamp: new Date(now.getTime() - 5000).toISOString(),
  },
  offices: [office],
  serverNow: now,
});
assert.equal(inside.valid, true);
assert.equal(inside.statusCode, 'LOCATION_VERIFIED');
assert.ok(inside.distanceMeters < 50);

// 2. Outside geofence
const outside = evaluateGeofence({
  gps: {
    latitude: -6.212,
    longitude: 106.8456,
    accuracyMeters: 10,
    locationTimestamp: new Date(now.getTime() - 5000).toISOString(),
  },
  offices: [office],
  serverNow: now,
});
assert.equal(outside.valid, false);
assert.equal(outside.statusCode, 'OUTSIDE_GEOFENCE');

// 3. Poor GPS accuracy
const poorAcc = evaluateGeofence({
  gps: {
    latitude: -6.2088,
    longitude: 106.8456,
    accuracyMeters: 35,
    locationTimestamp: new Date(now.getTime() - 5000).toISOString(),
  },
  offices: [office],
  serverNow: now,
});
assert.equal(poorAcc.valid, false);
assert.equal(poorAcc.statusCode, 'ACCURACY_INSUFFICIENT');

// 4. Stale GPS
const stale = evaluateGeofence({
  gps: {
    latitude: -6.2088,
    longitude: 106.8456,
    accuracyMeters: 10,
    locationTimestamp: new Date(now.getTime() - 120_000).toISOString(),
  },
  offices: [office],
  serverNow: now,
});
assert.equal(stale.valid, false);
assert.equal(stale.statusCode, 'STALE_LOCATION');

// 5. Mock location
const mock = evaluateGeofence({
  gps: {
    latitude: -6.2088,
    longitude: 106.8456,
    accuracyMeters: 10,
    locationTimestamp: new Date(now.getTime() - 5000).toISOString(),
    isMockLocation: true,
  },
  offices: [office],
  serverNow: now,
  blockMockLocation: true,
});
assert.equal(mock.valid, false);
assert.equal(mock.statusCode, 'MOCK_LOCATION_DETECTED');

// 6. Haversine sanity check (~0m for identical points)
assert.equal(calculateHaversineDistanceMeters(-6.2, 106.8, -6.2, 106.8), 0);

// 7. Signed evidence token verification
const signedUrl = createSignedEvidencePath(42, 'watermarked', 7, 300);
const qs = new URLSearchParams(signedUrl.split('?')[1]);
assert.equal(
  verifySignedEvidenceToken(
    42,
    qs.get('variant')!,
    Number(qs.get('uid')),
    Number(qs.get('exp')),
    qs.get('sig')!,
  ),
  true,
);
assert.equal(
  verifySignedEvidenceToken(
    43, // tampered eventId
    qs.get('variant')!,
    Number(qs.get('uid')),
    Number(qs.get('exp')),
    qs.get('sig')!,
  ),
  false,
);

// 8. Image signature validation
const fakeImg = Buffer.from('not-an-image');
assert.equal(validateSelfieBuffer(fakeImg, 'image/jpeg').valid, false);
const jpegMagic = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
assert.equal(validateSelfieBuffer(jpegMagic, 'image/jpeg').valid, true);

// 9. Rate limiter
for (let i = 0; i < 3; i++) {
  assert.equal(checkRateLimit('test-key', 3, 60_000).allowed, true);
}
assert.equal(checkRateLimit('test-key', 3, 60_000).allowed, false);

// 10. Biometric provider fail-closed when unconfigured
async function runAsyncChecks() {
  const provider = getBiometricProvider();
  if (!provider.isConfigured()) {
    const liv = await provider.verifyLiveness({
      employeeId: 1,
      imageBuffer: jpegMagic,
      mimeType: 'image/jpeg',
      platform: 'WEB',
      threshold: 0.75,
    });
    assert.equal(liv.status, 'Provider Unavailable');
    assert.equal(liv.passed, false);
  }
  console.log('ALL SMART ATTENDANCE AUTOMATED TESTS PASSED (10/10)');
}

runAsyncChecks();
