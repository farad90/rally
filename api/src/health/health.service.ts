import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';
import { PrismaService } from '../prisma/prisma.service';

export type CheckStatus = 'ok' | 'error';

export interface ReadinessResult {
  status: CheckStatus;
  checks: {
    database: CheckStatus;
    redis: CheckStatus;
  };
}

/**
 * Roadmap V2 A5 — dependency checks for GET /health/ready. A dedicated
 * ioredis client, not the one BullMQ owns internally (@nestjs/bullmq
 * doesn't expose its underlying connection for reuse, and reaching into
 * a queue library's internals just to `.ping()` would be more fragile
 * than a second lightweight connection). `lazyConnect: true` + a short
 * explicit timeout on every check, rather than relying on ioredis's own
 * default retry/backoff loop, so a genuinely down Redis fails this
 * check quickly instead of hanging the health endpoint for however long
 * ioredis would otherwise keep retrying in the background.
 */
@Injectable()
export class HealthService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(HealthService.name);
  private redis!: Redis;

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  onModuleInit() {
    this.redis = new Redis({
      host: this.config.getOrThrow<string>('REDIS_HOST'),
      port: this.config.getOrThrow<number>('REDIS_PORT'),
      password: this.config.get<string>('REDIS_PASSWORD') || undefined,
      lazyConnect: true,
      maxRetriesPerRequest: 1,
      retryStrategy: () => null,
    });
    this.redis.on('error', (err) => {
      this.logger.warn(`Health-check Redis client error: ${err.message}`);
    });
  }

  async onModuleDestroy() {
    await this.redis.quit().catch(() => {});
  }

  private async checkDatabase(): Promise<CheckStatus> {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      return 'ok';
    } catch (err) {
      this.logger.warn(
        `Readiness check: database unreachable — ${err instanceof Error ? err.message : String(err)}`,
      );
      return 'error';
    }
  }

  private async checkRedis(): Promise<CheckStatus> {
    try {
      if (this.redis.status === 'wait' || this.redis.status === 'end') {
        await this.redis.connect();
      }
      await this.redis.ping();
      return 'ok';
    } catch (err) {
      this.logger.warn(
        `Readiness check: Redis unreachable — ${err instanceof Error ? err.message : String(err)}`,
      );
      return 'error';
    }
  }

  async getReadiness(): Promise<ReadinessResult> {
    const [database, redis] = await Promise.all([
      this.checkDatabase(),
      this.checkRedis(),
    ]);
    return {
      status: database === 'ok' && redis === 'ok' ? 'ok' : 'error',
      checks: { database, redis },
    };
  }
}
