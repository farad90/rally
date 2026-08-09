import { ForbiddenException } from '@nestjs/common';
import { CommunitiesService } from '../communities/communities.service';
import { ActivityService } from '../activity/activity.service';
import { TelegramCardPosterService } from '../notifications/telegram-card-poster';
import { AnnouncementsService } from './announcements.service';

function makeService() {
  const communities = {
    assertPermission: jest.fn().mockResolvedValue(undefined),
  } as unknown as CommunitiesService;
  const activity = {
    create: jest.fn().mockResolvedValue({ id: 'EVT-1' }),
  } as unknown as ActivityService;
  const cardPoster = {
    enqueueIfEligible: jest.fn().mockResolvedValue(undefined),
  } as unknown as TelegramCardPosterService;

  return {
    service: new AnnouncementsService(communities, activity, cardPoster),
    communities,
    activity,
    cardPoster,
  };
}

describe('AnnouncementsService.create', () => {
  it('rejects a non-manager', async () => {
    const { service, communities } = makeService();
    (communities.assertPermission as jest.Mock).mockRejectedValue(
      new ForbiddenException(),
    );

    await expect(
      service.create('community-1', 'user-1', { body: 'hello' }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('creates an announcement Activity scoped to the community and enqueues the Telegram card', async () => {
    const { service, activity, cardPoster } = makeService();

    await service.create('community-1', 'user-manager', {
      title: 'Court closure',
      body: 'Courts 3-4 closed for resurfacing.',
    });

    expect(activity.create).toHaveBeenCalledWith({
      type: 'announcement',
      payload: {
        authorUserId: 'user-manager',
        title: 'Court closure',
        body: 'Courts 3-4 closed for resurfacing.',
      },
      communityId: 'community-1',
    });
    expect(cardPoster.enqueueIfEligible).toHaveBeenCalledWith('EVT-1');
  });
});
