import sharp from 'sharp';
import type { AttendanceEventType, AttendancePlatform, VerificationOutcomeStatus } from './types';

export interface WatermarkMetadata {
  employeeName: string;
  employeeCode: string;
  referenceNumber: string;
  eventType: AttendanceEventType;
  attendanceDate: string;
  serverTimestampIso: string;
  officeName: string;
  latitude: number;
  longitude: number;
  distanceMeters: number;
  accuracyMeters: number;
  ipAddress: string;
  deviceInfo: string;
  platform: AttendancePlatform;
  livenessStatus: VerificationOutcomeStatus;
  faceMatchStatus: VerificationOutcomeStatus;
  verificationStatus: VerificationOutcomeStatus;
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * Generates a watermarked JPEG buffer on the backend.
 * Places a compact, high-contrast metadata panel at the bottom edge so the face remains unobstructed.
 * Never modifies the original buffer.
 */
export async function generateWatermarkedEvidence(
  originalBuffer: Buffer,
  meta: WatermarkMetadata,
): Promise<Buffer> {
  const image = sharp(originalBuffer).rotate(); // auto-orient EXIF
  const metadata = await image.metadata();
  const width = Math.max(640, metadata.width || 960);
  const height = Math.max(480, metadata.height || 720);

  const barHeight = Math.max(150, Math.round(height * 0.23));
  const fontSizeTitle = Math.max(14, Math.round(width * 0.02));
  const fontSizeLine = Math.max(11, Math.round(width * 0.0145));
  const padX = Math.round(width * 0.025);
  const startY = height - barHeight + Math.round(barHeight * 0.19);
  const lineGap = Math.round(fontSizeLine * 1.42);

  const eventLabel = meta.eventType === 'CHECK_IN' ? 'CHECK-IN' : 'CHECK-OUT';
  const lines = [
    `${meta.employeeName} (${meta.employeeCode}) • ${eventLabel} • Ref: ${meta.referenceNumber}`,
    `Date: ${meta.attendanceDate} • Server UTC: ${meta.serverTimestampIso}`,
    `Office: ${meta.officeName} • Dist: ${Math.round(meta.distanceMeters)}m • GPS Acc: ±${Math.round(meta.accuracyMeters)}m`,
    `GPS: ${meta.latitude.toFixed(6)}, ${meta.longitude.toFixed(6)} • IP: ${meta.ipAddress}`,
    `Platform: ${meta.platform} (${meta.deviceInfo}) • Liveness: ${meta.livenessStatus} • Face: ${meta.faceMatchStatus} • Status: ${meta.verificationStatus}`,
  ];

  const svg = `
    <svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
      <rect x="0" y="${height - barHeight}" width="${width}" height="${barHeight}" fill="rgba(8, 12, 18, 0.80)" />
      <rect x="0" y="${height - barHeight}" width="${width}" height="3" fill="#00F5A0" />
      <text x="${padX}" y="${startY}" font-family="DejaVu Sans, Arial, sans-serif" font-size="${fontSizeTitle}" font-weight="bold" fill="#00F5A0">
        HAISYS SMART ATTENDANCE VERIFIED EVIDENCE
      </text>
      ${lines
        .map(
          (line, idx) =>
            `<text x="${padX}" y="${startY + (idx + 1) * lineGap}" font-family="DejaVu Sans, Arial, sans-serif" font-size="${fontSizeLine}" fill="#F1F5F9">${escapeXml(line)}</text>`,
        )
        .join('\n')}
    </svg>
  `;

  return image
    .resize({ width, height, fit: 'inside' })
    .composite([{ input: Buffer.from(svg), top: 0, left: 0 }])
    .jpeg({ quality: 88 })
    .toBuffer();
}
