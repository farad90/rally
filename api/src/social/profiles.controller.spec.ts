import { ProfilesController } from './profiles.controller';
import { ProfileVisibilityService } from './profile-visibility.service';
import { MeAggregatesService } from '../users/me-aggregates.service';

function makeController(tier: 'public' | 'follow' | 'none' = 'public') {
  const profileVisibility = {
    getTier: jest.fn().mockResolvedValue(tier),
    getVisibleProfile: jest.fn(),
  } as unknown as ProfileVisibilityService;
  const meAggregates = {
    listMatches: jest
      .fn()
      .mockResolvedValue({ items: [{ id: 'card' }], nextBefore: null }),
    getActiveCompetitions: jest
      .fn()
      .mockResolvedValue([{ competitionId: 'c1' }]),
    listMyCommunities: jest
      .fn()
      .mockResolvedValue([{ communityId: 'community-1' }]),
  } as unknown as MeAggregatesService;
  return {
    controller: new ProfilesController(profileVisibility, meAggregates),
    profileVisibility,
    meAggregates,
  };
}

// Rally UX/Product PRD Phase 4 — every new profile-aggregate route gates
// itself via the same ProfileVisibilityService.getTier a private profile's
// bio/achievements already use, returning an empty result for the 'none'
// tier rather than a thrown error (matches getVisibleProfile's own
// treatment — a match-history list existing-but-empty leaks nothing new).
describe('ProfilesController.getMatches', () => {
  it("returns an empty page for a private ('none' tier) profile", async () => {
    const { controller, meAggregates } = makeController('none');
    const result = await controller.getMatches('user-1');
    expect(result).toEqual({ items: [], nextBefore: null });
    expect(meAggregates.listMatches).not.toHaveBeenCalled();
  });

  it('fetches the real page for a public/followed profile, parsing before/limit', async () => {
    const { controller, meAggregates } = makeController('public');
    await controller.getMatches('user-1', '2026-01-01T00:00:00.000Z', '10');
    expect(meAggregates.listMatches).toHaveBeenCalledWith('user-1', {
      before: new Date('2026-01-01T00:00:00.000Z'),
      limit: 10,
    });
  });

  it('clamps an out-of-range limit to the max', async () => {
    const { controller, meAggregates } = makeController('public');
    await controller.getMatches('user-1', undefined, '999');
    expect((meAggregates.listMatches as jest.Mock).mock.calls[0][1].limit).toBe(
      50,
    );
  });
});

describe('ProfilesController.getActiveCompetitions', () => {
  it("returns [] for a private ('none' tier) profile", async () => {
    const { controller, meAggregates } = makeController('none');
    const result = await controller.getActiveCompetitions('user-1');
    expect(result).toEqual([]);
    expect(meAggregates.getActiveCompetitions).not.toHaveBeenCalled();
  });

  it('returns real data for a public/followed profile', async () => {
    const { controller } = makeController('follow');
    const result = await controller.getActiveCompetitions('user-1');
    expect(result).toEqual([{ competitionId: 'c1' }]);
  });
});

describe('ProfilesController.getCommunities', () => {
  it("returns [] for a private ('none' tier) profile", async () => {
    const { controller, meAggregates } = makeController('none');
    const result = await controller.getCommunities('user-1');
    expect(result).toEqual([]);
    expect(meAggregates.listMyCommunities).not.toHaveBeenCalled();
  });

  it('returns real data for a public/followed profile', async () => {
    const { controller } = makeController('public');
    const result = await controller.getCommunities('user-1');
    expect(result).toEqual([{ communityId: 'community-1' }]);
  });
});
