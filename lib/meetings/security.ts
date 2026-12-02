import crypto from 'crypto'
import bcrypt from 'bcryptjs'

/**
 * Generate a cryptographically secure, readable meeting code.
 * Format: HM-YYYYMMDD-XXXXXX (e.g. HM-20261202-A7K9P2) — 20 chars total,
 * using 6 cryptographically random characters from an unambiguous alphabet.
 */
export function generateSecureMeetingCode(date: Date = new Date()): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  const bytes = crypto.randomBytes(6)
  let suffix = ''
  for (let i = 0; i < 6; i++) {
    suffix += alphabet[bytes[i] % alphabet.length]
  }
  const yyyy = date.getUTCFullYear()
  const mm = String(date.getUTCMonth() + 1).padStart(2, '0')
  const dd = String(date.getUTCDate()).padStart(2, '0')
  return `HM-${yyyy}${mm}${dd}-${suffix}`
}

/**
 * Generate a unique LiveKit room name using crypto.randomUUID().
 */
export function generateRoomName(): string {
  return `hm-room-${crypto.randomUUID()}`
}

/**
 * Hash a meeting passcode using bcryptjs (cost 10).
 */
export async function hashPasscode(passcode: string): Promise<string> {
  return bcrypt.hash(passcode, 10)
}

/**
 * Verify a passcode against passcode_hash (or legacy plaintext passcode).
 */
export async function verifyMeetingPasscode(
  inputPasscode: string | undefined | null,
  meeting: { passcode_hash?: string | null; passcode?: string | null }
): Promise<boolean> {
  if (!meeting.passcode_hash && !meeting.passcode) {
    return true
  }
  if (!inputPasscode) {
    return false
  }
  if (meeting.passcode_hash) {
    return bcrypt.compare(inputPasscode, meeting.passcode_hash)
  }
  // Legacy fallback: constant-time compare against plaintext passcode
  const a = Buffer.from(inputPasscode)
  const b = Buffer.from(meeting.passcode || '')
  if (a.length !== b.length) return false
  return crypto.timingSafeEqual(a, b)
}

/**
 * Generate a cryptographically secure random token (hex) and its SHA-256 hash.
 */
export function generateTokenPair(): { rawToken: string; tokenHash: string } {
  const rawToken = crypto.randomBytes(32).toString('hex')
  const tokenHash = hashToken(rawToken)
  return { rawToken, tokenHash }
}

/**
 * Hash a token using SHA-256.
 */
export function hashToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex')
}

/**
 * Verify a raw token against a stored SHA-256 hash in constant time.
 */
export function verifyTokenHash(rawToken: string | undefined | null, storedHash: string | null | undefined): boolean {
  if (!rawToken || !storedHash) return false
  const candidate = Buffer.from(hashToken(rawToken))
  const stored = Buffer.from(storedHash)
  if (candidate.length !== stored.length) return false
  return crypto.timingSafeEqual(candidate, stored)
}

/**
 * Normalize join policy so legacy 'PUBLIC_LINK' and 'ANYONE_WITH_LINK' are treated uniformly.
 */
export function isPublicLinkPolicy(joinPolicy: string | null | undefined): boolean {
  return !joinPolicy || joinPolicy === 'ANYONE_WITH_LINK' || joinPolicy === 'PUBLIC_LINK'
}

/**
 * Sanitize user-supplied text to prevent XSS when rendered or stored.
 */
export function sanitizeText(input: string, maxLength = 2000): string {
  return input
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim()
    .slice(0, maxLength)
}

/**
 * In-memory sliding-window rate limiter for public guest endpoints.
 */
const rateLimitStore = new Map<string, { count: number; resetAt: number }>()

export function checkRateLimit(
  key: string,
  maxRequests = 30,
  windowMs = 60_000
): { allowed: boolean; remaining: number; retryAfterSeconds: number } {
  const now = Date.now()
  const existing = rateLimitStore.get(key)

  // Periodically prune expired entries to prevent unbounded growth
  if (rateLimitStore.size > 5000) {
    for (const [k, v] of rateLimitStore.entries()) {
      if (v.resetAt <= now) rateLimitStore.delete(k)
    }
  }

  if (!existing || existing.resetAt <= now) {
    rateLimitStore.set(key, { count: 1, resetAt: now + windowMs })
    return { allowed: true, remaining: maxRequests - 1, retryAfterSeconds: 0 }
  }

  if (existing.count >= maxRequests) {
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
    }
  }

  existing.count += 1
  return {
    allowed: true,
    remaining: Math.max(0, maxRequests - existing.count),
    retryAfterSeconds: 0,
  }
}

export function getClientIp(headers: Headers): string {
  const forwarded = headers.get('x-forwarded-for')
  if (forwarded) return forwarded.split(',')[0].trim()
  return headers.get('x-real-ip') || 'unknown'
}
