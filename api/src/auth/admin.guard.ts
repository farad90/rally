import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Request } from 'express';
import { PrismaService } from '../prisma/prisma.service';
import type { RequestUser } from './current-user.decorator';

/**
 * Roadmap V2 C1 (Admin Web Panel v1, Phase A). Must run AFTER JwtAuthGuard
 * in the same @UseGuards() array — it reads request.user, which only
 * JwtAuthGuard's strategy populates (RequestUser = {userId, sessionId}, no
 * role/scope claim on the JWT itself, see JwtStrategy.validate). Checks the
 * live User row rather than trusting anything on the token, since
 * isPlatformAdmin can be revoked between token issuance and use and this
 * guard is the only enforcement point for the whole admin surface.
 */
@Injectable()
export class AdminGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context
      .switchToHttp()
      .getRequest<Request & { user: RequestUser }>();
    const user = await this.prisma.user.findUnique({
      where: { id: request.user.userId },
      select: { isPlatformAdmin: true },
    });
    if (!user || !user.isPlatformAdmin) {
      throw new ForbiddenException('This account is not a platform admin');
    }
    return true;
  }
}
