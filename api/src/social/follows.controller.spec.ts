import { FollowsController } from './follows.controller';
import { FollowsService } from './follows.service';
import { ProfileVisibilityService } from './profile-visibility.service';

function makeController(tier: 'public' | 'follow' | 'none' = 'public') {
  const follows = {
    listFollowing: jest.fn().mockResolvedValue([{ id: 'follow-1' }]),
    listFollowers: jest.fn().mockResolvedValue([{ id: 'follow-2' }]),
  } as unknown as FollowsService;
  const profileVisibility = {
    getTier: jest.fn().mockResolvedValue(tier),
  } as unknown as ProfileVisibilityService;
  return {
    controller: new FollowsController(follows, profileVisibility),
    follows,
    profileVisibility,
  };
}

// Rally UX/Product PRD Phase 4 — Followers/Following screens gained a
// target-user param; a private (tier: 'none') target's list is now gated
// the same way Match History/Active Competitions are — an empty list, not
// a thrown error (mirrors getVisibleProfile's own 'none'-tier treatment).
describe('FollowsController.listFollowing — target param + tier gate', () => {
  it("never gates the caller's own list (no tier check at all)", async () => {
    const { controller, follows, profileVisibility } = makeController('none');
    const result = await controller.listFollowing({
      userId: 'user-1',
    } as never);
    expect(result).toEqual([{ id: 'follow-1' }]);
    expect(profileVisibility.getTier).not.toHaveBeenCalled();
    expect(follows.listFollowing).toHaveBeenCalledWith('user-1');
  });

  it("returns [] for a private (tier: 'none') other user's following list", async () => {
    const { controller, follows } = makeController('none');
    const result = await controller.listFollowing(
      { userId: 'viewer-1' } as never,
      'target-1',
    );
    expect(result).toEqual([]);
    expect(follows.listFollowing).not.toHaveBeenCalled();
  });

  it("returns the real list for a public/followed other user's following list", async () => {
    const { controller, follows } = makeController('public');
    const result = await controller.listFollowing(
      { userId: 'viewer-1' } as never,
      'target-1',
    );
    expect(result).toEqual([{ id: 'follow-1' }]);
    expect(follows.listFollowing).toHaveBeenCalledWith('target-1');
  });
});

describe('FollowsController.listFollowers — tier gate', () => {
  it("returns [] for a private user target ('none' tier)", async () => {
    const { controller, follows } = makeController('none');
    const result = await controller.listFollowers('user', 'target-1');
    expect(result).toEqual([]);
    expect(follows.listFollowers).not.toHaveBeenCalled();
  });

  it('never tier-gates a community target (only users have a visibility tier)', async () => {
    const { controller, profileVisibility } = makeController('none');
    const result = await controller.listFollowers('community', 'community-1');
    expect(result).toEqual([{ id: 'follow-2' }]);
    expect(profileVisibility.getTier).not.toHaveBeenCalled();
  });

  it('returns the real list for a public/followed user target', async () => {
    const { controller, follows } = makeController('follow');
    const result = await controller.listFollowers('user', 'target-1');
    expect(result).toEqual([{ id: 'follow-2' }]);
    expect(follows.listFollowers).toHaveBeenCalledWith('user', 'target-1');
  });
});
