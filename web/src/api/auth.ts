import { apiFetch } from './client';
import type { AuthResult, TokenPair } from './types';

export function requestOtp(identifier: string): Promise<{ devCode?: string }> {
  return apiFetch('/auth/otp/request', {
    method: 'POST',
    auth: false,
    body: { method: 'email', identifier, requireExistingAccount: false },
  });
}

export function signup(input: {
  email: string;
  name: string;
  password: string;
  code: string;
}): Promise<AuthResult> {
  return apiFetch('/auth/signup', {
    method: 'POST',
    auth: false,
    body: { method: 'email', ...input, locale: 'fa' },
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
