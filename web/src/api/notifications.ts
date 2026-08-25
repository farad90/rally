import { apiFetch } from './client';
import type { NotificationEvent } from './types';

export function getNotifications(unreadOnly = false): Promise<NotificationEvent[]> {
  return apiFetch('/me/notifications', { query: { unreadOnly: unreadOnly ? 'true' : undefined } });
}

export function markNotificationRead(id: string): Promise<NotificationEvent | null> {
  return apiFetch(`/me/notifications/${id}/read`, { method: 'POST' });
}
