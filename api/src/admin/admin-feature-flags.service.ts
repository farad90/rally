import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateFeatureFlagDto } from './dto/create-feature-flag.dto';
import { UpdateFeatureFlagDto } from './dto/update-feature-flag.dto';

/**
 * Roadmap V2 C4 — staff-only management side, split from
 * feature-flags/feature-flags.service.ts (the public evaluation side)
 * per this codebase's established public-vs-admin service split.
 */
@Injectable()
export class AdminFeatureFlagsService {
  constructor(private readonly prisma: PrismaService) {}

  async list() {
    return this.prisma.featureFlag.findMany({ orderBy: { key: 'asc' } });
  }

  async getByKey(key: string) {
    const flag = await this.prisma.featureFlag.findUnique({ where: { key } });
    if (!flag) throw new NotFoundException('Feature flag not found');
    return flag;
  }

  async create(dto: CreateFeatureFlagDto) {
    try {
      return await this.prisma.featureFlag.create({
        data: {
          key: dto.key,
          name: dto.name,
          description: dto.description,
          enabled: dto.enabled ?? false,
          rolloutPercentage: dto.rolloutPercentage ?? null,
        },
      });
    } catch (err) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2002'
      ) {
        throw new ConflictException(
          `A feature flag with key '${dto.key}' already exists`,
        );
      }
      throw err;
    }
  }

  async update(key: string, dto: UpdateFeatureFlagDto) {
    await this.getByKey(key);
    return this.prisma.featureFlag.update({
      where: { key },
      data: {
        ...(dto.name !== undefined ? { name: dto.name } : {}),
        ...(dto.description !== undefined
          ? { description: dto.description }
          : {}),
        ...(dto.enabled !== undefined ? { enabled: dto.enabled } : {}),
        ...(dto.rolloutPercentage !== undefined
          ? { rolloutPercentage: dto.rolloutPercentage }
          : {}),
      },
    });
  }

  async remove(key: string) {
    await this.getByKey(key);
    await this.prisma.featureFlag.delete({ where: { key } });
    return { key, deleted: true };
  }
}
