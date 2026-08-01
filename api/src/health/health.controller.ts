import { Controller, Get, HttpCode, HttpStatus, Res } from '@nestjs/common';
import type { Response } from 'express';
import { SkipThrottle } from '@nestjs/throttler';
import { HealthService } from './health.service';

/**
 * Roadmap V2 A5 — no auth (orchestrators/load balancers hit this without
 * credentials) and no rate limiting (a container healthcheck or an LB
 * polling every few seconds must never itself get throttled into a false
 * "unhealthy" reading). Neither endpoint leaks connection strings or any
 * other config — just up/down status per dependency.
 *
 * Split liveness vs readiness on purpose, the standard container-
 * orchestration distinction: `/health` only proves the process itself is
 * alive and responding (no dependency calls — always fast, never reflects
 * a transient DB/Redis blip); `/health/ready` is what A7's Docker
 * HEALTHCHECK / a real orchestrator's readiness probe should poll instead,
 * since only that one can meaningfully answer "should traffic be routed
 * here."
 */
@SkipThrottle()
@Controller('health')
export class HealthController {
  constructor(private readonly health: HealthService) {}

  @Get()
  @HttpCode(HttpStatus.OK)
  liveness() {
    return { status: 'ok' as const };
  }

  @Get('ready')
  async readiness(@Res({ passthrough: true }) res: Response) {
    const result = await this.health.getReadiness();
    res.status(
      result.status === 'ok' ? HttpStatus.OK : HttpStatus.SERVICE_UNAVAILABLE,
    );
    return result;
  }
}
