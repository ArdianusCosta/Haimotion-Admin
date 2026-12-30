import crypto from 'crypto';
import type {
  BiometricEnrollResult,
  BiometricFaceMatchResult,
  BiometricLivenessResult,
} from './types';
import { readPrivateEvidenceBuffer } from './evidence-storage';

export interface EnrollFaceInput {
  employeeId: number;
  employeeCode?: string | null;
  imageBuffer: Buffer;
  mimeType: string;
  platform: 'WEB' | 'ANDROID';
}

export interface VerifyLivenessInput {
  employeeId: number;
  imageBuffer: Buffer;
  mimeType: string;
  platform: 'WEB' | 'ANDROID';
  threshold: number;
}

export interface MatchFaceInput {
  employeeId: number;
  providerSubjectId: string;
  referencePhotoKey?: string | null;
  imageBuffer: Buffer;
  mimeType: string;
  threshold: number;
}

export interface IBiometricProvider {
  readonly name: string;
  isConfigured(): boolean;
  enrollFace(input: EnrollFaceInput): Promise<BiometricEnrollResult>;
  verifyLiveness(input: VerifyLivenessInput): Promise<BiometricLivenessResult>;
  matchFace(input: MatchFaceInput): Promise<BiometricFaceMatchResult>;
}

/**
 * Production HTTP Biometric Provider Adapter.
 * Connects to a configured liveness + face-matching service via BIOMETRIC_PROVIDER_URL.
 * Fails closed with 'Provider Unavailable' if not configured — never fabricates results.
 */
class HttpBiometricProvider implements IBiometricProvider {
  readonly name: string;
  private readonly baseUrl: string;
  private readonly apiKey: string;
  private readonly timeoutMs: number;

  constructor() {
    this.name = process.env.BIOMETRIC_PROVIDER_NAME || 'external-http';
    this.baseUrl = (process.env.BIOMETRIC_PROVIDER_URL || '').replace(/\/+$/, '');
    this.apiKey = process.env.BIOMETRIC_PROVIDER_API_KEY || '';
    this.timeoutMs = Math.max(2000, Number(process.env.BIOMETRIC_TIMEOUT_MS || 10000));
  }

  isConfigured(): boolean {
    return Boolean(this.baseUrl && this.apiKey);
  }

  private async postJson<T>(endpoint: string, body: Record<string, unknown>): Promise<T> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const res = await fetch(`${this.baseUrl}${endpoint}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.apiKey}`,
          'X-Api-Key': this.apiKey,
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      });

      if (!res.ok) {
        const errText = await res.text().catch(() => '');
        throw new Error(`HTTP_${res.status}:${errText.slice(0, 200)}`);
      }
      return (await res.json()) as T;
    } finally {
      clearTimeout(timer);
    }
  }

  async enrollFace(input: EnrollFaceInput): Promise<BiometricEnrollResult> {
    const start = Date.now();
    if (!this.isConfigured()) {
      return {
        status: 'Provider Unavailable',
        enrolled: false,
        providerName: this.name,
        livenessPassed: false,
        qualityScore: null,
        errorCode: 'BIOMETRIC_PROVIDER_NOT_CONFIGURED',
        safeMessage: 'Biometric verification provider is not configured. Contact your administrator.',
        latencyMs: Date.now() - start,
      };
    }

    try {
      const data = await this.postJson<{
        subjectId?: string;
        livenessPassed?: boolean;
        qualityScore?: number;
        requestId?: string;
        enrolled?: boolean;
        errorCode?: string;
      }>('/v1/face/enroll', {
        employeeId: String(input.employeeId),
        employeeCode: input.employeeCode || undefined,
        imageBase64: input.imageBuffer.toString('base64'),
        mimeType: input.mimeType,
        platform: input.platform,
      });

      const latencyMs = Date.now() - start;
      if (!data.enrolled || !data.subjectId || !data.livenessPassed) {
        return {
          status: 'Failed',
          enrolled: false,
          providerName: this.name,
          livenessPassed: Boolean(data.livenessPassed),
          qualityScore: typeof data.qualityScore === 'number' ? data.qualityScore : null,
          providerRequestId: data.requestId,
          errorCode: data.errorCode || 'ENROLLMENT_REJECTED',
          safeMessage: 'Face enrollment failed quality or liveness checks. Please capture a clear live selfie.',
          latencyMs,
        };
      }

      return {
        status: 'Passed',
        enrolled: true,
        providerName: this.name,
        providerSubjectId: data.subjectId,
        livenessPassed: true,
        qualityScore: typeof data.qualityScore === 'number' ? data.qualityScore : null,
        providerRequestId: data.requestId,
        safeMessage: 'Face profile enrolled successfully.',
        latencyMs,
      };
    } catch (err: any) {
      const isTimeout = err?.name === 'AbortError';
      return {
        status: 'Provider Unavailable',
        enrolled: false,
        providerName: this.name,
        livenessPassed: false,
        qualityScore: null,
        errorCode: isTimeout ? 'PROVIDER_TIMEOUT' : 'PROVIDER_ERROR',
        safeMessage: 'Biometric service is temporarily unavailable. Please try again later.',
        latencyMs: Date.now() - start,
      };
    }
  }

  async verifyLiveness(input: VerifyLivenessInput): Promise<BiometricLivenessResult> {
    const start = Date.now();
    if (!this.isConfigured()) {
      return {
        status: 'Provider Unavailable',
        passed: false,
        score: null,
        providerName: this.name,
        errorCode: 'BIOMETRIC_PROVIDER_NOT_CONFIGURED',
        safeMessage: 'Liveness detection provider is not configured. Contact your administrator.',
        latencyMs: Date.now() - start,
      };
    }

    try {
      const data = await this.postJson<{
        passed?: boolean;
        score?: number;
        requestId?: string;
        errorCode?: string;
      }>('/v1/face/liveness', {
        employeeId: String(input.employeeId),
        imageBase64: input.imageBuffer.toString('base64'),
        mimeType: input.mimeType,
        platform: input.platform,
        threshold: input.threshold,
      });

      const latencyMs = Date.now() - start;
      const score = typeof data.score === 'number' ? data.score : null;
      const passed = Boolean(data.passed) && (score === null || score >= input.threshold);

      return {
        status: passed ? 'Passed' : 'Failed',
        passed,
        score,
        providerName: this.name,
        providerRequestId: data.requestId,
        errorCode: passed ? undefined : data.errorCode || 'LIVENESS_FAILED',
        safeMessage: passed
          ? 'Liveness verification passed.'
          : 'Liveness check failed. Please ensure good lighting and look directly at the camera.',
        latencyMs,
      };
    } catch (err: any) {
      const isTimeout = err?.name === 'AbortError';
      return {
        status: 'Provider Unavailable',
        passed: false,
        score: null,
        providerName: this.name,
        errorCode: isTimeout ? 'PROVIDER_TIMEOUT' : 'PROVIDER_ERROR',
        safeMessage: 'Liveness verification service is temporarily unavailable.',
        latencyMs: Date.now() - start,
      };
    }
  }

  async matchFace(input: MatchFaceInput): Promise<BiometricFaceMatchResult> {
    const start = Date.now();
    if (!this.isConfigured()) {
      return {
        status: 'Provider Unavailable',
        matched: false,
        similarityScore: null,
        threshold: input.threshold,
        providerName: this.name,
        errorCode: 'BIOMETRIC_PROVIDER_NOT_CONFIGURED',
        safeMessage: 'Face matching provider is not configured. Contact your administrator.',
        latencyMs: Date.now() - start,
      };
    }

    try {
      const data = await this.postJson<{
        matched?: boolean;
        similarityScore?: number;
        requestId?: string;
        errorCode?: string;
      }>('/v1/face/match', {
        employeeId: String(input.employeeId),
        subjectId: input.providerSubjectId,
        imageBase64: input.imageBuffer.toString('base64'),
        mimeType: input.mimeType,
        threshold: input.threshold,
      });

      const latencyMs = Date.now() - start;
      const score = typeof data.similarityScore === 'number' ? data.similarityScore : null;
      const matched = Boolean(data.matched) && (score === null || score >= input.threshold);

      return {
        status: matched ? 'Passed' : 'Failed',
        matched,
        similarityScore: score,
        threshold: input.threshold,
        providerName: this.name,
        providerRequestId: data.requestId,
        errorCode: matched ? undefined : data.errorCode || 'FACE_MISMATCH',
        safeMessage: matched
          ? 'Face verification matched.'
          : 'Face did not match your registered profile.',
        latencyMs,
      };
    } catch (err: any) {
      const isTimeout = err?.name === 'AbortError';
      return {
        status: 'Provider Unavailable',
        matched: false,
        similarityScore: null,
        threshold: input.threshold,
        providerName: this.name,
        errorCode: isTimeout ? 'PROVIDER_TIMEOUT' : 'PROVIDER_ERROR',
        safeMessage: 'Face matching service is temporarily unavailable.',
        latencyMs: Date.now() - start,
      };
    }
  }
}

/**
 * Built-in Gemini Vision Biometric Provider.
 * Uses configured GEMINI_API_KEYS / GOOGLE_GENERATIVE_AI_API_KEY when no external biometric server is set.
 */
class GeminiBiometricProvider implements IBiometricProvider {
  readonly name = 'gemini-vision';
  private readonly timeoutMs: number;

  constructor() {
    this.timeoutMs = Math.max(5000, Number(process.env.BIOMETRIC_TIMEOUT_MS || 15000));
  }

  private getApiKeys(): string[] {
    const raw = process.env.GEMINI_API_KEYS || process.env.GOOGLE_GENERATIVE_AI_API_KEY || '';
    return raw
      .split(',')
      .map((k) => k.trim())
      .filter(Boolean);
  }

  isConfigured(): boolean {
    return this.getApiKeys().length > 0;
  }

  private async callGeminiJson<T>(
    prompt: string,
    images: Array<{ buffer: Buffer; mimeType: string }>,
  ): Promise<{ data: T; requestId: string }> {
    const keys = this.getApiKeys();
    if (keys.length === 0) {
      throw new Error('GEMINI_NOT_CONFIGURED');
    }

    const models = ['gemini-2.5-flash', 'gemini-flash-latest'];
    const parts: any[] = [{ text: prompt }];
    for (const img of images) {
      parts.push({
        inline_data: {
          mime_type: img.mimeType || 'image/jpeg',
          data: img.buffer.toString('base64'),
        },
      });
    }

    let lastError: Error | null = null;
    for (const model of models) {
      for (const apiKey of keys) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), this.timeoutMs);
        try {
          const res = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                contents: [{ role: 'user', parts }],
                generationConfig: {
                  temperature: 0.1,
                  responseMimeType: 'application/json',
                },
              }),
              signal: controller.signal,
            },
          );

          if (!res.ok) {
            const errText = await res.text().catch(() => '');
            lastError = new Error(`HTTP_${res.status}:${errText.slice(0, 180)}`);
            if (res.status === 429 || res.status === 403 || res.status === 404) {
              continue;
            }
            throw lastError;
          }

          const json = (await res.json()) as any;
          const text = json?.candidates?.[0]?.content?.parts?.[0]?.text;
          if (!text) {
            lastError = new Error('EMPTY_GEMINI_RESPONSE');
            continue;
          }
          const cleaned = String(text).replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
          return {
            data: JSON.parse(cleaned) as T,
            requestId: json?.responseId || `gemini-${crypto.randomUUID().slice(0, 8)}`,
          };
        } catch (err: any) {
          lastError = err;
        } finally {
          clearTimeout(timer);
        }
      }
    }

    throw lastError || new Error('GEMINI_BIOMETRIC_FAILED');
  }

  async enrollFace(input: EnrollFaceInput): Promise<BiometricEnrollResult> {
    const start = Date.now();
    if (!this.isConfigured()) {
      return {
        status: 'Provider Unavailable',
        enrolled: false,
        providerName: this.name,
        livenessPassed: false,
        qualityScore: null,
        errorCode: 'BIOMETRIC_PROVIDER_NOT_CONFIGURED',
        safeMessage: 'Gemini API key is not configured for face verification.',
        latencyMs: Date.now() - start,
      };
    }

    try {
      const { data, requestId } = await this.callGeminiJson<{
        hasFace: boolean;
        isLiveSelfie: boolean;
        qualityScore: number;
        reason?: string;
      }>(
        'Analyze this face registration selfie for an employee attendance system. Return JSON with: {"hasFace": boolean (true if exactly one clear human face is visible), "isLiveSelfie": boolean (true if it appears to be a genuine live camera selfie, false if it is a photo of a phone/monitor screen, printed photo, cartoon, or heavily obscured), "qualityScore": number (0.0 to 1.0), "reason": string (short message in Indonesian if rejected)}.',
        [{ buffer: input.imageBuffer, mimeType: input.mimeType }],
      );

      const latencyMs = Date.now() - start;
      const qualityScore = typeof data.qualityScore === 'number' ? Math.min(1, Math.max(0, data.qualityScore)) : 0.8;
      if (!data.hasFace || !data.isLiveSelfie || qualityScore < 0.4) {
        return {
          status: 'Failed',
          enrolled: false,
          providerName: this.name,
          livenessPassed: Boolean(data.isLiveSelfie),
          qualityScore,
          providerRequestId: requestId,
          errorCode: 'ENROLLMENT_REJECTED',
          safeMessage: data.reason || 'Wajah tidak terlihat jelas atau bukan foto kamera langsung. Silakan ulangi foto.',
          latencyMs,
        };
      }

      return {
        status: 'Passed',
        enrolled: true,
        providerName: this.name,
        providerSubjectId: `gemini-face-${input.employeeId}-${crypto.randomUUID().slice(0, 8)}`,
        livenessPassed: true,
        qualityScore,
        providerRequestId: requestId,
        safeMessage: 'Profil wajah berhasil didaftarkan.',
        latencyMs,
      };
    } catch (err: any) {
      return {
        status: 'Provider Unavailable',
        enrolled: false,
        providerName: this.name,
        livenessPassed: false,
        qualityScore: null,
        errorCode: err?.name === 'AbortError' ? 'PROVIDER_TIMEOUT' : 'PROVIDER_ERROR',
        safeMessage: 'Layanan verifikasi wajah sementara sibuk. Silakan coba lagi.',
        latencyMs: Date.now() - start,
      };
    }
  }

  async verifyLiveness(input: VerifyLivenessInput): Promise<BiometricLivenessResult> {
    const start = Date.now();
    if (!this.isConfigured()) {
      return {
        status: 'Provider Unavailable',
        passed: false,
        score: null,
        providerName: this.name,
        errorCode: 'BIOMETRIC_PROVIDER_NOT_CONFIGURED',
        safeMessage: 'Gemini API key is not configured for liveness check.',
        latencyMs: Date.now() - start,
      };
    }

    try {
      const { data, requestId } = await this.callGeminiJson<{
        passed: boolean;
        score: number;
        reason?: string;
      }>(
        'Perform liveness detection on this attendance selfie. Return JSON: {"passed": boolean (true if this is a live human selfie taken directly by a camera, false if it is a photo of a screen/paper/mask or no clear face), "score": number (0.0 to 1.0 confidence), "reason": string (short Indonesian explanation if failed)}.',
        [{ buffer: input.imageBuffer, mimeType: input.mimeType }],
      );

      const score = typeof data.score === 'number' ? Math.min(1, Math.max(0, data.score)) : 0;
      const passed = Boolean(data.passed) && score >= input.threshold;

      return {
        status: passed ? 'Passed' : 'Failed',
        passed,
        score,
        providerName: this.name,
        providerRequestId: requestId,
        errorCode: passed ? undefined : 'LIVENESS_FAILED',
        safeMessage: passed
          ? 'Liveness verification passed.'
          : data.reason || 'Verifikasi liveness gagal. Pastikan pencahayaan cukup dan hadap langsung ke kamera.',
        latencyMs: Date.now() - start,
      };
    } catch (err: any) {
      return {
        status: 'Provider Unavailable',
        passed: false,
        score: null,
        providerName: this.name,
        errorCode: err?.name === 'AbortError' ? 'PROVIDER_TIMEOUT' : 'PROVIDER_ERROR',
        safeMessage: 'Layanan verifikasi liveness sementara tidak tersedia.',
        latencyMs: Date.now() - start,
      };
    }
  }

  async matchFace(input: MatchFaceInput): Promise<BiometricFaceMatchResult> {
    const start = Date.now();
    if (!this.isConfigured() || !input.referencePhotoKey) {
      return {
        status: 'Provider Unavailable',
        matched: false,
        similarityScore: null,
        threshold: input.threshold,
        providerName: this.name,
        errorCode: 'BIOMETRIC_PROVIDER_NOT_CONFIGURED',
        safeMessage: 'Foto referensi wajah tidak ditemukan atau API belum dikonfigurasi.',
        latencyMs: Date.now() - start,
      };
    }

    try {
      const refBuffer = await readPrivateEvidenceBuffer(input.referencePhotoKey);
      const refMime = input.referencePhotoKey.endsWith('.png') ? 'image/png' : 'image/jpeg';

      const { data, requestId } = await this.callGeminiJson<{
        matched: boolean;
        similarityScore: number;
        reason?: string;
      }>(
        'Compare Image 1 (registered employee reference face) and Image 2 (live attendance selfie). Determine if both images show the SAME person. Return JSON: {"matched": boolean, "similarityScore": number (0.0 to 1.0 facial similarity confidence), "reason": string (short Indonesian explanation if not matched)}.',
        [
          { buffer: refBuffer, mimeType: refMime },
          { buffer: input.imageBuffer, mimeType: input.mimeType },
        ],
      );

      const score = typeof data.similarityScore === 'number' ? Math.min(1, Math.max(0, data.similarityScore)) : 0;
      const matched = Boolean(data.matched) && score >= input.threshold;

      return {
        status: matched ? 'Passed' : 'Failed',
        matched,
        similarityScore: score,
        threshold: input.threshold,
        providerName: this.name,
        providerRequestId: requestId,
        errorCode: matched ? undefined : 'FACE_MISMATCH',
        safeMessage: matched
          ? 'Verifikasi wajah cocok.'
          : data.reason || 'Wajah tidak cocok dengan profil terdaftar.',
        latencyMs: Date.now() - start,
      };
    } catch (err: any) {
      return {
        status: 'Provider Unavailable',
        matched: false,
        similarityScore: null,
        threshold: input.threshold,
        providerName: this.name,
        errorCode: err?.name === 'AbortError' ? 'PROVIDER_TIMEOUT' : 'PROVIDER_ERROR',
        safeMessage: 'Layanan pencocokan wajah sementara tidak tersedia.',
        latencyMs: Date.now() - start,
      };
    }
  }
}

let cachedProvider: IBiometricProvider | null = null;

function isRealExternalBiometricConfigured(): boolean {
  const url = (process.env.BIOMETRIC_PROVIDER_URL || '').trim();
  const key = (process.env.BIOMETRIC_PROVIDER_API_KEY || '').trim();
  if (!url || !key) return false;
  if (url.includes('biometric-service.internal') || key === 'your-secret-api-key') return false;
  return true;
}

export function getBiometricProvider(): IBiometricProvider {
  if (!cachedProvider) {
    if (isRealExternalBiometricConfigured()) {
      cachedProvider = new HttpBiometricProvider();
    } else {
      const gemini = new GeminiBiometricProvider();
      cachedProvider = gemini.isConfigured() ? gemini : new HttpBiometricProvider();
    }
  }
  return cachedProvider;
}

export function getBiometricProviderHealth() {
  const provider = getBiometricProvider();
  return {
    providerName: provider.name,
    configured: provider.isConfigured(),
    timeoutMs: Math.max(2000, Number(process.env.BIOMETRIC_TIMEOUT_MS || 10000)),
  };
}
