import { currentLocale } from '../i18n';
import { apiFetch, ApiError } from './client';
import type { AuthResult, TokenPair } from './types';

export function requestOtp(identifier: string): Promise<{ devCode?: string }> {
  return apiFetch('/auth/otp/request', {
    method: 'POST',
    auth: false,
    body: { method: 'email', identifier, requireExistingAccount: false },
  });
}

/** Email-first signup flow, step 1: does an account already exist for this
 * email? Piggybacks on POST /auth/otp/request's own `requireExistingAccount`
 * check (404 = no account) rather than a dedicated existence endpoint — see
 * CLAUDE.md's auth flow notes. A 404 means "free to sign up"; any other
 * outcome (200, or a non-404 error) is treated as "exists / try login". */
export async function emailHasAccount(email: string): Promise<boolean> {
  try {
    await apiFetch('/auth/otp/request', {
      method: 'POST',
      auth: false,
      body: { method: 'email', identifier: email, requireExistingAccount: true },
    });
    return true;
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) return false;
    throw e;
  }
}

/** Email-first signup flow, step 1: verify the OTP code without consuming
 * it (POST /auth/otp/verify) — lets the code-entry step confirm the code is
 * right before advancing to step 2, while the same code still completes the
 * real signup() call afterward. */
export function verifyOtp(email: string, code: string): Promise<void> {
  return apiFetch('/auth/otp/verify', {
    method: 'POST',
    auth: false,
    body: { method: 'email', identifier: email, code },
  });
}

export function signup(input: {
  email: string;
  username: string;
  name: string;
  password: string;
  code: string;
}): Promise<AuthResult> {
  return apiFetch('/auth/signup', {
    method: 'POST',
    auth: false,
    body: { method: 'email', ...input, locale: currentLocale().id },
  });
}

export function login(identifier: string, password: string): Promise<AuthResult> {
  return apiFetch('/auth/login', {
    method: 'POST',
    auth: false,
    body: { method: 'email', identifier, password },
  });
}

export function logout(refreshToken: string): Promise<void> {
  return apiFetch('/auth/logout', { method: 'POST', auth: false, body: { refreshToken } });
}

export function requestOtpForLogin(identifier: string): Promise<{ devCode?: string }> {
  return requestOtp(identifier);
}

export type { TokenPair };
