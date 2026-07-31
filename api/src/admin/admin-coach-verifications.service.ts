import { Injectable, NotFoundException } from '@nestjs/common';
import { CoachVerificationStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

/**
 * Roadmap V2 C1 (Admin Web Panel v1, Phase C) — the organizer/coach
 * verification queue. Scoped to coaches only: there is no separate
 * "organizer profile" model anywhere in the schema to review (`RoleType.
 * organizer` carries no certification/credential data), confirmed before
 * writing this — same Rule Zero finding as Phase A/B's own exploration.
 */
@Injectable()
export class AdminCoachVerificationsService {
  constructor(private readonly prisma: PrismaService) {}

  async search(status?: CoachVerificationStatus) {
    return this.prisma.coachProfile.findMany({
      where: status ? { verificationStatus: status } : {},
      orderBy: { userId: 'asc' },
      include: {
        user: { select: { id: true, name: true, city: true, avatarUrl: true } },
      },
    });
  }

  async getByUserId(userId: string) {
    const profile = await this.prisma.coachProfile.findUnique({
      where: { userId },
      include: {
        user: { select: { id: true, name: true, city: true, avatarUrl: true } },
      },
    });
    if (!profile) throw new NotFoundException('Coach profile not found');
    return profile;
  }

  async verify(userId: string, adminUserId: string, notes: string | undefined) {
    await this.getByUserId(userId);
    return this.prisma.coachProfile.update({
      where: { userId },
      data: {
        verificationStatus: 'verified',
        verificationNotes: notes ?? null,
        verifiedByUserId: adminUserId,
        verifiedAt: new Date(),
      },
    });
  }

  async reject(userId: string, adminUserId: string, notes: string) {
    await this.getByUserId(userId);
    return this.prisma.coachProfile.update({
      where: { userId },
      data: {
        verificationStatus: 'rejected',
        verificationNotes: notes,
        verifiedByUserId: adminUserId,
        verifiedAt: new Date(),
      },
    });
  }
}
