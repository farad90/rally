/**
 * Rally Competition Engine store — Stage 7.5 deliverable 4b. Backs the
 * real ladder view + Competitions tab sections + challenge issuing.
 * `mine`/`myChallenges` come from the two minimal aggregate endpoints
 * added in deliverable 4a (`GET /me/competitions`, `GET /me/challenges`);
 * `byId` is a fetch-and-cache map for `GET /competitions/:id` detail
 * (standings/entries/fixtures), fetched lazily when a card is expanded
 * rather than eagerly for every item in `mine`.
 */
import { create } from 'zustand';
import { apiFetch } from '@/api/client';
import { CharterData, Challenge, Competition, MyChallengeSummary, MyCompetitionSummary } from '@/api/types';

interface CompetitionsState {
  mine: MyCompetitionSummary[];
  myChallenges: MyChallengeSummary[];
  byId: Record<string, Competition>;
  charterByCompetitionId: Record<string, CharterData>;
  challengeableByStage: Record<string, string[]>; // `${stageId}:${entryId}` -> challengeable entry ids

  fetchMine: () => Promise<void>;
  fetchMyChallenges: (status?: string) => Promise<void>;
  fetchCompetition: (id: string) => Promise<Competition>;
  fetchCharter: (competitionId: string) => Promise<CharterData>;
  fetchChallengeable: (stageId: string, entryId: string) => Promise<string[]>;
  issueChallenge: (stageId: string, challengerEntryId: string, challengedEntryId: string) => Promise<Challenge>;
  respondToChallenge: (challengeId: string, accept: boolean) => Promise<Challenge>;
  createCompetition: (dto: Record<string, unknown>) => Promise<Competition>;
  // Stage 8.8 B2 — organizer-only management actions, each followed by a
  // fresh fetchCompetition by the caller so the detail screen reflects the
  // new Stage(s) these create.
  closeBoxLeagueCycle: (competitionId: string) => Promise<void>;
  advanceToKnockout: (stageId: string, advancingPerGroup: number) => Promise<void>;
  endLadderCycle: (stageId: string, topN: number) => Promise<void>;
  // Stage 8.9 — registration join/leave/approve/decline/invite. Same
  // "mutate, caller refetches via onChanged" convention as the actions
  // above.
  joinCompetition: (competitionId: string) => Promise<void>;
  leaveCompetition: (competitionId: string) => Promise<void>;
  approveRegistration: (competitionId: string, entryId: string) => Promise<void>;
  declineRegistration: (competitionId: string, entryId: string) => Promise<void>;
  inviteToCompetition: (competitionId: string, userId: string) => Promise<void>;
  // Stage 8.9 item 2 — non-ladder score reporting. The generic
  // POST /fixtures/:id/result[/confirm|/dispute] endpoints already
  // existed (Stage 7, used by the ladder chat flow) — these are simply
  // the first non-chat call sites for them.
  submitFixtureResult: (fixtureId: string, sets: { you: number; opp: number }[]) => Promise<void>;
  confirmFixtureResult: (fixtureId: string) => Promise<void>;
  disputeFixtureResult: (fixtureId: string) => Promise<void>;
  // Stage 8.9 item 2.4 — organizer-only, canonical entryA/entryB-relative
  // sets (no "reporter" side, unlike submitFixtureResult's {you,opp}).
  organizerOverrideResult: (fixtureId: string, sets: { a: number; b: number }[]) => Promise<void>;
}

export const useCompetitionsStore = create<CompetitionsState>((set, get) => ({
  mine: [],
  myChallenges: [],
  byId: {},
  charterByCompetitionId: {},
  challengeableByStage: {},

  fetchMine: async () => {
    const mine = await apiFetch<MyCompetitionSummary[]>('/me/competitions');
    set({ mine });
  },

  fetchMyChallenges: async (status) => {
    const path = status ? `/me/challenges?status=${encodeURIComponent(status)}` : '/me/challenges';
    const myChallenges = await apiFetch<MyChallengeSummary[]>(path);
    set({ myChallenges });
  },

  fetchCompetition: async (id) => {
    const competition = await apiFetch<Competition>(`/competitions/${id}`);
    set((s) => ({ byId: { ...s.byId, [id]: competition } }));
    return competition;
  },

  fetchCharter: async (competitionId) => {
    const charter = await apiFetch<CharterData>(`/competitions/${competitionId}/charter`, { auth: false });
    set((s) => ({ charterByCompetitionId: { ...s.charterByCompetitionId, [competitionId]: charter } }));
    return charter;
  },

  fetchChallengeable: async (stageId, entryId) => {
    const ids = await apiFetch<string[]>(`/stages/${stageId}/challengeable?entryId=${encodeURIComponent(entryId)}`);
    set((s) => ({ challengeableByStage: { ...s.challengeableByStage, [`${stageId}:${entryId}`]: ids } }));
    return ids;
  },

  issueChallenge: async (stageId, challengerEntryId, challengedEntryId) => {
    return apiFetch<Challenge>(`/stages/${stageId}/challenges`, {
      method: 'POST',
      body: { challengerEntryId, challengedEntryId },
    });
  },

  respondToChallenge: async (challengeId, accept) => {
    const challenge = await apiFetch<Challenge>(`/challenges/${challengeId}/respond`, {
      method: 'POST',
      body: { accept },
    });
    // Refresh the caller's challenge list so Alerts/Needs-you drop the
    // now-resolved item without a manual local mutation.
    await get().fetchMyChallenges();
    return challenge;
  },

  createCompetition: async (dto) => {
    return apiFetch<Competition>('/competitions', { method: 'POST', body: dto });
  },

  closeBoxLeagueCycle: async (competitionId) => {
    await apiFetch(`/competitions/${competitionId}/box-league/close-cycle`, { method: 'POST', body: {} });
  },
  advanceToKnockout: async (stageId, advancingPerGroup) => {
    await apiFetch(`/competitions/stages/${stageId}/advance-to-knockout`, { method: 'POST', body: { advancingPerGroup } });
  },
  endLadderCycle: async (stageId, topN) => {
    await apiFetch(`/competitions/stages/${stageId}/end-ladder-cycle`, { method: 'POST', body: { topN } });
  },

  joinCompetition: async (competitionId) => {
    await apiFetch(`/competitions/${competitionId}/registration/join`, { method: 'POST', body: {} });
  },
  leaveCompetition: async (competitionId) => {
    await apiFetch(`/competitions/${competitionId}/registration`, { method: 'DELETE' });
  },
  approveRegistration: async (competitionId, entryId) => {
    await apiFetch(`/competitions/${competitionId}/registration/${entryId}/approve`, { method: 'POST', body: {} });
  },
  declineRegistration: async (competitionId, entryId) => {
    await apiFetch(`/competitions/${competitionId}/registration/${entryId}/decline`, { method: 'POST', body: {} });
  },
  inviteToCompetition: async (competitionId, userId) => {
    await apiFetch(`/competitions/${competitionId}/registration/invite`, { method: 'POST', body: { userId } });
  },

  submitFixtureResult: async (fixtureId, sets) => {
    await apiFetch(`/fixtures/${fixtureId}/result`, { method: 'POST', body: { sets } });
  },
  confirmFixtureResult: async (fixtureId) => {
    await apiFetch(`/fixtures/${fixtureId}/result/confirm`, { method: 'POST', body: {} });
  },
  disputeFixtureResult: async (fixtureId) => {
    await apiFetch(`/fixtures/${fixtureId}/result/dispute`, { method: 'POST', body: {} });
  },
  organizerOverrideResult: async (fixtureId, sets) => {
    await apiFetch(`/fixtures/${fixtureId}/result/override`, { method: 'POST', body: { sets } });
  },
}));
