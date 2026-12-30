export class ApiError extends Error {
  status: number
  details?: unknown

  constructor(message: string, status: number, details?: unknown) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.details = details
  }
}

export interface ApiFetchOptions extends Omit<RequestInit, 'body'> {
  body?: unknown
}

/**
 * Standardized HTTP client for HAISYS API routes.
 * Automatically serializes JSON bodies (preserving FormData), parses JSON responses,
 * and throws typed ApiError instances on non-2xx responses.
 */
export async function apiFetch<T = unknown>(url: string, options: ApiFetchOptions = {}): Promise<T> {
  const { body, headers: customHeaders, ...rest } = options
  const headers = new Headers(customHeaders)

  let finalBody: BodyInit | undefined
  if (body instanceof FormData || typeof body === 'string' || body instanceof Blob) {
    finalBody = body as BodyInit
  } else if (body !== undefined) {
    if (!headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json')
    }
    finalBody = JSON.stringify(body)
  }

  const res = await fetch(url, {
    ...rest,
    headers,
    body: finalBody,
  })

  const text = await res.text()
  let parsed: any = null
  if (text) {
    try {
      parsed = JSON.parse(text)
    } catch {
      parsed = text
    }
  }

  if (!res.ok) {
    const message =
      (parsed && typeof parsed === 'object' && (parsed.detail || parsed.error || parsed.message)) ||
      `Request failed with status ${res.status}`
    throw new ApiError(String(message), res.status, parsed)
  }

  return parsed as T
}
