import { ForbiddenException } from '@nestjs/common';
import { CommunitiesService } from '../communities/communities.service';
import { ActivityService } from '../activity/activity.service';
import { TelegramCardPosterService } from '../notifications/telegram-card-poster';
import { NewsService } from './news.service';

function makeService() {
  const communities = {
    assertAnyPermission: jest.fn().mockResolvedValue(undefined),
  } as unknown as CommunitiesService;
  const activity = {
    create: jest.fn().mockResolvedValue({ id: 'EVT-1' }),
  } as unknown as ActivityService;
  const cardPoster = {
    enqueueIfEligible: jest.fn().mockResolvedValue(undefined),
  } as unknown as TelegramCardPosterService;

  return {
    service: new NewsService(communities, activity, cardPoster),
    communities,
    activity,
    cardPoster,
  };
}

describe('NewsService.create', () => {
  it('rejects a caller who is not an active manager of ANY community', async () => {
    const { service, communities } = makeService();
    (communities.assertAnyPermission as jest.Mock).mockRejectedValue(
      new ForbiddenException(),
    );

    await expect(
      service.create('user-1', { headline: 'Breaking news' }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('creates a worldNews Activity with NO communityId — a genuine platform-wide broadcast', async () => {
    const { service, activity, cardPoster } = makeService();

    await service.create('user-manager', {
      headline: 'Semifinalists announced',
      body: 'A short summary.',
      url: 'https://example.com',
    });

    expect(activity.create).toHaveBeenCalledWith({
      type: 'worldNews',
      payload: {
        authorUserId: 'user-manager',
        headline: 'Semifinalists announced',
        body: 'A short summary.',
        url: 'https://example.com',
        imageUrl: undefined,
      },
    });
    expect(cardPoster.enqueueIfEligible).toHaveBeenCalledWith('EVT-1');
  });
});
