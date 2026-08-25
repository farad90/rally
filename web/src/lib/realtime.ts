/**
 * Real-time delivery over the backend's Socket.IO gateway
 * (api/src/realtime/) — mirrors the mobile app's own src/lib/realtime.ts
 * connection shape exactly (dynamic `auth` callback so a reconnect always
 * picks up whatever access token is current, `websocket`-only transport).
 * Unlike the mobile app (which pushes into a zustand store), this app's
 * notifications are React Query state — a pushed event is written
 * directly into both cached query results via `setQueryData` so the
 * Alerts list and the unread badge update the instant the event arrives,
 * with no extra network round trip.
 */
import { io, Socket } from 'socket.io-client';
import { apiBaseUrl, getAccessToken } from '../api/client';
import type { NotificationEvent } from '../api/types';
import { queryClient } from './queryClient';

let socket: Socket | null = null;

function prepend(event: NotificationEvent) {
  const upsert = (prev: NotificationEvent[] | undefined) => {
    const rest = (prev ?? []).filter((n) => n.id !== event.id);
    return [event, ...rest];
  };
  queryClient.setQueryData<NotificationEvent[]>(['notifications'], upsert);
  queryClient.setQueryData<NotificationEvent[]>(['unread-notifications'], upsert);
}

export function connectRealtime(): void {
  if (socket) return;
  socket = io(apiBaseUrl(), {
    auth: (cb) => cb({ token: getAccessToken() }),
    transports: ['websocket'],
  });

  socket.on('notification:new', (event: NotificationEvent) => {
    prepend(event);
  });
}

export function disconnectRealtime(): void {
  socket?.disconnect();
  socket = null;
}
