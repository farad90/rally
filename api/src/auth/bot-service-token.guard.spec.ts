import {
  ExecutionContext,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { BotServiceTokenGuard } from './bot-service-token.guard';

function makeContext(headers: Record<string, unknown>): ExecutionContext {
  return {
    switchToHttp: () => ({
      getRequest: () => ({ headers }),
    }),
  } as unknown as ExecutionContext;
}

function makeGuard(configuredToken: string | undefined) {
  const config = {
    get: jest.fn().mockReturnValue(configuredToken),
  } as unknown as ConfigService;
  return new BotServiceTokenGuard(config);
}

describe('BotServiceTokenGuard (A10 — constant-time compare)', () => {
  it('allows the request when the presented token exactly matches', () => {
    const guard = makeGuard('super-secret-token');
    const ctx = makeContext({ 'x-bot-service-token': 'super-secret-token' });
    expect(guard.canActivate(ctx)).toBe(true);
  });

  it('rejects a wrong token of the same length', () => {
    const guard = makeGuard('super-secret-token');
    const ctx = makeContext({ 'x-bot-service-token': 'super-secret-toke1' });
    expect(() => guard.canActivate(ctx)).toThrow(UnauthorizedException);
  });

  it('rejects a wrong token of a different length without throwing a raw crypto error', () => {
    const guard = makeGuard('super-secret-token');
    const ctx = makeContext({ 'x-bot-service-token': 'short' });
    expect(() => guard.canActivate(ctx)).toThrow(UnauthorizedException);
  });

  it('rejects a missing header', () => {
    const guard = makeGuard('super-secret-token');
    const ctx = makeContext({});
    expect(() => guard.canActivate(ctx)).toThrow(UnauthorizedException);
  });

  it('rejects a non-string (array) header value rather than crashing', () => {
    const guard = makeGuard('super-secret-token');
    const ctx = makeContext({
      'x-bot-service-token': ['super-secret-token', 'other'],
    });
    expect(() => guard.canActivate(ctx)).toThrow(UnauthorizedException);
  });

  it('throws ServiceUnavailableException when no token is configured on the server', () => {
    const guard = makeGuard(undefined);
    const ctx = makeContext({ 'x-bot-service-token': 'anything' });
    expect(() => guard.canActivate(ctx)).toThrow(ServiceUnavailableException);
  });
});
