import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { ConversationsService } from '../chat/conversations.service';
import { MessagesService } from '../chat/messages.service';

/**
 * Relationship — v2.1 §4 (coaching) reused by v2.3 §1.1 (connection), one
 * generic entity, `type` discriminates. Coaching convention: partyA =
 * coach, partyB = student (documented here since the schema itself keeps
 * the generic partyA/partyB naming to share one table with connection,
 * which has no named roles).
 */
@Injectable()
export class RelationshipsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly conversations: ConversationsService,
    private readonly messages: MessagesService,
  ) {}

  private async assertNoActiveOrPending(
    type: 'coaching' | 'connection',
    partyAId: string,
    partyBId: string,
  ) {
    const existing = await this.prisma.relationship.findFirst({
      where: {
        type,
        status: { in: ['requested', 'active'] },
        OR: [
          { partyAId, partyBId },
          { partyAId: partyBId, partyBId: partyAId },
        ],
      },
    });
    if (existing)
      throw new ConflictException(
        `A ${type} relationship already exists between these two accounts (${existing.status})`,
      );
  }

  async requestConnection(userId: string, targetUserId: string) {
    if (userId === targetUserId)
      throw new BadRequestException('Cannot connect with yourself');
    await this.assertNoActiveOrPending('connection', userId, targetUserId);
    const relationship = await this.prisma.relationship.create({
      data: {
        type: 'connection',
        partyAId: userId,
        partyBId: targetUserId,
        status: 'requested',
        requestedById: userId,
      },
    });
    await this.notifications.notify(
      targetUserId,
      'community',
      'notif_connection_request',
      { relationshipId: relationship.id, fromUserId: userId },
    );
    return relationship;
  }

  async requestCoaching(
    userId: string,
    coachUserId: string,
    studentUserId: string,
  ) {
    if (coachUserId === studentUserId)
      throw new BadRequestException(
        'Coach and student must be different accounts',
      );
    if (userId !== coachUserId && userId !== studentUserId) {
      throw new ForbiddenException(
        'You must be one of the two parties to request a coaching relationship',
      );
    }
    await this.assertNoActiveOrPending('coaching', coachUserId, studentUserId);
    const relationship = await this.prisma.relationship.create({
      data: {
        type: 'coaching',
        partyAId: coachUserId,
        partyBId: studentUserId,
        status: 'requested',
        requestedById: userId,
      },
    });
    // Coach doc §5: "a request card in the dm" — the student request IS a
    // structured chat message (reuses the schedule-card Accept/Decline
    // pattern, no new chat machinery), not just a bare Relationship row.
    const conversation = await this.conversations.openOrCreateDmInternal(
      coachUserId,
      studentUserId,
    );
    await this.prisma.message.create({
      data: {
        conversationId: conversation.id,
        kind: 'training_request',
        payload: {
          relationshipId: relationship.id,
          status: 'pending',
          requestedByUserId: userId,
        },
      },
    });

    const otherParty = userId === coachUserId ? studentUserId : coachUserId;
    await this.notifications.notify(
      otherParty,
      'messages',
      'notif_training_request',
      { relationshipId: relationship.id, fromUserId: userId },
    );
    return relationship;
  }

  private async findTrainingRequestMessage(relationshipId: string) {
    return this.prisma.message.findFirst({
      where: {
        kind: 'training_request',
        payload: { path: ['relationshipId'], equals: relationshipId },
      },
    });
  }

  private async getOrThrow(id: string) {
    const relationship = await this.prisma.relationship.findUnique({
      where: { id },
    });
    if (!relationship) throw new NotFoundException('Relationship not found');
    return relationship;
  }

  async accept(id: string, userId: string) {
    const relationship = await this.getOrThrow(id);
    if (relationship.status !== 'requested')
      throw new BadRequestException(
        `Relationship is ${relationship.status}, not requested`,
      );
    if (relationship.requestedById === userId)
      throw new ForbiddenException(
        'The requester cannot accept their own request',
      );
    if (userId !== relationship.partyAId && userId !== relationship.partyBId) {
      throw new ForbiddenException('You are not a party to this relationship');
    }
    const updated = await this.prisma.relationship.update({
      where: { id },
      data: { status: 'active', startedAt: new Date() },
    });

    if (relationship.type === 'coaching') {
      const requestMessage = await this.findTrainingRequestMessage(id);
      if (requestMessage) {
        const payload = requestMessage.payload as Record<string, unknown>;
        await this.prisma.message.update({
          where: { id: requestMessage.id },
          data: {
            payload: {
              ...payload,
              status: 'accepted',
            },
          },
        });
        // Coach doc §5: "Accept -> Relationship active + a system line in the thread."
        await this.messages.postSystemLine(
          requestMessage.conversationId,
          'training_request_accepted',
        );
      }
    }

    return updated;
  }

  async decline(id: string, userId: string) {
    const relationship = await this.getOrThrow(id);
    if (relationship.status !== 'requested')
      throw new BadRequestException(
        `Relationship is ${relationship.status}, not requested`,
      );
    if (relationship.requestedById === userId)
      throw new ForbiddenException(
        'The requester cannot decline their own request',
      );
    const updated = await this.prisma.relationship.update({
      where: { id },
      data: { status: 'declined' },
    });

    if (relationship.type === 'coaching') {
      const requestMessage = await this.findTrainingRequestMessage(id);
      if (requestMessage) {
        const payload = requestMessage.payload as Record<string, unknown>;
        await this.prisma.message.update({
          where: { id: requestMessage.id },
          data: {
            payload: {
              ...payload,
              status: 'declined',
            },
          },
        });
        // Coach doc §5: "Decline -> declined, thread remains a normal dm."
      }
    }

    return updated;
  }

  async end(id: string, userId: string) {
    const relationship = await this.getOrThrow(id);
    if (relationship.status !== 'active')
      throw new BadRequestException(
        `Relationship is ${relationship.status}, not active`,
      );
    if (userId !== relationship.partyAId && userId !== relationship.partyBId) {
      throw new ForbiddenException('You are not a party to this relationship');
    }
    // v2.1 §4: coaching's "previous" state is `ended`; v2.3 §1.1's
    // connection uses `removed` — same lifecycle, different label per doc.
    const status = relationship.type === 'coaching' ? 'ended' : 'removed';
    const updated = await this.prisma.relationship.update({
      where: { id },
      data: { status, endedAt: new Date() },
    });

    // Coach doc §5: "Ending a relationship posts a quiet system line in
    // the same dm; the conversation itself never auto-deletes."
    if (relationship.type === 'coaching') {
      const requestMessage = await this.findTrainingRequestMessage(id);
      if (requestMessage)
        await this.messages.postSystemLine(
          requestMessage.conversationId,
          'coaching_relationship_ended',
        );
    }

    return updated;
  }

  async setVisibility(
    id: string,
    userId: string,
    visibility: 'public' | 'private',
  ) {
    const relationship = await this.getOrThrow(id);
    if (userId === relationship.partyAId) {
      return this.prisma.relationship.update({
        where: { id },
        data: { visibilityA: visibility },
      });
    }
    if (userId === relationship.partyBId) {
      return this.prisma.relationship.update({
        where: { id },
        data: { visibilityB: visibility },
      });
    }
    throw new ForbiddenException('You are not a party to this relationship');
  }

  async listForUser(
    userId: string,
    type?: 'coaching' | 'connection',
    status?: string,
  ) {
    return this.prisma.relationship.findMany({
      where: {
        OR: [{ partyAId: userId }, { partyBId: userId }],
        ...(type ? { type } : {}),
        ...(status ? { status: status as never } : {}),
      },
      orderBy: { createdAt: 'desc' },
    });
  }
}
