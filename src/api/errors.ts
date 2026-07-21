/**
 * Rally API error shape — Stage 7.5. Two families of failure from the
 * backend (api/src/main.ts has no global exception filter, so these are
 * Nest's own default JSON shapes):
 *   - ValidationPipe (400): { statusCode, message: string[], error }
 *   - Any HttpException (400/401/403/404/409): { statusCode, message: string, error }
 * `status: 0` means the request never reached the server at all (offline,
 * DNS failure, timeout) — callers use this to distinguish "your input was
 * rejected" from "we couldn't talk to the server".
 */
export class ApiError extends Error {
  status: number;
  fieldErrors: string[] | null;

  constructor(status: number, message: string, fieldErrors: string[] | null = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.fieldErrors = fieldErrors;
  }

  get isNetworkError(): boolean {
    return this.status === 0;
  }

  get isValidationError(): boolean {
    return this.status === 400 && !!this.fieldErrors;
  }
}

export async function parseErrorResponse(response: Response): Promise<ApiError> {
  let body: unknown = null;
  try {
    body = await response.json();
  } catch {
    // non-JSON error body — fall through to the generic message below
  }
  const b = body as { message?: string | string[]; error?: string } | null;
  if (Array.isArray(b?.message)) {
    return new ApiError(response.status, b.error ?? 'Bad Request', b.message);
  }
  const message = (typeof b?.message === 'string' && b.message) || response.statusText || `Request failed (${response.status})`;
  return new ApiError(response.status, message, null);
}

export function networkError(cause: unknown): ApiError {
  const message = cause instanceof Error ? cause.message : 'Network request failed';
  return new ApiError(0, message, null);
}
