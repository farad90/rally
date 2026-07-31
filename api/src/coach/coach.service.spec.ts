import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { RoleType } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CoachService } from './coach.service';

const USER_ID = 'user-1';

function makeService(
  overrides: {
    role?: unknown;
    profile?: unknown;
  } = {},
) {
  const prisma = {
    role: {
      findUnique: jest.fn().mockResolvedValue(overrides.role ?? null),
      upsert: jest
        .fn()
        .mockResolvedValue({ userId: USER_ID, type: RoleType.coach }),
    },
    coachProfile: {
      findUnique: jest.fn().mockResolvedValue(overrides.profile ?? null),
      upsert: jest.fn().mockImplementation(({ create, update }) =>
        Promise.resolve({
          userId: USER_ID,
          sportsCoached: [],
          experienceYears: 0,
          languages: [],
          venues: [],
          certificationOnFile: false,
          ...create,
          ...update,
        }),
      ),
    },
    user: {
      findMany: jest.fn().mockResolvedValue([]),
      findUnique: jest.fn().mockResolvedValue(null),
    },
  } as unknown as PrismaService;

  return { service: new CoachService(prisma), prisma };
}

describe('CoachService', () => {
  describe('getMyProfile', () => {
    it('returns an inactive empty profile when no role/profile exist', async () => {
      const { service } = makeService();
      const result = await service.getMyProfile(USER_ID);
      expect(result.active).toBe(false);
      expect(result.sportsCoached).toEqual([]);
    });

    it('returns the real profile when both role and profile exist', async () => {
      const { service } = makeService({
        role: { userId: USER_ID, type: RoleType.coach },
        profile: {
          sportsCoached: [{ sport: 'tennis', level: 5 }],
          experienceYears: 3,
          languages: ['en'],
          venues: ['Club A'],
          certificationOnFile: true,
        },
      });
      const result = await service.getMyProfile(USER_ID);
      expect(result.active).toBe(true);
      expect(result.experienceYears).toBe(3);
      expect(result.certificationOnFile).toBe(true);
    });
  });

  describe('activate', () => {
    it('upserts the coach Role and CoachProfile and returns an active profile', async () => {
      const { service, prisma } = makeService();
      const result = await service.activate(USER_ID);
      expect(prisma.role.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { userId_type: { userId: USER_ID, type: RoleType.coach } },
        }),
      );
      expect(prisma.coachProfile.upsert).toHaveBeenCalled();
      expect(result.active).toBe(true);
    });
  });

  describe('updateMyProfile', () => {
    it('throws ForbiddenException when the coach role is not active', async () => {
      const { service } = makeService({ role: null });
      await expect(
        service.updateMyProfile(USER_ID, { experienceYears: 5 }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('updates fields when the coach role is active', async () => {
      const { service, prisma } = makeService({
        role: { userId: USER_ID, type: RoleType.coach },
      });
      const result = await service.updateMyProfile(USER_ID, {
        experienceYears: 7,
        certificationOnFile: true,
      });
      expect(prisma.coachProfile.upsert).toHaveBeenCalled();
      expect(result.experienceYears).toBe(7);
      expect(result.certificationOnFile).toBe(true);
    });

    describe('Roadmap V2 C1 (Phase C) — verification status auto-bump', () => {
      it('bumps unverified -> pending when certificationOnFile turns true and no profile existed yet', async () => {
        const { service, prisma } = makeService({
          role: { userId: USER_ID, type: RoleType.coach },
          profile: null,
        });
        const result = await service.updateMyProfile(USER_ID, {
          certificationOnFile: true,
        });
        expect(result.verificationStatus).toBe('pending');
        const upsertCall = (prisma.coachProfile.upsert as jest.Mock).mock
          .calls[0][0];
        expect(upsertCall.update.verificationStatus).toBe('pending');
      });

      it('bumps unverified -> pending when an existing profile is still unverified', async () => {
        const { service, prisma } = makeService({
          role: { userId: USER_ID, type: RoleType.coach },
          profile: {
            verificationStatus: 'unverified',
            certificationOnFile: false,
          },
        });
        await service.updateMyProfile(USER_ID, { certificationOnFile: true });
        const upsertCall = (prisma.coachProfile.upsert as jest.Mock).mock
          .calls[0][0];
        expect(upsertCall.update.verificationStatus).toBe('pending');
      });

      it('does NOT touch verificationStatus when certificationOnFile is not being changed to true', async () => {
        const { service, prisma } = makeService({
          role: { userId: USER_ID, type: RoleType.coach },
          profile: { verificationStatus: 'unverified' },
        });
        await service.updateMyProfile(USER_ID, { experienceYears: 3 });
        const upsertCall = (prisma.coachProfile.upsert as jest.Mock).mock
          .calls[0][0];
        expect(upsertCall.update.verificationStatus).toBeUndefined();
      });

      it('leaves an already-verified profile verified — editing does not silently reset it', async () => {
        const { service, prisma } = makeService({
          role: { userId: USER_ID, type: RoleType.coach },
          profile: {
            verificationStatus: 'verified',
            certificationOnFile: true,
          },
        });
        await service.updateMyProfile(USER_ID, { certificationOnFile: true });
        const upsertCall = (prisma.coachProfile.upsert as jest.Mock).mock
          .calls[0][0];
        expect(upsertCall.update.verificationStatus).toBeUndefined();
      });

      it('leaves an already-rejected profile as-is — editing does not silently re-queue it', async () => {
        const { service, prisma } = makeService({
          role: { userId: USER_ID, type: RoleType.coach },
          profile: {
            verificationStatus: 'rejected',
            certificationOnFile: true,
          },
        });
        await service.updateMyProfile(USER_ID, { certificationOnFile: true });
        const upsertCall = (prisma.coachProfile.upsert as jest.Mock).mock
          .calls[0][0];
        expect(upsertCall.update.verificationStatus).toBeUndefined();
      });
    });
  });

  describe('search', () => {
    it('filters by sport in application code (JSON array field)', async () => {
      const { service, prisma } = makeService();
      (prisma.user.findMany as jest.Mock).mockResolvedValue([
        {
          id: 'c1',
          name: 'Coach Tennis',
          initials: 'CT',
          tone: 'a1',
          avatarUrl: null,
          bio: '',
          city: 'Rotterdam',
          coachProfile: {
            sportsCoached: [{ sport: 'tennis', level: 5 }],
            experienceYears: 1,
            languages: [],
            venues: [],
            certificationOnFile: false,
          },
        },
        {
          id: 'c2',
          name: 'Coach Padel',
          initials: 'CP',
          tone: 'a2',
          avatarUrl: null,
          bio: '',
          city: 'Rotterdam',
          coachProfile: {
            sportsCoached: [{ sport: 'padel', level: 4 }],
            experienceYears: 1,
            languages: [],
            venues: [],
            certificationOnFile: false,
          },
        },
      ]);
      const result = await service.search({ sport: 'tennis' });
      expect(result).toHaveLength(1);
      expect(result[0].id).toBe('c1');
    });

    it('filters by city via the Prisma where clause', async () => {
      const { service, prisma } = makeService();
      await service.search({ city: 'Delft' });
      expect(prisma.user.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ city: 'Delft' }),
        }),
      );
    });
  });

  describe('getDetail', () => {
    it('throws NotFoundException when the user or profile does not exist', async () => {
      const { service } = makeService();
      await expect(service.getDetail('missing-user')).rejects.toThrow(
        NotFoundException,
      );
    });

    it('throws NotFoundException when the user exists but never activated the coach role', async () => {
      const { service, prisma } = makeService();
      (prisma.user.findUnique as jest.Mock).mockResolvedValue({
        id: USER_ID,
        name: 'X',
        initials: 'X',
        tone: 'a1',
        avatarUrl: null,
        bio: '',
        city: '',
      });
      (prisma.coachProfile.findUnique as jest.Mock).mockResolvedValue({
        sportsCoached: [],
        experienceYears: 0,
        languages: [],
        venues: [],
        certificationOnFile: false,
      });
      // role.findUnique still resolves null from makeService's default
      await expect(service.getDetail(USER_ID)).rejects.toThrow(
        NotFoundException,
      );
    });
  });
});
