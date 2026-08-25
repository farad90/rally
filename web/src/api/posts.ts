import { apiFetch } from './client';

export function rsvpEvent(eventId: string, status: 'going' | 'notGoing'): Promise<unknown> {
  return apiFetch(`/events/${eventId}/rsvp`, { method: 'POST', body: { status } });
}

export function votePoll(pollId: string, optionIndex: number): Promise<unknown> {
  return apiFetch(`/polls/${pollId}/vote`, { method: 'POST', body: { optionIndex } });
}
