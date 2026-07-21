import { EntryTypeConfig, Gender } from './types';

/**
 * The Ladder Rules Engine — v2.3 §2. Every field maps to an existing
 * Competition Engine primitive (Stage/ProgressionRule/StandingPolicy) —
 * this is config, never new engine code. Ships as the "Standard Ladder"
 * preset (§2.7); the organizer edits only what they want to change.
 */
export interface LadderRules {
  // §2.1 Eligibility & division
  gender: Gender;
  entryType: EntryTypeConfig;
  capacity: number;

  // §2.2 Registration & seeding
  initialSeeding:
    'randomDraw' | 'registrationOrder' | 'organizerManualSeed' | 'ratingBased';
  lateJoinPolicy: 'appendToBottom' | 'insertByRating';
  registrationCutoff?: string; // ISO date, optional

  // §2.3 Challenge mechanics
  challengeResponseWindowHours: number; // confirmed default 24
  challengeReachUp: number;
  challengeReachDown: number;
  leaveDaysPerCycle: number;
  leavePlayersCountTowardReach: boolean;
  maxRematchesPerPairPerCycle: number;
  allowConsecutiveRematches: boolean;
  maxConcurrentChallengesPerPlayer: number;
  winnerCooldownHours: number;
  loserCooldownHours: number;
  resultUpdateMode: 'swap' | 'cascade'; // confirmed default cascade

  // §2.4 Match handling
  matchDeadlineDaysAfterAccept: number; // default 10
  resultReportingWindowHours: number; // default 48
  noShowPolicy: 'forfeitToChallenger' | 'voidChallenge' | 'organizerReview';
  declinePenalty: 'none' | 'cooldownPenalty' | 'rankingBlock';
  maxDeclinesBeforePenalty: number;

  // §2.5 End of cycle
  endOfCycleFormat: 'pureLadder' | 'topNKnockout';
  topNKnockoutSize?: number;
}

/** Standard Ladder preset — v2.3 §2.7. */
export function defaultLadderRules(): LadderRules {
  return {
    gender: 'mixed',
    entryType: 'singles',
    capacity: 32,

    initialSeeding: 'randomDraw',
    lateJoinPolicy: 'appendToBottom',

    challengeResponseWindowHours: 24,
    challengeReachUp: 3,
    challengeReachDown: 0,
    leaveDaysPerCycle: 14,
    leavePlayersCountTowardReach: false,
    maxRematchesPerPairPerCycle: 2,
    allowConsecutiveRematches: false,
    maxConcurrentChallengesPerPlayer: 1,
    winnerCooldownHours: 0,
    loserCooldownHours: 48,
    resultUpdateMode: 'cascade',

    matchDeadlineDaysAfterAccept: 10,
    resultReportingWindowHours: 48,
    noShowPolicy: 'organizerReview',
    declinePenalty: 'cooldownPenalty',
    maxDeclinesBeforePenalty: 3,

    endOfCycleFormat: 'pureLadder',
  };
}
