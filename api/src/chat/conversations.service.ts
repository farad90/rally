import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  toWireConversation,
  fromWireConversationType,
  ConversationWithMembers,
} from './mappers';

const MEMBER_INCLUDE = {
  members: { include: { user: true } },
} satisfies Prisma.ConversationInclude;

/**
 * Conversation CRUD matching src/store/chat.ts's contract exactly (v2 §6.1
 * — type/members/contextRef). Most conversations are auto-provisioned by
 * other services (challenge accepted, training request accepted); the one
 * genuinely user-initiated action is "Contact" (coach doc §5: "opens/
 * reuses a dm... no gate").
 */
@Injectable()
export class ConversationsService {
  constructor(private readonly prisma: PrismaService) {}

  async assertMember(conversationId: string, userId: string) {
    const membership = await this.prisma.conversationMember.findUnique({
      where: { conversationId_userId: { conversationId, userId } },
    });
    if (!membership)
      throw new ForbiddenException('You are not a member of this conversation');
  }

  /** coach doc §5: plain dm, no gate — opens the existing one if it already exists. */
  async openOrCreateDm(userId: string, targetUserId: string) {
    if (userId === targetUserId)
      throw new ForbiddenException('Cannot open a dm with yourself');

    const existing = await this.prisma.conversation.findFirst({
      where: {
        type: 'dm',
        members: { some: { userId } },
        AND: { members: { some: { userId: targetUserId } } },
      },
      include: MEMBER_INCLUDE,
    });
    if (existing) return toWireConversation(existing, userId);

    const created = await this.prisma.conversation.create({
      data: {
        type: 'dm',
        members: { create: [{ userId }, { userId: targetUserId }] },
      },
      include: MEMBER_INCLUDE,
    });
    return toWireConversation(created, userId);
  }

  /** Internal — used by auto-provisioning triggers (challenge accepted, training request accepted, etc). Returns the raw DB row, not the wire shape, since callers need the id to attach follow-up messages. */
  async openOrCreateDmInternal(
    userAId: string,
    userBId: string,
  ): Promise<ConversationWithMembers> {
    const existing = await this.prisma.conversation.findFirst({
      where: {
        type: 'dm',
        members: { some: { userId: userAId } },
        AND: { members: { some: { userId: userBId } } },
      },
      include: MEMBER_INCLUDE,
    });
    if (existing) return existing;
    return this.prisma.conversation.create({
      data: {
        type: 'dm',
        members: { create: [{ userId: userAId }, { userId: userBId }] },
      },
      include: MEMBER_INCLUDE,
    });
  }

  async listForUser(userId: string) {
    const conversations = await this.prisma.conversation.findMany({
      where: { members: { some: { userId } } },
      include: MEMBER_INCLUDE,
      orderBy: { createdAt: 'desc' },
    });
    return conversations.map((c) => toWireConversation(c, userId));
  }

  async getByIdForUser(conversationId: string, userId: string) {
    await this.assertMember(conversationId, userId);
    const conversation = await this.prisma.conversation.findUnique({
      where: { id: conversationId },
      include: MEMBER_INCLUDE,
    });
    if (!conversation) throw new NotFoundException('Conversation not found');
    return toWireConversation(conversation, userId);
  }

  /** Used by callers that already validated the ConversationType wire value (e.g. DTOs) — converts the hyphenated wire form before storage. */
  toDbType(wireType: string) {
    return fromWireConversationType(wireType);
  }

  /** Roadmap V2 B12 — who to fan a realtime event out to for this conversation. */
  async getMemberUserIds(conversationId: string): Promise<string[]> {
    const members = await this.prisma.conversationMember.findMany({
      where: { conversationId },
      select: { userId: true },
    });
    return members.map((m) => m.userId);
  }
}
