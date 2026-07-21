import { Injectable } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';

/**
 * Like JwtAuthGuard, but never rejects the request — an absent or invalid
 * token just leaves req.user undefined instead of 401ing. Used by
 * endpoints that behave differently for an authenticated viewer (e.g. the
 * two-tier profile visibility check, v2.3 §1.3) but must still work for an
 * anonymous one.
 */
@Injectable()
export class OptionalJwtAuthGuard extends AuthGuard('jwt') {
  handleRequest<TUser = unknown>(_err: unknown, user: unknown): TUser {
    return (user ?? undefined) as TUser;
  }
}
