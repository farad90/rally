/**
 * Rally chat store — Stage 4, v2 §6. Challenge acceptance auto-provisions
 * a DM conversation (§6.2); scheduling and score reporting are structured
 * messages inside it (§6.3), not standalone screens. One file for the
 * whole domain; new message kinds get APPENDED. Feed-visible names/venues
 * are UGC → never localized.
 *
 * A challenge that hasn't been accepted yet has no conversation (matches
 * the v2 auto-provisioning table: the "Challenge accepted" trigger is
 * what creates the dm) — that pre-accept state lives in pendingChallenges.
 */
import { create } from 'zustand';
import { MatchFormat, PartnerRequest, SportId } from '@/types/engine';

export interface Opponent {
  id: string;
  name: string;
  initials: string;
  tone: string;
  rank: number;
}

export const OPPONENTS: Opponent[] = [
  { id: 'p1', name: 'Sam Ortiz', initials: 'SO', tone: 'a1', rank: 7 },
  { id: 'p2', name: 'Elif Aydın', initials: 'EA', tone: 'a6', rank: 11 },
  { id: 'p3', name: 'Nadia Petrova', initials: 'NP', tone: 'a6', rank: 8 },
  { id: 'p4', name: 'Tomasz Sikora', initials: 'TS', tone: 'a4', rank: 1 },
  { id: 'p5', name: 'Chidi Pham', initials: 'CP', tone: 'a3', rank: 10 },
  { id: 'p6', name: 'Marco Ruiz', initials: 'MR', tone: 'a3', rank: 5 },
  { id: 'p7', name: 'Aisha Rahman', initials: 'AR', tone: 'a5', rank: 3 },
  { id: 'p8', name: 'Jon Beck', initials: 'JB', tone: 'a2', rank: 9 },
];

export function findOpponent(id: string): Opponent | undefined {
  return OPPONENTS.find((o) => o.id === id);
}

/**
 * Contact registry — Stage 5 addition. Ladder challenge dms resolve the
 * other party via findOpponent (unchanged, existing behavior). Coach dms
 * and Partner Finder groups involve people who aren't ladder OPPONENTS
 * (e.g. a coach), so explore.tsx registers them here once at module
 * load; findPerson checks both. Additive only — nothing above changes.
 */
export interface Contact { id: string; name: string; initials: string; tone: string; }
const EXTRA_CONTACTS: Record<string, Contact> = {};
export function registerContacts(contacts: Contact[]) {
  contacts.forEach((c) => { EXTRA_CONTACTS[c.id] = c; });
}
export function findPerson(id: string): Contact | undefined {
  return OPPONENTS.find((o) => o.id === id) ?? EXTRA_CONTACTS[id];
}

export interface Venue { id: string; name: string; courts: string[]; }
export const VENUES: Venue[] = [
  { id: 'v1', name: 'Riverside Racket Club', courts: ['Court 1', 'Court 2'] },
  { id: 'v2', name: 'Club Pinehurst', courts: ['Court 1', 'Court 2', 'Court 3'] },
  { id: 'v3', name: 'Bayview Courts', courts: ['Court A', 'Court B'] },
];

/** A slot already booked by someone else — used to demonstrate the schedule conflict guard. */
export interface BusySlot { venueId: string; court: string; dayOffset: number; hour: number; }
export const BUSY_SLOTS: BusySlot[] = [
  { venueId: 'v2', court: 'Court 2', dayOffset: 1, hour: 18 },
];

export function slotDate(dayOffset: number, hour: number): Date {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + dayOffset);
  d.setHours(hour, 0, 0, 0);
  return d;
}

export interface SetScore { you: number; opp: number; }
export interface ScheduleSlot { dayOffset: number; hour: number; venueId: string; court: string; }

export interface PendingChallenge {
  id: string;
  opponentId: string;
  createdAt: number;
}

export type ConversationType = 'dm' | 'group' | 'competition' | 'club' | 'event' | 'marketplace-thread';

/** v2 doc §6.1: Conversation { type, members, contextRef?, policy }.
 *  Ladder-challenge/ad-hoc-match dms set `opponentId` (unchanged,
 *  existing behavior, resolved via findOpponent). Stage 5 adds group
 *  conversations (Partner Finder acceptance) which set `memberIds`
 *  instead (resolved via findPerson) and an optional `contextRef` for
 *  what the group is about. */
export interface Conversation {
  id: string;
  type: ConversationType;
  opponentId?: string;
  memberIds?: string[];
  contextRef?: { type: string; id: string; name: string };
  createdAt: number;
}

export interface ScheduleProposal {
  status: 'pending' | 'accepted';
  dayOffset?: number;
  hour?: number;
  venueId?: string;
  court?: string;
}

export interface ScoreSubmission {
  status: 'pending' | 'confirmed';
  sets: SetScore[];
  youWon: boolean;
}

/** A quiet system line (e.g. "Group created for your padel match") —
 *  stores a translation key + params, never a frozen rendered string,
 *  so it re-localizes if the viewer's language changes later. */
export interface SystemMessage { key: string; params?: Record<string, unknown>; }

export type MessageKind = 'schedule_proposal' | 'score_submission' | 'system';

export interface Message {
  id: string;
  conversationId: string;
  kind: MessageKind;
  createdAt: number;
  schedule?: ScheduleProposal;
  score?: ScoreSubmission;
  system?: SystemMessage;
}

export function latestMessage(messages: Message[], conversationId: string): Message | undefined {
  return messages
    .filter((m) => m.conversationId === conversationId)
    .sort((a, b) => b.createdAt - a.createdAt)[0];
}

const SEED_PARTNER_REQUESTS: PartnerRequest[] = [
  { id: 'pr1', creatorId: 'p6', sport: 'tennis', levelMin: 4, levelMax: 5, dayOffset: 2, hour: 18, venueId: 'v1', format: 'singles', playersNeeded: 1, applicantIds: [], acceptedIds: [], status: 'open', createdAt: Date.now() },
  { id: 'pr2', creatorId: 'p3', sport: 'padel', levelMin: 3, levelMax: 4, dayOffset: 1, hour: 9, venueId: 'v3', format: 'doubles', playersNeeded: 2, applicantIds: [], acceptedIds: [], status: 'open', createdAt: Date.now() },
  { id: 'pr3', creatorId: 'p7', sport: 'padel', levelMin: 2.5, levelMax: 3.5, dayOffset: 4, hour: 17, venueId: 'v2', format: 'doubles', playersNeeded: 1, applicantIds: [], acceptedIds: [], status: 'open', createdAt: Date.now() },
];

interface ChatState {
  pendingChallenges: PendingChallenge[];
  conversations: Conversation[];
  messages: Message[];
  partnerRequests: PartnerRequest[];

  createChallenge: (opponentId: string) => string;
  respondToChallenge: (id: string, accepted: boolean) => void;

  proposeSchedule: (conversationId: string, slot: ScheduleSlot) => void;
  hasConflict: (slot: ScheduleSlot) => boolean;

  postScore: (conversationId: string, sets: SetScore[]) => void;
  reportAdHocMatch: (opponentId: string, sets: SetScore[]) => string;
  confirmScore: (conversationId: string, messageId: string) => void;

  /** Plain dm, no gate (coach doc §5: "Contact coach... opens/reuses a dm"). */
  openOrCreateDm: (contact: Contact) => string;

  createPartnerRequest: (data: {
    sport: SportId; levelMin: number; levelMax: number; dayOffset: number; hour: number;
    venueId: string; format: MatchFormat; playersNeeded: number;
  }) => string;
  applyToPartnerRequest: (requestId: string) => void;
  /** For a request you created: no real other users exist in this mock,
   *  so this stands in for "someone applied" the same way Stage 4's
   *  "Simulate: opponent accepts" stands in for a real second player. */
  simulateApplicant: (requestId: string) => void;
  /** Accepting the last needed applicant fills the request and
   *  auto-creates the group conversation + a system line (v2 doc §5,
   *  coach doc §5's structured-message pattern) + a calendar-entry stub. */
  acceptApplicant: (requestId: string, applicantId: string) => void;
}

function scoreToWin(sets: SetScore[]): boolean {
  return sets.filter((s) => s.you > s.opp).length > sets.filter((s) => s.opp > s.you).length;
}

export const useChatStore = create<ChatState>((set, get) => ({
  pendingChallenges: [],
  conversations: [],
  messages: [],
  partnerRequests: SEED_PARTNER_REQUESTS,

  createChallenge: (opponentId) => {
    const id = `pc_${Date.now()}`;
    set((s) => ({
      pendingChallenges: [{ id, opponentId, createdAt: Date.now() }, ...s.pendingChallenges],
    }));
    return id;
  },

  respondToChallenge: (id, accepted) => {
    const pending = get().pendingChallenges.find((p) => p.id === id);
    if (!pending) return;
    if (!accepted) {
      set((s) => ({ pendingChallenges: s.pendingChallenges.filter((p) => p.id !== id) }));
      return;
    }
    const conversationId = `conv_${Date.now()}`;
    const messageId = `msg_${Date.now()}`;
    set((s) => ({
      pendingChallenges: s.pendingChallenges.filter((p) => p.id !== id),
      conversations: [
        { id: conversationId, type: 'dm', opponentId: pending.opponentId, createdAt: Date.now() },
        ...s.conversations,
      ],
      messages: [
        ...s.messages,
        { id: messageId, conversationId, kind: 'schedule_proposal', createdAt: Date.now(), schedule: { status: 'pending' } },
      ],
    }));
  },

  hasConflict: (slot) => {
    const takenByOthers = BUSY_SLOTS.some(
      (b) => b.venueId === slot.venueId && b.court === slot.court && b.dayOffset === slot.dayOffset && b.hour === slot.hour
    );
    const takenByYou = get().messages.some(
      (m) => m.kind === 'schedule_proposal' && m.schedule?.status === 'accepted'
        && m.schedule.venueId === slot.venueId && m.schedule.court === slot.court
        && m.schedule.dayOffset === slot.dayOffset && m.schedule.hour === slot.hour
    );
    return takenByOthers || takenByYou;
  },

  proposeSchedule: (conversationId, slot) => {
    set((s) => ({
      messages: s.messages.map((m) =>
        m.conversationId === conversationId && m.kind === 'schedule_proposal'
          ? { ...m, schedule: { status: 'accepted', ...slot } }
          : m
      ),
    }));
  },

  postScore: (conversationId, sets) => {
    const id = `msg_${Date.now()}`;
    set((s) => ({
      messages: [
        ...s.messages,
        { id, conversationId, kind: 'score_submission', createdAt: Date.now(), score: { status: 'pending', sets, youWon: scoreToWin(sets) } },
      ],
    }));
  },

  reportAdHocMatch: (opponentId, sets) => {
    const conversationId = `conv_${Date.now()}`;
    const messageId = `msg_${Date.now()}`;
    set((s) => ({
      conversations: [{ id: conversationId, type: 'dm', opponentId, createdAt: Date.now() }, ...s.conversations],
      messages: [
        ...s.messages,
        { id: messageId, conversationId, kind: 'score_submission', createdAt: Date.now(), score: { status: 'pending', sets, youWon: scoreToWin(sets) } },
      ],
    }));
    return conversationId;
  },

  confirmScore: (conversationId, messageId) => {
    set((s) => ({
      messages: s.messages.map((m) =>
        m.id === messageId && m.conversationId === conversationId && m.score
          ? { ...m, score: { ...m.score, status: 'confirmed' } }
          : m
      ),
    }));
  },

  openOrCreateDm: (contact) => {
    registerContacts([contact]);
    const existing = get().conversations.find((c) => c.type === 'dm' && c.opponentId === contact.id);
    if (existing) return existing.id;
    const conversationId = `conv_${Date.now()}`;
    set((s) => ({
      conversations: [{ id: conversationId, type: 'dm', opponentId: contact.id, createdAt: Date.now() }, ...s.conversations],
    }));
    return conversationId;
  },

  createPartnerRequest: (data) => {
    const id = `pr_${Date.now()}`;
    set((s) => ({
      partnerRequests: [
        { id, creatorId: 'me', applicantIds: [], acceptedIds: [], status: 'open', createdAt: Date.now(), ...data },
        ...s.partnerRequests,
      ],
    }));
    return id;
  },

  applyToPartnerRequest: (requestId) => {
    set((s) => ({
      partnerRequests: s.partnerRequests.map((r) =>
        r.id === requestId && !r.applicantIds.includes('me')
          ? { ...r, applicantIds: [...r.applicantIds, 'me'] }
          : r
      ),
    }));
  },

  simulateApplicant: (requestId) => {
    const request = get().partnerRequests.find((r) => r.id === requestId);
    if (!request) return;
    const taken = new Set([request.creatorId, ...request.applicantIds, ...request.acceptedIds]);
    const candidate = OPPONENTS.find((o) => !taken.has(o.id));
    if (!candidate) return;
    set((s) => ({
      partnerRequests: s.partnerRequests.map((r) =>
        r.id === requestId ? { ...r, applicantIds: [...r.applicantIds, candidate.id] } : r
      ),
    }));
  },

  acceptApplicant: (requestId, applicantId) => {
    const request = get().partnerRequests.find((r) => r.id === requestId);
    if (!request) return;
    const acceptedIds = [...request.acceptedIds, applicantId];
    const filled = acceptedIds.length >= request.playersNeeded;

    set((s) => ({
      partnerRequests: s.partnerRequests.map((r) =>
        r.id === requestId ? { ...r, acceptedIds, status: filled ? 'filled' : 'open', calendarAdded: filled || r.calendarAdded } : r
      ),
    }));

    if (!filled) return;

    const memberIds = Array.from(new Set([request.creatorId, ...acceptedIds])).filter((id) => id !== 'me');
    const conversationId = `conv_${Date.now()}`;
    const messageId = `msg_${Date.now()}`;
    set((s) => ({
      conversations: [
        {
          id: conversationId, type: 'group', memberIds, createdAt: Date.now(),
          contextRef: { type: 'partner_request', id: requestId, name: '' },
        },
        ...s.conversations,
      ],
      messages: [
        ...s.messages,
        { id: messageId, conversationId, kind: 'system', createdAt: Date.now(), system: { key: 'partner_group_created' } },
      ],
    }));
  },
}));
