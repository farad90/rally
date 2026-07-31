import { apiFetch } from './client';

export type CoachVerificationStatus = 'unverified' | 'pending' | 'verified' | 'rejected';

export interface CoachVerificationEntry {
  userId: string;
  sportsCoached: Array<{ sport: string; level: number }>;
  experienceYears: number;
  languages: string[];
  venues: string[];
  certifications: string[];
  certificationOnFile: boolean;
  verificationStatus: CoachVerificationStatus;
  verificationNotes: string | null;
  verifiedByUserId: string | null;
  verifiedAt: string | null;
  user: { id: string; name: string; city: string; avatarUrl: string | null };
}

export function searchCoachVerifications(
  status?: CoachVerificationStatus,
): Promise<CoachVerificationEntry[]> {
  const qs = status ? `?status=${status}` : '';
  return apiFetch<CoachVerificationEntry[]>(`/admin/coach-verifications${qs}`);
}

export function getCoachVerification(userId: string): Promise<CoachVerificationEntry> {
  return apiFetch<CoachVerificationEntry>(`/admin/coach-verifications/${userId}`);
}

export function verifyCoach(userId: string, notes?: string): Promise<CoachVerificationEntry> {
  return apiFetch<CoachVerificationEntry>(`/admin/coach-verifications/${userId}/verify`, {
    method: 'POST',
    body: { notes },
  });
}

export function rejectCoach(userId: string, notes: string): Promise<CoachVerificationEntry> {
  return apiFetch<CoachVerificationEntry>(`/admin/coach-verifications/${userId}/reject`, {
    method: 'POST',
    body: { notes },
  });
}
