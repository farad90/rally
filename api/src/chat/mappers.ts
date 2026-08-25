import {
  Conversation,
  ConversationMember,
  Message,
  User,
} from '@prisma/client';

/**
 * src/store/chat.ts's ConversationType includes 'marketplace-thread'
 * (hyphenated) — Prisma enum values can't contain a hyphen, so the DB
 * stores 'marketplace_thread' and this maps at the API boundary. Every
 * other value is unchanged (no underscores to convert).
 */
export function toWireConversationType(dbType: string): string {
  return dbType.replace(/_/g, '-');
}
export function fromWireConversationType(wireType: string): string {
  return wireType.replace(/-/g, '_');
}

export type ConversationWithMembers = Conversation & {
  members: (ConversationMember & { user: User })[];
};

/** Shapes a Conversation exactly like src/store/chat.ts's Conversation — relative to the viewing user (opponentId/memberIds exclude the viewer, matching the frontend's own convention). */
export function toWireConversation(
  conversation: ConversationWithMembers,
  viewerUserId: string,
) {
  const otherMemberIds = conversation.members
    .map((m) => m.userId)
    .filter((id) => id !== viewerUserId);

  const base = {
    id: conversation.id,
    type: toWireConversationType(conversation.type),
    createdAt: conversation.createdAt.getTime(),
    ...(conversation.contextRefType
      ? {
          contextRef: {
            type: conversation.contextRefType,
            id: conversation.contextRefId,
            name: conversation.contextRefName,
          },
        }
      : {}),
  };

  if (conversation.type === 'dm') {
    return { ...base, opponentId: otherMemberIds[0] ?? null };
  }
  return { ...base, memberIds: otherMemberIds };
}

export interface SchedulePayload {
  status: 'pending' | 'accepted';
  dayOffset?: number;
  hour?: number;
  venueId?: string;
  court?: string;
}

export interface ScorePayload {
  status: 'pending' | 'confirmed';
  reportedByUserId: string;
  // Canonical, reporter-relative at creation time — reshaped to {you, opp}
  // per the actual viewer at read time (see toWireMessage).
  sets: Array<{ reporterScore: number; opponentScore: number }>;
}

export interface SystemPayload {
  key: string;
  params?: Record<string, unknown>;
}

/**
 * Player Connection & Game Discovery v1 §8.1 — a lighter payload than
 * schedule_proposal: format + an acceptance deadline only, never a
 * predefined date/time/venue (that's decided by the two players
 * afterward, via the existing chat surface, once the invite is accepted).
 */
export interface FriendlyMatchProposalPayload {
  status: 'pending' | 'accepted' | 'declined' | 'expired';
  format: 'singles' | 'doubles';
  proposedByUserId: string;
  respondBy: string; // ISO
  respondedAt?: string; // ISO
  // Doubles only — each side's own partner, set at propose/accept time
  // respectively (MessagesService's `assertValidPartner`). Both absent
  // for 'singles'; a 'doubles' proposal only has BOTH set once it reaches
  // 'accepted' (the responder can't accept without naming one).
  proposerPartnerUserId?: string;
  responderPartnerUserId?: string;
}

/** Shapes a Message exactly like src/store/chat.ts's Message — kind directly one of schedule_proposal|score_submission|system(+training_request), score reshaped {you,opp}/youWon relative to the viewer. */
export function toWireMessage(message: Message, viewerUserId: string) {
  const base = {
    id: message.id,
    conversationId: message.conversationId,
    kind: message.kind,
    createdAt: message.createdAt.getTime(),
  };

  if (message.kind === 'schedule_proposal') {
    return { ...base, schedule: message.payload as unknown as SchedulePayload };
  }
  if (message.kind === 'score_submission') {
    const payload = message.payload as unknown as ScorePayload;
    const viewerIsReporter = payload.reportedByUserId === viewerUserId;
    const sets = payload.sets.map((s) =>
      viewerIsReporter
        ? { you: s.reporterScore, opp: s.opponentScore }
        : { you: s.opponentScore, opp: s.reporterScore },
    );
    const reporterWon =
      sets.reduce((won, s) => won + (s.you > s.opp ? 1 : 0), 0) >
      sets.length / 2;
    return {
      ...base,
      score: { status: payload.status, sets, youWon: reporterWon },
    };
  }
  if (message.kind === 'system') {
    return { ...base, system: message.payload as unknown as SystemPayload };
  }
  if (message.kind === 'friendly_match_proposal') {
    return {
      ...base,
      friendlyMatch: message.payload as unknown as FriendlyMatchProposalPayload,
    };
  }
  // training_request — additive, no frontend slot yet (documented gap).
  return { ...base, training: message.payload };
}
