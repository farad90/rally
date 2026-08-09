import { PrismaService } from '../prisma/prisma.service';
import { ActivityService } from '../activity/activity.service';
import { NotificationsService } from '../notifications/notifications.service';
import { EngagementNotifierService } from './engagement-notifier.service';

function makeService() {
  const prisma = {
    comment: { findMany: jest.fn().mockResolvedValue([]) },
  } as unknown as PrismaService;
  const activity = {
    getParticipantUserIds: jest.fn().mockResolvedValue([]),
  } as unknown as ActivityService;
  const notifications = {
    notify: jest.fn().mockResolvedValue(undefined),
  } as unknown as NotificationsService;

  return {
    service: new EngagementNotifierService(prisma, activity, notifications),
    prisma,
    activity,
    notifications,
  };
}

// This is the ONE place the real self-notify/dedupe guards for both
// engagement fan-out paths are actually verified against the real
// implementation (CommentsService/CommentLikesService's own spec files
// mock this class away entirely, since they're only responsible for
// calling it with the right arguments — not for re-proving its own
// internal guards each time).
describe('EngagementNotifierService.notifyUsers', () => {
  it('never notifies the actor about their own action', async () => {
    const { service, notifications } = makeService();

    await service.notifyUsers(
      ['user-a'],
      'user-a',
      'notif_comment_like_new',
      {},
    );

    expect(notifications.notify).not.toHaveBeenCalled();
  });

  it('notifies every other recipient', async () => {
    const { service, notifications } = makeService();

    await service.notifyUsers(
      ['user-a', 'user-b'],
      'user-actor',
      'notif_comment_mention',
      { x: 1 },
    );

    expect(notifications.notify).toHaveBeenCalledTimes(2);
    expect(notifications.notify).toHaveBeenCalledWith(
      'user-a',
      'community',
      'notif_comment_mention',
      { x: 1 },
    );
    expect(notifications.notify).toHaveBeenCalledWith(
      'user-b',
      'community',
      'notif_comment_mention',
      { x: 1 },
    );
  });

  it('dedupes a repeated userId to a single notification', async () => {
    const { service, notifications } = makeService();

    await service.notifyUsers(
      ['user-a', 'user-a'],
      'user-actor',
      'notif_comment_mention',
      {},
    );

    expect(notifications.notify).toHaveBeenCalledTimes(1);
  });
});

describe('EngagementNotifierService.notifyCardEngagement — exclude set', () => {
  it('skips anyone already notified via a more specific channel this same action', async () => {
    const { service, activity, notifications } = makeService();
    (activity.getParticipantUserIds as jest.Mock).mockResolvedValue([
      'user-owner',
      'user-mentioned',
    ]);

    await service.notifyCardEngagement(
      'EVT-1',
      'user-actor',
      'notif_comment_new',
      {},
      new Set(['user-mentioned']),
    );

    expect(notifications.notify).toHaveBeenCalledWith(
      'user-owner',
      'community',
      'notif_comment_new',
      {},
    );
    expect(notifications.notify).not.toHaveBeenCalledWith(
      'user-mentioned',
      expect.anything(),
      expect.anything(),
      expect.anything(),
    );
  });

  it('with no exclude set (the default), behaves exactly as before this rebuild', async () => {
    const { service, activity, notifications } = makeService();
    (activity.getParticipantUserIds as jest.Mock).mockResolvedValue([
      'user-owner',
    ]);

    await service.notifyCardEngagement(
      'EVT-1',
      'user-actor',
      'notif_comment_new',
      {},
    );

    expect(notifications.notify).toHaveBeenCalledWith(
      'user-owner',
      'community',
      'notif_comment_new',
      {},
    );
  });
});
