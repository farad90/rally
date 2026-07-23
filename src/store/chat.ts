/**
 * Rally chat store — Stage 7.5. Conversations/messages are now backed by
 * the real backend (api/src/chat/): fetched lists get MERGED into local
 * state rather than replacing it outright, because Partner Finder's group-
 * conversation creation (`acceptApplicant`, below) stays entirely local —
 * there is no `PartnerRequest` model or endpoint on the backend at all
 * (confirmed: not in the Prisma schema, not in FRONTEND-DONE.md's backend
 * contract list either — Partner Finder was always documented as "fully
 * client-side/mock", v2.2 doesn't scope it as Telegram/backend work
 * either). Replacing the whole array on every fetch would wipe those
 * locally-created demo threads out of the inbox the next time it refreshes.
 *
 * `createChallenge`/`respondToChallenge`/`pendingChallenges`/`hasConflict`
 * are DEFERRED to Stage 7.5 deliverable 4, not wired here — discovered
 * while implementing this file, not assumed upfront. A real Challenge is
 * scoped to a ladder Stage's Entry ids (`POST /stages/:stageId/challenges
 * {challengerEntryId, challengedEntryId}`), not a bare opponent user id;
 * `app/challenge/pick-opponent.tsx`'s flat mock OPPONENTS list has no
 * concept of "which competition/stage" at all. Wiring this properly needs
 * deliverable 4's real ladder Entry data (a real ladder view, not a global
 * player picker) — see WIRING-PROGRESS.md. `hasConflict`'s `BUSY_SLOTS`
 * demo is dropped outright (see below) rather than deferred — it has no
 * real backend counterpart to defer TO (no venue-booking-conflict
 * endpoint exists anywhere in the API surface).
 */
import { create } from 'zustand';
import { MatchFormat, PartnerRequest, SportId } from '@/types/engine';
import { apiFetch } from '@/api/client';
import { VenueAvailability, VisibleProfile, WireConversation, WireMessage } from '@/api/types';
import { useAuthStore } from '@/store/auth';

export interface Opponent {
  id: string;
  name: string;
  initials: string;
  tone: string;
  rank: number;
}

// MOCK — no real user-directory/search endpoint exists yet (Explore's own
// universal search has the same gap, per FRONTEND-DONE.md — never built in
// Stage 7 either). Picking "who to challenge/report a friendly match
// against" from this flat list therefore can't resolve to a real backend
// user id; app/challenge/pick-opponent.tsx stays a clearly-mocked demo
// picker until a real directory exists. This is a genuine, documented gap,
// not silently papered over.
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
 * Contact registry — local display-info cache. Ladder challenge dms
 * resolve the other party via findOpponent (mock, see above). Coach dms
 * and Partner Finder groups involve people who may not be in OPPONENTS;
 * explore.tsx registers them at module load. Stage 7.5 addition:
 * `resolveContact` also fills this from a REAL user's public profile
 * (`GET /users/:id/profile`, always includes name/initials/tone in every
 * visibility tier) the first time a real conversation references an id
 * this registry doesn't recognize — so a real dm/challenge thread renders
 * a name instead of crashing on `findPerson(id)!`.
 */
export interface Contact { id: string; name: string; initials: string; tone: string; }
const EXTRA_CONTACTS: Record<string, Contact> = {};
export function registerContacts(contacts: Contact[]) {
  contacts.forEach((c) => { EXTRA_CONTACTS[c.id] = c; });
}
export function findPerson(id: string): Contact | undefined {
  return OPPONENTS.find((o) => o.id === id) ?? EXTRA_CONTACTS[id];
}

const contactFetches = new Map<string, Promise<Contact>>();
export async function resolveContact(userId: string): Promise<Contact> {
  const known = findPerson(userId);
  if (known) return known;
  let pending = contactFetches.get(userId);
  if (!pending) {
    pending = apiFetch<VisibleProfile>(`/users/${userId}/profile`).then((profile) => {
      const contact: Contact = { id: profile.id, name: profile.name, initials: profile.initials, tone: profile.tone };
      registerContacts([contact]);
      return contact;
    });
    contactFetches.set(userId, pending);
  }
  return pending;
}
async function resolveContactsFor(conversation: WireConversation): Promise<void> {
  const ids = conversation.opponentId ? [conversation.opponentId] : (conversation.memberIds ?? []);
  await Promise.all(ids.map((id) => resolveContact(id).catch(() => undefined)));
}

export interface Venue { id: string; name: string; courts: string[]; }
export const VENUES: Venue[] = [
  { id: 'v1', name: 'Riverside Racket Club', courts: ['Court 1', 'Court 2'] },
  { id: 'v2', name: 'Club Pinehurst', courts: ['Court 1', 'Court 2', 'Court 3'] },
  { id: 'v3', name: 'Bayview Courts', courts: ['Court A', 'Court B'] },
];

export function slotDate(dayOffset: number, hour: number): Date {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + dayOffset);
  d.setHours(hour, 0, 0, 0);
  return d;
}

/** YYYY-MM-DD in local time — matches the calendar day slotDate() lands on. */
function isoDate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/**
 * Stage 8 deliverable 1 — real court/time conflict-check, replacing the
 * `hasConflict`/`BUSY_SLOTS` mock dropped at Stage 7.5 (no real endpoint
 * existed then to defer to). Busy slots are keyed by local hour, matching
 * `slotDate`'s local-time construction.
 */
export async function fetchVenueAvailability(
  venueId: string,
  dayOffset: number,
): Promise<VenueAvailability> {
  const date = isoDate(slotDate(dayOffset, 0));
  return apiFetch<VenueAvailability>(
    `/venues/${venueId}/availability?date=${date}`,
    { auth: false },
  );
}

export interface SetScore { you: number; opp: number; }
export interface ScheduleSlot { dayOffset: number; hour: number; venueId: string; court: string; }

/** DEFERRED to deliverable 4 — see file header. Unchanged from Stage 4/5. */
export interface PendingChallenge {
  id: string;
  opponentId: string;
  createdAt: number;
}

export type ConversationType = 'dm' | 'group' | 'competition' | 'club' | 'event' | 'marketplace-thread';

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

export interface SystemMessage { key: string; params?: Record<string, unknown>; }

/** Additive vs. Stage 4/5: 'text' and 'training_request' are real wire
 *  values (api/src/chat/mappers.ts's WireMessage.kind) with no frontend
 *  UI yet for 'text' (no free-text composer exists — no send endpoint for
 *  it either, matches the "structured messages only" v2 design, not a
 *  gap). 'training_request' gets TrainingRequestBubble below (Coach doc
 *  §5), wired here even though its trigger (deliverable 5d's "Request to
 *  train" button) doesn't exist yet — safe to ship ahead of its trigger. */
export type MessageKind = 'text' | 'schedule_proposal' | 'score_submission' | 'system' | 'training_request';

export interface TrainingRequest { relationshipId: string; status: 'pending' | 'accepted' | 'declined'; }

export interface Message {
  id: string;
  conversationId: string;
  kind: MessageKind;
  createdAt: number;
  schedule?: ScheduleProposal;
  score?: ScoreSubmission;
  system?: SystemMessage;
  training?: TrainingRequest;
}

export function latestMessage(messages: Message[], conversationId: string): Message | undefined {
  return messages
    .filter((m) => m.conversationId === conversationId)
    .sort((a, b) => b.createdAt - a.createdAt)[0];
}

function toMessage(wire: WireMessage): Message {
  return wire as Message; // field-for-field identical shape (src/api/types.ts's WireMessage)
}
function toConversation(wire: WireConversation): Conversation {
  return wire as Conversation; // field-for-field identical shape
}

function upsertConversation(list: Conversation[], next: Conversation): Conversation[] {
  const i = list.findIndex((c) => c.id === next.id);
  if (i === -1) return [next, ...list];
  const copy = [...list]; copy[i] = next; return copy;
}
function mergeConversations(existing: Conversation[], fetched: Conversation[]): Conversation[] {
  const fetchedIds = new Set(fetched.map((c) => c.id));
  const localOnly = existing.filter((c) => !fetchedIds.has(c.id));
  return [...fetched, ...localOnly];
}
function upsertMessage(list: Message[], next: Message): Message[] {
  const i = list.findIndex((m) => m.id === next.id);
  if (i === -1) return [...list, next];
  const copy = [...list]; copy[i] = next; return copy;
}
function replaceMessagesForConversation(existing: Message[], conversationId: string, fetched: Message[]): Message[] {
  const others = existing.filter((m) => m.conversationId !== conversationId);
  return [...others, ...fetched];
}

const SEED_PARTNER_REQUESTS: PartnerRequest[] = [
  { id: 'pr1', creatorId: 'p6', sport: 'tennis', levelMin: 4, levelMax: 5, dayOffset: 2, hour: 18, venueId: 'v1', format: 'singles', playersNeeded: 1, applicantIds: [], acceptedIds: [], status: 'open', createdAt: Date.now() },
  { id: 'pr2', creatorId: 'p3', sport: 'padel', levelMin: 3, levelMax: 4, dayOffset: 1, hour: 9, venueId: 'v3', format: 'doubles', playersNeeded: 2, applicantIds: [], acceptedIds: [], status: 'open', createdAt: Date.now() },
  { id: 'pr3', creatorId: 'p7', sport: 'padel', levelMin: 2.5, levelMax: 3.5, dayOffset: 4, hour: 17, venueId: 'v2', format: 'doubles', playersNeeded: 1, applicantIds: [], acceptedIds: [], status: 'open', createdAt: Date.now() },
];

interface ChatState {
  /** DEFERRED to deliverable 4 — see file header comment. */
  pendingChallenges: PendingChallenge[];
  conversations: Conversation[];
  messages: Message[];
  partnerRequests: PartnerRequest[];

  fetchConversations: () => Promise<void>;
  fetchMessages: (conversationId: string) => Promise<void>;

  /** DEFERRED to deliverable 4 — unchanged local-mock behavior for now. */
  createChallenge: (opponentId: string) => string;
  /** DEFERRED to deliverable 4 — unchanged local-mock behavior for now. */
  respondToChallenge: (id: string, accepted: boolean) => void;

  proposeSchedule: (conversationId: string, slot: ScheduleSlot) => Promise<void>;

  postScore: (conversationId: string, sets: SetScore[]) => Promise<void>;
  reportAdHocMatch: (opponent: Contact, sets: SetScore[]) => Promise<string>;
  confirmScore: (conversationId: string, messageId: string) => Promise<void>;

  respondToTraining: (conversationId: string, relationshipId: string, accept: boolean) => Promise<void>;

  /** Plain dm, no gate (coach doc §5: "Contact coach... opens/reuses a dm"). */
  openOrCreateDm: (contact: Contact) => Promise<string>;

  createPartnerRequest: (data: {
    sport: SportId; levelMin: number; levelMax: number; dayOffset: number; hour: number;
    venueId: string; format: MatchFormat; playersNeeded: number;
  }) => string;
  applyToPartnerRequest: (requestId: string) => void;
  simulateApplicant: (requestId: string) => void;
  acceptApplicant: (requestId: string, applicantId: string) => void;
}

function scoreToWin(sets: SetScore[]): boolean {
  return sets.filter((s) => s.you > s.opp).length > sets.filter((s) => s.opp > s.you).length;
}
function myId(): string {
  return useAuthStore.getState().user?.id ?? 'me';
}

export const useChatStore = create<ChatState>((set, get) => ({
  pendingChallenges: [],
  conversations: [],
  messages: [],
  partnerRequests: SEED_PARTNER_REQUESTS,

  fetchConversations: async () => {
    const wire = await apiFetch<WireConversation[]>('/conversations');
    await Promise.all(wire.map(resolveContactsFor));
    set((s) => ({ conversations: mergeConversations(s.conversations, wire.map(toConversation)) }));
  },

  fetchMessages: async (conversationId) => {
    const wire = await apiFetch<WireMessage[]>(`/conversations/${conversationId}/messages`);
    set((s) => ({ messages: replaceMessagesForConversation(s.messages, conversationId, wire.map(toMessage)) }));
  },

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

  proposeSchedule: async (conversationId, slot) => {
    const wire = await apiFetch<WireMessage>(`/conversations/${conversationId}/messages/schedule`, {
      method: 'POST', body: slot,
    });
    set((s) => ({ messages: upsertMessage(s.messages, toMessage(wire)) }));
  },

  postScore: async (conversationId, sets) => {
    const wire = await apiFetch<WireMessage>(`/conversations/${conversationId}/messages/score`, {
      method: 'POST', body: { sets },
    });
    set((s) => ({ messages: upsertMessage(s.messages, toMessage(wire)) }));
  },

  reportAdHocMatch: async (opponent, sets) => {
    const conversationId = await get().openOrCreateDm(opponent);
    await get().postScore(conversationId, sets);
    return conversationId;
  },

  confirmScore: async (conversationId, messageId) => {
    const wire = await apiFetch<WireMessage>(`/conversations/${conversationId}/messages/score/${messageId}/confirm`, {
      method: 'POST',
    });
    set((s) => ({ messages: upsertMessage(s.messages, toMessage(wire)) }));
  },

  respondToTraining: async (conversationId, relationshipId, accept) => {
    await apiFetch(`/relationships/${relationshipId}/${accept ? 'accept' : 'decline'}`, { method: 'POST' });
    // No dedicated "confirm this message" endpoint for training_request
    // (unlike score) — the backend updates the message + posts a system
    // line as a side effect of the relationship accept/decline, so refetch.
    await get().fetchMessages(conversationId);
  },

  openOrCreateDm: async (contact) => {
    registerContacts([contact]);
    const wire = await apiFetch<WireConversation>('/conversations/dm', {
      method: 'POST', body: { targetUserId: contact.id },
    });
    const conversation = toConversation(wire);
    set((s) => ({ conversations: upsertConversation(s.conversations, conversation) }));
    return conversation.id;
  },

  createPartnerRequest: (data) => {
    const id = `pr_${Date.now()}`;
    set((s) => ({
      partnerRequests: [
        { id, creatorId: myId(), applicantIds: [], acceptedIds: [], status: 'open', createdAt: Date.now(), ...data },
        ...s.partnerRequests,
      ],
    }));
    return id;
  },

  applyToPartnerRequest: (requestId) => {
    const me = myId();
    set((s) => ({
      partnerRequests: s.partnerRequests.map((r) =>
        r.id === requestId && !r.applicantIds.includes(me)
          ? { ...r, applicantIds: [...r.applicantIds, me] }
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

    const me = myId();
    const memberIds = Array.from(new Set([request.creatorId, ...acceptedIds])).filter((id) => id !== me);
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
