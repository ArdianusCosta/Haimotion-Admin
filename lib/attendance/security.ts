import crypto from 'crypto';
import type { NextRequest } from 'next/server';

const MAX_PHOTO_BYTES = 8 * 1024 * 1024; // 8 MB
const ALLOWED_IMAGE_MIME = new Set(['image/jpeg', 'image/png', 'image/webp']);

/**
 * Extracts client IP safely. Only trusts X-Forwarded-For / X-Real-IP when the immediate
 * request comes from a configured trusted proxy (TRUSTED_PROXY_IPS env var, comma-separated).
 */
export function extractTrustedClientIp(req: NextRequest): string {
  const trustedProxies = (process.env.TRUSTED_PROXY_IPS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const directIp = (req as any).ip as string | undefined;
  const xff = req.headers.get('x-forwarded-for');
  const xRealIp = req.headers.get('x-real-ip');

  // Trust forwarded headers only if explicitly configured or running behind a trusted reverse proxy
  const trustProxy =
    process.env.TRUST_PROXY === 'true' ||
    (directIp && trustedProxies.includes(directIp));

  if (trustProxy) {
    if (xff) {
      const first = xff.split(',')[0]?.trim();
      if (first) return first.slice(0, 64);
    }
    if (xRealIp) {
      return xRealIp.trim().slice(0, 64);
    }
  }

  return (directIp || 'unknown').slice(0, 64);
}

/**
 * Simple sliding-window rate limiter per key (user + action).
 */
const rateLimitStore = new Map<string, number[]>();

export function checkRateLimit(
  key: string,
  maxRequests: number,
  windowMs: number,
): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const cutoff = now - windowMs;
  const timestamps = (rateLimitStore.get(key) || []).filter((t) => t > cutoff);

  if (timestamps.length >= maxRequests) {
    const oldest = timestamps[0] || now;
    const retryAfterSec = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    rateLimitStore.set(key, timestamps);
    return { allowed: false, retryAfterSec };
  }

  timestamps.push(now);
  rateLimitStore.set(key, timestamps);
  return { allowed: true, retryAfterSec: 0 };
}

/**
 * Validates uploaded selfie buffer by size, declared MIME type, and magic bytes.
 */
export function validateSelfieBuffer(
  buffer: Buffer,
  declaredMimeType: string,
): { valid: boolean; detectedMime: string; error?: string } {
  if (!buffer || buffer.length === 0) {
    return { valid: false, detectedMime: '', error: 'Empty image file.' };
  }
  if (buffer.length > MAX_PHOTO_BYTES) {
    return { valid: false, detectedMime: '', error: 'Image exceeds 8 MB maximum size limit.' };
  }
  if (!ALLOWED_IMAGE_MIME.has(declaredMimeType)) {
    return { valid: false, detectedMime: '', error: 'Unsupported image MIME type. Use JPEG, PNG, or WebP.' };
  }

  // Verify magic bytes
  const isJpeg = buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  const isPng =
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47;
  const isWebp =
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP';

  if (isJpeg) return { valid: true, detectedMime: 'image/jpeg' };
  if (isPng) return { valid: true, detectedMime: 'image/png' };
  if (isWebp) return { valid: true, detectedMime: 'image/webp' };

  return { valid: false, detectedMime: '', error: 'Invalid image file signature.' };
}

export function sha256Hex(buffer: Buffer): string {
  return crypto.createHash('sha256').update(buffer).digest('hex');
}
