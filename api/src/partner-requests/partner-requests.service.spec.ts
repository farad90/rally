import { ForbiddenException, NotFoundException } from '@nestjs/common';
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
      update: jest.fn().mockImplementation(({ data }) =>
        Promise.resolve({ ...request, ...data }),
      ),
    },
    user: { findMany: jest.fn().mockResolvedValue([]) },
  } as unknown as PrismaService;

  const conversations = {
    createGroupInternal: jest.fn().mockResolvedValue({ id: 'conv-1' }),
  } as unknown as ConversationsService;
  const messages = {
    postSystemLine: jest.fn().mockResolvedValue(undefined),
  } as unknown as MessagesService;

  return {
    service: new PartnerRequestsService(prisma, conversations, messages),
    prisma,
    conversations,
    messages,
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
