/**
 * Real notification pipeline store — Stage 8.6+ roadmap item A4. Wraps the
 * already-existing GET/POST /me/notifications endpoints (built with the
 * Activity Engine, never previously consumed by the frontend). Follows
 * src/store/tours.ts's shape: no persistence of its own, always re-fetched
 * from the backend rather than trusting a stale local flag.
 */
import { create } from 'zustand';
import { apiFetch } from '@/api/client';
import { NotificationEvent } from '@/api/types';

interface NotificationsState {
  items: NotificationEvent[];
  loaded: boolean;
  fetchNotifications: (unreadOnly?: boolean) => Promise<void>;
  markRead: (id: string) => Promise<void>;
  /** Roadmap V2 B12 — src/lib/realtime.ts's `notification:new` handler feeds
   *  a live-pushed event in here. Prepended (newest-first, matching
   *  fetchNotifications' own `orderBy: createdAt desc`), de-duped by id in
   *  case a fetch and a socket push race for the same row. */
  receiveNotification: (event: NotificationEvent) => void;
}

export const useNotificationsStore = create<NotificationsState>((set) => ({
  items: [],
  loaded: false,

  fetchNotifications: async (unreadOnly = false) => {
    const items = await apiFetch<NotificationEvent[]>(
      `/me/notifications${unreadOnly ? '?unreadOnly=true' : ''}`,
    );
    set({ items, loaded: true });
  },

  markRead: async (id) => {
    const updated = await apiFetch<NotificationEvent | null>(`/me/notifications/${id}/read`, {
      method: 'POST',
    });
    if (!updated) return;
    set((s) => ({ items: s.items.map((n) => (n.id === id ? updated : n)) }));
  },

  receiveNotification: (event) => {
    set((s) => ({
      items: s.items.some((n) => n.id === event.id)
        ? s.items.map((n) => (n.id === event.id ? event : n))
        : [event, ...s.items],
    }));
  },
}));

export function unreadCount(items: NotificationEvent[]): number {
  return items.filter((n) => n.readAt === null).length;
}
