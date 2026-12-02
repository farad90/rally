import { apiFetch } from './client';

/** A saved participant without an account — only ever the caller's own. */
export interface GuestPlayer {
  id: string;
  name: string;
  nameEn: string | null;
  phone: string | null;
  avatarUrl: string | null;
  createdAt: string;
}

export function getGuestPlayers(): Promise<GuestPlayer[]> {
  return apiFetch('/guest-players');
}

/** '' removes the English name. */
export function setGuestNameEn(id: string, nameEn: string): Promise<GuestPlayer> {
  return apiFetch(`/guest-players/${id}`, { method: 'PATCH', body: { nameEn } });
}

/** JPG, PNG or WEBP up to 5 MB (the server checks too). */
export function uploadGuestAvatar(id: string, file: File): Promise<GuestPlayer> {
  const form = new FormData();
  form.append('file', file);
  return apiFetch(`/guest-players/${id}/avatar`, { method: 'POST', body: form });
}

export function removeGuestAvatar(id: string): Promise<GuestPlayer> {
  return apiFetch(`/guest-players/${id}/avatar`, { method: 'DELETE' });
}
