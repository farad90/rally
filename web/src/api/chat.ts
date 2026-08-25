import { apiFetch } from './client';
import type { DmConversation, MessagePage, WireMessage } from './types';

export function openDm(targetUserId: string): Promise<DmConversation> {
  return apiFetch('/conversations/dm', { method: 'POST', body: { targetUserId } });
}

export function getConversation(id: string): Promise<DmConversation> {
  return apiFetch(`/conversations/${id}`);
}

export function getMessages(conversationId: string, before?: string, limit = 50): Promise<MessagePage> {
  return apiFetch(`/conversations/${conversationId}/messages`, { query: { before, limit } });
}

export function proposeFriendlyMatch(
  conversationId: string,
  format: 'singles' | 'doubles',
  acceptanceDeadlineHours: number,
  partnerUserId?: string,
): Promise<WireMessage> {
  return apiFetch(`/conversations/${conversationId}/messages/friendly-match`, {
    method: 'POST',
    body: { format, acceptanceDeadlineHours, ...(partnerUserId ? { partnerUserId } : {}) },
  });
}

export function respondFriendlyMatch(
  conversationId: string,
  messageId: string,
  accept: boolean,
  partnerUserId?: string,
): Promise<WireMessage> {
  return apiFetch(`/conversations/${conversationId}/messages/friendly-match/${messageId}/${accept ? 'accept' : 'decline'}`, {
    method: 'POST',
    body: accept && partnerUserId ? { partnerUserId } : undefined,
  });
}

export function postScore(conversationId: string, sets: Array<{ you: number; opp: number }>): Promise<WireMessage> {
  return apiFetch(`/conversations/${conversationId}/messages/score`, { method: 'POST', body: { sets } });
}

export function confirmScore(conversationId: string, messageId: string): Promise<WireMessage> {
  return apiFetch(`/conversations/${conversationId}/messages/score/${messageId}/confirm`, { method: 'POST' });
}
