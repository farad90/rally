import { ForbiddenException, ExecutionContext } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AdminGuard } from './admin.guard';

function makeContext(userId: string): ExecutionContext {
  const request = { user: { userId, sessionId: 'session-1' } };
  return {
    switchToHttp: () => ({
      getRequest: () => request,
    }),
  } as unknown as ExecutionContext;
}

describe('AdminGuard', () => {
  it('allows a platform admin through', async () => {
    const prisma = {
      user: {
        findUnique: jest.fn().mockResolvedValue({ isPlatformAdmin: true }),
      },
    } as unknown as PrismaService;
    const guard = new AdminGuard(prisma);
    await expect(guard.canActivate(makeContext('user-1'))).resolves.toBe(true);
  });

  it('blocks a non-admin user with 403', async () => {
    const prisma = {
      user: {
        findUnique: jest.fn().mockResolvedValue({ isPlatformAdmin: false }),
      },
    } as unknown as PrismaService;
    const guard = new AdminGuard(prisma);
    await expect(guard.canActivate(makeContext('user-1'))).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('blocks when the user no longer exists', async () => {
    const prisma = {
      user: { findUnique: jest.fn().mockResolvedValue(null) },
    } as unknown as PrismaService;
    const guard = new AdminGuard(prisma);
    await expect(guard.canActivate(makeContext('ghost'))).rejects.toThrow(
      ForbiddenException,
    );
  });
});
