import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { Queue } from 'bullmq';
import { PrismaService } from '../prisma/prisma.service';
import { ConversationsService } from '../chat/conversations.service';
import { MessagesService } from '../chat/messages.service';
import { PartnerRequestsService } from './partner-requests.service';

const REQUEST_ID = 'pr-1';

function makeService(
  overrides: {
    request?: Record<string, unknown> | null;
  } = {},
) {
  const baseRequest = {
    id: REQUEST_ID,
    creatorUserId: 'creator-1',
    applicantUserIds: [] as string[],
    acceptedUserIds: [] as string[],
    playersNeeded: 1,
    status: 'open',
  };
  const request =
    overrides.request === undefined ? baseRequest : overrides.request;

  const prisma = {
    partnerRequest: {
      create: jest.fn().mockResolvedValue({ id: REQUEST_ID }),
      findMany: jest.fn().mockResolvedValue([]),
      findUnique: jest.fn().mockResolvedValue(request),
      update: jest
        .fn()
        .mockImplementation(({ data }) =>
          Promise.resolve({ ...request, ...data }),
        ),
    },
    user: { findMany: jest.fn().mockResolvedValue([]) },
  } as unknown as PrismaService;

  const conversations = {
    createGroupInternal: jest.fn().mockResolvedValue({ id: 'conv-1' }),
    findByContextRef: jest.fn().mockResolvedValue(null),
    removeMember: jest.fn().mockResolvedValue(undefined),
  } as unknown as ConversationsService;
  const messages = {
    postSystemLine: jest.fn().mockResolvedValue(undefined),
  } as unknown as MessagesService;
  const expiryQueue = {
    add: jest.fn().mockResolvedValue(undefined),
  } as unknown as Queue;

  return {
    service: new PartnerRequestsService(
      prisma,
      conversations,
      messages,
      expiryQueue,
    ),
    prisma,
    conversations,
    messages,
    expiryQueue,
  };
}

describe('PartnerRequestsService.apply', () => {
  it('rejects the creator applying to their own request', async () => {
    const { service } = makeService({
      request: {
        id: REQUEST_ID,
        creatorUserId: 'user-1',
        applicantUserIds: [],
      },
    });
    await expect(service.apply(REQUEST_ID, 'user-1')).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('is idempotent for a repeat applicant', async () => {
    const { service, prisma } = makeService({
      request: {
        id: REQUEST_ID,
        creatorUserId: 'creator-1',
        applicantUserIds: ['user-2'],
        acceptedUserIds: [],
      },
    });
    await service.apply(REQUEST_ID, 'user-2');
    expect(prisma.partnerRequest.update).not.toHaveBeenCalled();
  });

  it('adds a new applicant', async () => {
    const { service, prisma } = makeService({
      request: {
        id: REQUEST_ID,
        creatorUserId: 'creator-1',
        applicantUserIds: ['user-2'],
        acceptedUserIds: [],
      },
    });
    await service.apply(REQUEST_ID, 'user-3');
    expect(prisma.partnerRequest.update).toHaveBeenCalledWith({
      where: { id: REQUEST_ID },
      data: { applicantUserIds: ['user-2', 'user-3'] },
    });
  });
});

describe('PartnerRequestsService.accept', () => {
  it('rejects a non-creator caller', async () => {
    const { service } = makeService();
    await expect(
      service.accept(REQUEST_ID, 'not-the-creator', 'user-2'),
    ).rejects.toThrow(ForbiddenException);
  });

  it('rejects accepting a user who never applied', async () => {
    const { service } = makeService({
      request: {
        id: REQUEST_ID,
        creatorUserId: 'creator-1',
        applicantUserIds: [],
        acceptedUserIds: [],
        playersNeeded: 1,
      },
    });
    await expect(
      service.accept(REQUEST_ID, 'creator-1', 'user-2'),
    ).rejects.toThrow(NotFoundException);
  });

  it('accepts an applicant without filling the request yet', async () => {
    const { service, prisma, conversations } = makeService({
      request: {
        id: REQUEST_ID,
        creatorUserId: 'creator-1',
        applicantUserIds: ['user-2', 'user-3'],
        acceptedUserIds: [],
        playersNeeded: 2,
      },
    });
    await service.accept(REQUEST_ID, 'creator-1', 'user-2');
    expect(prisma.partnerRequest.update).toHaveBeenCalledWith({
      where: { id: REQUEST_ID },
      data: { acceptedUserIds: ['user-2'], status: 'open' },
    });
    expect(conversations.createGroupInternal).not.toHaveBeenCalled();
  });

  it('marks filled and provisions a real group conversation once playersNeeded is reached', async () => {
    const { service, prisma, conversations, messages } = makeService({
      request: {
        id: REQUEST_ID,
        creatorUserId: 'creator-1',
        applicantUserIds: ['user-2'],
        acceptedUserIds: [],
        playersNeeded: 1,
      },
    });
    await service.accept(REQUEST_ID, 'creator-1', 'user-2');
    expect(prisma.partnerRequest.update).toHaveBeenCalledWith({
      where: { id: REQUEST_ID },
      data: { acceptedUserIds: ['user-2'], status: 'filled' },
    });
    expect(conversations.createGroupInternal).toHaveBeenCalledWith(
      ['creator-1', 'user-2'],
      { type: 'partner_request', id: REQUEST_ID },
    );
    expect(messages.postSystemLine).toHaveBeenCalledWith(
      'conv-1',
      'partner_group_created',
    );
  });

  it('is idempotent for a repeat accept of the same applicant', async () => {
    const { service, prisma, conversations } = makeService({
      request: {
        id: REQUEST_ID,
        creatorUserId: 'creator-1',
        applicantUserIds: ['user-2'],
        acceptedUserIds: ['user-2'],
        playersNeeded: 1,
      },
    });
    await service.accept(REQUEST_ID, 'creator-1', 'user-2');
    expect(prisma.partnerRequest.update).not.toHaveBeenCalled();
    expect(conversations.createGroupInternal).not.toHaveBeenCalled();
  });
});

describe('PartnerRequestsService.withdraw/remove (§9.2)', () => {
  it('is a no-op for a caller with no standing on the request', async () => {
    const { service, prisma } = makeService({
      request: {
        id: REQUEST_ID,
        creatorUserId: 'creator-1',
        applicantUserIds: [],
        acceptedUserIds: [],
        status: 'open',
        playersNeeded: 1,
      },
    });
    await service.withdraw(REQUEST_ID, 'stranger');
    expect(prisma.partnerRequest.update).not.toHaveBeenCalled();
  });

  it('lets an applicant withdraw before being accepted', async () => {
    const { service, prisma } = makeService({
      request: {
        id: REQUEST_ID,
        creatorUserId: 'creator-1',
        applicantUserIds: ['user-2'],
        acceptedUserIds: [],
        status: 'open',
        playersNeeded: 1,
      },
    });
    await service.withdraw(REQUEST_ID, 'user-2');
    expect(prisma.partnerRequest.update).toHaveBeenCalledWith({
      where: { id: REQUEST_ID },
      data: { applicantUserIds: [], acceptedUserIds: [], status: 'open' },
    });
  });

  it('reopens a filled request and unwinds the group conversation when an accepted participant withdraws', async () => {
    const { service, prisma, conversations, messages } = makeService({
      request: {
        id: REQUEST_ID,
        creatorUserId: 'creator-1',
        applicantUserIds: ['user-2'],
        acceptedUserIds: ['user-2'],
        status: 'filled',
        playersNeeded: 1,
      },
    });
    (conversations.findByContextRef as jest.Mock).mockResolvedValue({
      id: 'conv-1',
    });
    await service.withdraw(REQUEST_ID, 'user-2');
    expect(prisma.partnerRequest.update).toHaveBeenCalledWith({
      where: { id: REQUEST_ID },
      data: { applicantUserIds: [], acceptedUserIds: [], status: 'open' },
    });
    expect(conversations.findByContextRef).toHaveBeenCalledWith(
      'partner_request',
      REQUEST_ID,
    );
    expect(conversations.removeMember).toHaveBeenCalledWith('conv-1', 'user-2');
    expect(messages.postSystemLine).toHaveBeenCalledWith(
      'conv-1',
      'partner_participant_withdrew',
    );
  });

  it('stays filled when withdrawal still leaves enough accepted participants', async () => {
    const { service, prisma } = makeService({
      request: {
        id: REQUEST_ID,
        creatorUserId: 'creator-1',
        applicantUserIds: ['user-2', 'user-3', 'user-4'],
        acceptedUserIds: ['user-2', 'user-3', 'user-4'],
        status: 'filled',
        playersNeeded: 2,
      },
    });
    await service.withdraw(REQUEST_ID, 'user-2');
    expect(prisma.partnerRequest.update).toHaveBeenCalledWith({
      where: { id: REQUEST_ID },
      data: {
        applicantUserIds: ['user-3', 'user-4'],
        acceptedUserIds: ['user-3', 'user-4'],
        status: 'filled',
      },
    });
  });

  it('rejects a non-creator removing someone else', async () => {
    const { service } = makeService({
      request: {
        id: REQUEST_ID,
        creatorUserId: 'creator-1',
        applicantUserIds: ['user-2'],
        acceptedUserIds: ['user-2'],
        status: 'filled',
        playersNeeded: 1,
      },
    });
    await expect(
      service.remove(REQUEST_ID, 'not-the-creator', 'user-2'),
    ).rejects.toThrow(ForbiddenException);
  });

  it('rejects removing a user who was never accepted', async () => {
    const { service } = makeService({
      request: {
        id: REQUEST_ID,
        creatorUserId: 'creator-1',
        applicantUserIds: [],
        acceptedUserIds: [],
        status: 'open',
        playersNeeded: 1,
      },
    });
    await expect(
      service.remove(REQUEST_ID, 'creator-1', 'user-2'),
    ).rejects.toThrow(NotFoundException);
  });

  it('lets the creator remove an accepted participant, posting a distinct system line', async () => {
    const { service, conversations, messages } = makeService({
      request: {
        id: REQUEST_ID,
        creatorUserId: 'creator-1',
        applicantUserIds: ['user-2'],
        acceptedUserIds: ['user-2'],
        status: 'filled',
        playersNeeded: 1,
      },
    });
    (conversations.findByContextRef as jest.Mock).mockResolvedValue({
      id: 'conv-1',
    });
    await service.remove(REQUEST_ID, 'creator-1', 'user-2');
    expect(messages.postSystemLine).toHaveBeenCalledWith(
      'conv-1',
      'partner_participant_removed',
    );
  });
});

describe('PartnerRequestsService.cancel', () => {
  it('rejects a non-creator', async () => {
    const { service } = makeService();
    await expect(service.cancel(REQUEST_ID, 'not-the-creator')).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('marks the request cancelled and notifies the group conversation if one exists', async () => {
    const { service, prisma, conversations, messages } = makeService({
      request: {
        id: REQUEST_ID,
        creatorUserId: 'creator-1',
        applicantUserIds: [],
        acceptedUserIds: ['user-2'],
        status: 'filled',
      },
    });
    (conversations.findByContextRef as jest.Mock).mockResolvedValue({
      id: 'conv-1',
    });
    await service.cancel(REQUEST_ID, 'creator-1');
    expect(prisma.partnerRequest.update).toHaveBeenCalledWith({
      where: { id: REQUEST_ID },
      data: { status: 'cancelled' },
    });
    expect(messages.postSystemLine).toHaveBeenCalledWith(
      'conv-1',
      'partner_request_cancelled',
    );
  });

  it('is idempotent for an already-cancelled request', async () => {
    const { service, prisma } = makeService({
      request: {
        id: REQUEST_ID,
        creatorUserId: 'creator-1',
        applicantUserIds: [],
        acceptedUserIds: [],
        status: 'cancelled',
      },
    });
    await service.cancel(REQUEST_ID, 'creator-1');
    expect(prisma.partnerRequest.update).not.toHaveBeenCalled();
  });
});

describe('PartnerRequestsService.processExpirySweep (§9.4)', () => {
  it('archives every open request past its scheduledAt and returns the count', async () => {
    const { service, prisma } = makeService();
    (prisma.partnerRequest.findMany as jest.Mock).mockResolvedValue([
      { id: 'pr-1' },
      { id: 'pr-2' },
    ]);
    (
      prisma.partnerRequest as unknown as {
        updateMany: jest.Mock;
      }
    ).updateMany = jest.fn().mockResolvedValue({ count: 2 });

    const count = await service.processExpirySweep();
    expect(count).toBe(2);
    expect(
      (prisma.partnerRequest as unknown as { updateMany: jest.Mock })
        .updateMany,
    ).toHaveBeenCalledWith({
      where: { id: { in: ['pr-1', 'pr-2'] } },
      data: { status: 'expired' },
    });
  });

  it('is a no-op when nothing is due', async () => {
    const { service, prisma } = makeService();
    (prisma.partnerRequest.findMany as jest.Mock).mockResolvedValue([]);
    const updateMany = jest.fn();
    (prisma.partnerRequest as unknown as { updateMany: jest.Mock }).updateMany =
      updateMany;
    const count = await service.processExpirySweep();
    expect(count).toBe(0);
    expect(updateMany).not.toHaveBeenCalled();
  });
});
