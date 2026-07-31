/**
 * Roadmap V2 B12 — real-time delivery over the backend's Socket.IO gateway
 * (api/src/realtime/), replacing chat/notifications' previous poll/
 * refetch-only model. A thin singleton connection, not a store — nothing
 * here is meant to be read reactively, it only ever pushes into
 * useChatStore/useNotificationsStore, the same stores every REST action
 * already writes into (a socket push and a REST response are just two ways
 * the same shapes arrive).
 *
 * Auth uses a dynamic `auth` callback (not a static object) so every
 * (re)connection attempt — including automatic reconnects after a network
 * drop — picks up whatever access token is current in src/api/client.ts's
 * module state at that moment, not whatever was current when
 * connectRealtime() was first called.
 */
import { io, Socket } from 'socket.io-client';
import { apiBaseUrl, getAccessToken } from '@/api/client';
import { useChatStore, toMessage } from '@/store/chat';
import { useNotificationsStore } from '@/store/notifications';
import { NotificationEvent, WireMessage } from '@/api/types';

interface MessageNewPayload {
  conversationId: string;
  message: WireMessage;
}

let socket: Socket | null = null;

export function connectRealtime(): void {
  if (socket) return;
  socket = io(apiBaseUrl(), {
    auth: (cb) => cb({ token: getAccessToken() }),
    transports: ['websocket'],
  });

  socket.on('message:new', (payload: MessageNewPayload) => {
    useChatStore.getState().receiveMessage(toMessage(payload.message));
  });

  socket.on('notification:new', (event: NotificationEvent) => {
    useNotificationsStore.getState().receiveNotification(event);
  });
}

export function disconnectRealtime(): void {
  socket?.disconnect();
  socket = null;
}
