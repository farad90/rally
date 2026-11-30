import { apiFetch } from './client';
import type { SessionUser } from './types';

/* Mirrors api/src/account-deletion/. Deliberately no wrapper for DELETE /me:
 * that anonymizes immediately, with no grace period. */

export type DeletionReasonCode = 'not_useful' | 'privacy_concern' | 'found_alternative' | 'other';
export type DeletionAction = 'deactivate' | 'full_delete';

export function submitDeletionFeedback(body: {
  reasonCode: DeletionReasonCode;
  reasonText?: string;
  action: DeletionAction;
}): Promise<unknown> {
  return apiFetch('/account/deletion/feedback', { method: 'POST', body });
}

export function deactivateAccount(): Promise<SessionUser> {
  return apiFetch('/account/deactivate', { method: 'POST' });
}

export function requestDeletion(confirmationText: string): Promise<SessionUser> {
  return apiFetch('/account/request-deletion', { method: 'POST', body: { confirmationText } });
}

export function cancelDeletion(): Promise<SessionUser> {
  return apiFetch('/account/cancel-deletion', { method: 'POST' });
}
