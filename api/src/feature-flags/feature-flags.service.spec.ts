import { PrismaService } from '../prisma/prisma.service';
import { FeatureFlagsService, isEnabledForUser } from './feature-flags.service';

function makeService(flags: unknown[] = []) {
  const prisma = {
    featureFlag: {
      findMany: jest.fn().mockResolvedValue(flags),
    },
  } as unknown as PrismaService;
  return { service: new FeatureFlagsService(prisma), prisma };
}

describe('isEnabledForUser', () => {
  it('is always false when the flag is disabled, regardless of rollout', () => {
    expect(
      isEnabledForUser(
        { enabled: false, rolloutPercentage: 100, key: 'k' },
        'u1',
      ),
    ).toBe(false);
    expect(
      isEnabledForUser(
        { enabled: false, rolloutPercentage: null, key: 'k' },
        'u1',
      ),
    ).toBe(false);
  });

  it('is always true when enabled with no rollout percentage', () => {
    expect(
      isEnabledForUser(
        { enabled: true, rolloutPercentage: null, key: 'k' },
        'u1',
      ),
    ).toBe(true);
    expect(
      isEnabledForUser(
        { enabled: true, rolloutPercentage: null, key: 'k' },
        'u2',
      ),
    ).toBe(true);
  });

  it('at 0% rollout, nobody is in; at 100% rollout, everybody is in', () => {
    const users = ['u1', 'u2', 'u3', 'u4', 'u5', 'u6', 'u7', 'u8'];
    for (const u of users) {
      expect(
        isEnabledForUser({ enabled: true, rolloutPercentage: 0, key: 'k' }, u),
      ).toBe(false);
      expect(
        isEnabledForUser(
          { enabled: true, rolloutPercentage: 100, key: 'k' },
          u,
        ),
      ).toBe(true);
    }
  });

  it('is deterministic — the same user+flag always resolves the same way', () => {
    const flag = { enabled: true, rolloutPercentage: 50, key: 'k' };
    const first = isEnabledForUser(flag, 'stable-user');
    for (let i = 0; i < 5; i++) {
      expect(isEnabledForUser(flag, 'stable-user')).toBe(first);
    }
  });

  it('two different flags at the same rollout percentage do not always select the same subset', () => {
    const users = Array.from({ length: 200 }, (_, i) => `user-${i}`);
    const flagA = users.filter((u) =>
      isEnabledForUser(
        { enabled: true, rolloutPercentage: 50, key: 'flag-a' },
        u,
      ),
    );
    const flagB = users.filter((u) =>
      isEnabledForUser(
        { enabled: true, rolloutPercentage: 50, key: 'flag-b' },
        u,
      ),
    );
    // Real property of the hash including the key, not a coincidence to
    // chase: if flagA/flagB selected an identical subset every time,
    // the key wouldn't be doing anything and every 50% flag would be
    // "the same 50% of users" forever.
    expect(flagA).not.toEqual(flagB);
  });

  it('at ~50% rollout across many users, roughly half resolve true (real distribution check, not just a smoke test)', () => {
    const users = Array.from({ length: 1000 }, (_, i) => `user-${i}`);
    const inCount = users.filter((u) =>
      isEnabledForUser({ enabled: true, rolloutPercentage: 50, key: 'k' }, u),
    ).length;
    expect(inCount).toBeGreaterThan(400);
    expect(inCount).toBeLessThan(600);
  });
});

describe('FeatureFlagsService.getResolvedFlagsForUser', () => {
  it('returns a key->boolean map resolved per the same user for every flag', async () => {
    const { service } = makeService([
      { key: 'flag_on', enabled: true, rolloutPercentage: null },
      { key: 'flag_off', enabled: false, rolloutPercentage: null },
      { key: 'flag_full_rollout', enabled: true, rolloutPercentage: 100 },
      { key: 'flag_zero_rollout', enabled: true, rolloutPercentage: 0 },
    ]);
    const resolved = await service.getResolvedFlagsForUser('u1');
    expect(resolved).toEqual({
      flag_on: true,
      flag_off: false,
      flag_full_rollout: true,
      flag_zero_rollout: false,
    });
  });

  it('returns an empty object when no flags exist', async () => {
    const { service } = makeService([]);
    expect(await service.getResolvedFlagsForUser('u1')).toEqual({});
  });
});
