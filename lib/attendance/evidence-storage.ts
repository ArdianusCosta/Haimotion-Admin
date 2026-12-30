import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import {
  uploadFile as minioUpload,
  getFileStream as minioGetStream,
  deleteFile as minioDelete,
} from '../storage/minio';
import {
  uploadFileGDrive,
  getFileStreamGDrive,
  deleteFileGDrive,
  isGoogleDriveConfigured,
} from '../storage/gdrive';

// Private local storage directory OUTSIDE public/ so attendance photos are never publicly served
const PRIVATE_ATTENDANCE_DIR = path.join(process.cwd(), 'storage', 'private', 'attendance');

function getStorageMode(): 'gdrive' | 'minio' | 'local-private' {
  const driver = process.env.STORAGE_DRIVER;
  if (driver === 'gdrive') return 'gdrive';
  if (driver === 'minio') return 'minio';
  if (driver === 'local') return 'local-private';
  const endpoint = process.env.MINIO_ENDPOINT || 'localhost';
  return endpoint === 'localhost' || endpoint === '127.0.0.1' ? 'local-private' : 'minio';
}

function sanitizeKey(key: string): string {
  const normalized = key.replace(/\\/g, '/').replace(/^\/+/, '');
  if (normalized.includes('..') || normalized.includes('\0')) {
    throw new Error('Invalid private storage key');
  }
  return normalized;
}

export async function storePrivateEvidence(
  buffer: Buffer,
  objectKey: string,
  mimeType: string,
): Promise<string> {
  const safeKey = sanitizeKey(objectKey);
  const mode = getStorageMode();

  if (mode === 'gdrive') {
    if (isGoogleDriveConfigured()) {
      try {
        const fileId = await uploadFileGDrive(buffer, path.basename(safeKey), mimeType, {
          'Content-Type': mimeType,
          'Attendance-Private': 'true',
        });
        return `gdrive:${fileId}`;
      } catch (err) {
        console.warn('[Attendance Evidence] GDrive upload failed, falling back to local-private:', err);
      }
    }
  }

  if (mode === 'minio') {
    await minioUpload(buffer, safeKey, buffer.length, { 'Content-Type': mimeType });
    return `minio:${safeKey}`;
  }

  // local-private
  const fullPath = path.join(PRIVATE_ATTENDANCE_DIR, safeKey);
  const resolvedBase = path.resolve(PRIVATE_ATTENDANCE_DIR);
  const resolvedTarget = path.resolve(fullPath);
  if (!resolvedTarget.startsWith(resolvedBase + path.sep)) {
    throw new Error('Path traversal blocked');
  }
  fs.mkdirSync(path.dirname(resolvedTarget), { recursive: true });
  fs.writeFileSync(resolvedTarget, buffer);
  return `local-private:${safeKey}`;
}

export async function readPrivateEvidenceStream(storageKey: string): Promise<NodeJS.ReadableStream> {
  if (storageKey.startsWith('gdrive:')) {
    return getFileStreamGDrive(storageKey.slice('gdrive:'.length));
  }
  if (storageKey.startsWith('minio:')) {
    return minioGetStream(storageKey.slice('minio:'.length));
  }
  if (storageKey.startsWith('local-private:')) {
    const rel = sanitizeKey(storageKey.slice('local-private:'.length));
    const fullPath = path.resolve(PRIVATE_ATTENDANCE_DIR, rel);
    const resolvedBase = path.resolve(PRIVATE_ATTENDANCE_DIR);
    if (!fullPath.startsWith(resolvedBase + path.sep)) {
      throw new Error('Path traversal blocked');
    }
    if (!fs.existsSync(fullPath)) {
      throw new Error('Evidence file not found');
    }
    return fs.createReadStream(fullPath);
  }
  throw new Error('Unsupported private evidence storage key');
}

export async function readPrivateEvidenceBuffer(storageKey: string): Promise<Buffer> {
  const stream = await readPrivateEvidenceStream(storageKey);
  const chunks: Buffer[] = [];
  for await (const chunk of stream as AsyncIterable<Buffer | string>) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
}

export async function deletePrivateEvidence(storageKey: string): Promise<void> {
  if (storageKey.startsWith('gdrive:')) {
    await deleteFileGDrive(storageKey.slice('gdrive:'.length));
    return;
  }
  if (storageKey.startsWith('minio:')) {
    await minioDelete(storageKey.slice('minio:'.length));
    return;
  }
  if (storageKey.startsWith('local-private:')) {
    const rel = sanitizeKey(storageKey.slice('local-private:'.length));
    const fullPath = path.resolve(PRIVATE_ATTENDANCE_DIR, rel);
    if (fs.existsSync(fullPath)) {
      fs.unlinkSync(fullPath);
    }
  }
}

function getSigningSecret(): string {
  return process.env.BETTER_AUTH_SECRET || process.env.ATTENDANCE_SIGNING_SECRET || 'haisys-attendance-dev-secret';
}

export function createSignedEvidencePath(
  eventId: number,
  variant: 'original' | 'watermarked',
  userId: number,
  ttlSeconds: number = 300,
): string {
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const payload = `${eventId}:${variant}:${userId}:${exp}`;
  const sig = crypto.createHmac('sha256', getSigningSecret()).update(payload).digest('hex');
  return `/api/attendance/evidence/${eventId}?variant=${variant}&uid=${userId}&exp=${exp}&sig=${sig}`;
}

export function verifySignedEvidenceToken(
  eventId: number,
  variant: string,
  uid: number,
  exp: number,
  sig: string,
): boolean {
  if (!Number.isFinite(exp) || Math.floor(Date.now() / 1000) > exp) {
    return false;
  }
  const payload = `${eventId}:${variant}:${uid}:${exp}`;
  const expected = crypto.createHmac('sha256', getSigningSecret()).update(payload).digest('hex');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}
