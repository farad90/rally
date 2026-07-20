/**
 * Rally activity store — Stage 4. Drives the challenge → schedule → score
 * lifecycle with local state (Zustand). One file for the whole domain;
 * new lifecycle stages get APPENDED. Feed-visible names/venues are UGC
 * → never localized.
 */
import { create } from 'zustand';

export const LADDER_NAME = 'Metro Singles Ladder';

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

export type Stage = 'challenge_pending' | 'challenge_accepted' | 'scheduled' | 'confirmed';

export interface SetScore { you: number; opp: number; }

export interface ActivityItem {
  id: string;
  opponentId: string;
  stage: Stage;
  createdAt: number;
  dayOffset?: number;
  hour?: number;
  venueId?: string;
  court?: string;
  sets?: SetScore[];
  youWon?: boolean;
}

interface ActivityState {
  items: ActivityItem[];
  createChallenge: (opponentId: string) => string;
  startAdHocMatch: (opponentId: string) => string;
  respondToChallenge: (id: string, accepted: boolean) => void;
  scheduleMatch: (id: string, slot: { dayOffset: number; hour: number; venueId: string; court: string }) => void;
  reportScore: (id: string, sets: SetScore[]) => void;
  confirmScore: (id: string) => void;
  hasConflict: (slot: { dayOffset: number; hour: number; venueId: string; court: string }) => boolean;
}

export const useActivityStore = create<ActivityState>((set, get) => ({
  items: [],

  createChallenge: (opponentId) => {
    const id = `ch_${Date.now()}`;
    set((s) => ({
      items: [
        { id, opponentId, stage: 'challenge_pending', createdAt: Date.now() },
        ...s.items,
      ],
    }));
    return id;
  },

  startAdHocMatch: (opponentId) => {
    const id = `ch_${Date.now()}`;
    const now = new Date();
    set((s) => ({
      items: [
        {
          id, opponentId, stage: 'scheduled', createdAt: Date.now(),
          dayOffset: 0, hour: now.getHours(), venueId: 'v1', court: 'Court 1',
        },
        ...s.items,
      ],
    }));
    return id;
  },

  respondToChallenge: (id, accepted) => {
    set((s) => ({
      items: accepted
        ? s.items.map((it) => (it.id === id ? { ...it, stage: 'challenge_accepted' } : it))
        : s.items.filter((it) => it.id !== id),
    }));
  },

  hasConflict: (slot) => {
    const takenByOthers = BUSY_SLOTS.some(
      (b) => b.venueId === slot.venueId && b.court === slot.court && b.dayOffset === slot.dayOffset && b.hour === slot.hour
    );
    const takenByYou = get().items.some(
      (it) => it.stage === 'scheduled' && it.venueId === slot.venueId && it.court === slot.court
        && it.dayOffset === slot.dayOffset && it.hour === slot.hour
    );
    return takenByOthers || takenByYou;
  },

  scheduleMatch: (id, slot) => {
    set((s) => ({
      items: s.items.map((it) => (it.id === id ? { ...it, stage: 'scheduled', ...slot } : it)),
    }));
  },

  reportScore: (id, sets) => {
    const youWon = sets.filter((s) => s.you > s.opp).length > sets.filter((s) => s.opp > s.you).length;
    set((s) => ({
      items: s.items.map((it) => (it.id === id ? { ...it, sets, youWon } : it)),
    }));
  },

  confirmScore: (id) => {
    set((s) => ({
      items: s.items.map((it) => (it.id === id ? { ...it, stage: 'confirmed' } : it)),
    }));
  },
}));

export function slotDate(dayOffset: number, hour: number): Date {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + dayOffset);
  d.setHours(hour, 0, 0, 0);
  return d;
}
