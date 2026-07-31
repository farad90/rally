import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { TelegramVerifier } from '../communities/telegram-verifier';
import { UpdateCommunityTelegramDto } from './dto/update-community-telegram.dto';

/**
 * Roadmap V2 C1 (Admin Web Panel v1, Phase B). Deliberately separate from
 * CommunitiesService.list, which filters to visibility: 'public' only —
 * an admin needs to see and manage private communities too. getById is
 * reused as-is from CommunitiesService (it already has no visibility
 * filter), so this only re-implements the admin-specific search + the new
 * Telegram management actions.
 */
@Injectable()
export class AdminCommunitiesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly telegramVerifier: TelegramVerifier,
  ) {}

  async search(q?: string) {
    return this.prisma.community.findMany({
      where: q ? { name: { contains: q, mode: 'insensitive' } } : {},
      orderBy: { createdAt: 'desc' },
      take: 50,
      include: { _count: { select: { memberships: true } } },
    });
  }

  async getById(id: string) {
    const community = await this.prisma.community.findUnique({
      where: { id },
      include: { _count: { select: { memberships: true } } },
    });
    if (!community) throw new NotFoundException('Community not found');
    return community;
  }

  async updateTelegram(id: string, dto: UpdateCommunityTelegramDto) {
    await this.getById(id);
    return this.prisma.community.update({
      where: { id },
      data: {
        ...(dto.telegramGroupId !== undefined
          ? { telegramGroupId: dto.telegramGroupId }
          : {}),
        ...(dto.telegramGroupLanguage !== undefined
          ? { telegramGroupLanguage: dto.telegramGroupLanguage }
          : {}),
        ...(dto.telegramEnabled !== undefined
          ? { telegramEnabled: dto.telegramEnabled }
          : {}),
      },
    });
  }

  async bridgeStatus(id: string) {
    const community = await this.getById(id);
    if (!community.telegramGroupId) {
      return {
        linked: false,
        enabled: community.telegramEnabled,
        groupId: null,
        groupLanguage: null,
        botConnected: false,
        error: null as string | null,
      };
    }
    const info = await this.telegramVerifier.getGroupInfo(
      community.telegramGroupId,
    );
    return {
      linked: true,
      enabled: community.telegramEnabled,
      groupId: community.telegramGroupId,
      groupLanguage: community.telegramGroupLanguage,
      botConnected: info.ok,
      groupTitle: info.title ?? null,
      error: info.ok ? null : (info.error ?? 'Unknown error'),
    };
  }
}
