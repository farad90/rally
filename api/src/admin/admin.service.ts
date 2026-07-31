import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

/**
 * Roadmap V2 C1 (Admin Web Panel v1, Phase A) — account-level admin
 * concerns, separate from AdminActivitiesService's activity-specific ones.
 */
@Injectable()
export class AdminService {
  constructor(private readonly prisma: PrismaService) {}

  async getMe(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, name: true, isPlatformAdmin: true },
    });
    if (!user) {
      throw new NotFoundException('User not found');
    }
    return {
      userId: user.id,
      name: user.name,
      isPlatformAdmin: user.isPlatformAdmin,
    };
  }
}
