import { apiFetch } from './client';

/** A saved participant without an account — only ever the caller's own. */
export interface GuestPlayer {
  id: string;
  name: string;
  phone: string | null;
  createdAt: string;
}

export function getGuestPlayers(): Promise<GuestPlayer[]> {
  return apiFetch('/guest-players');
}
