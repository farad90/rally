import { NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AdminService } from './admin.service';

describe('AdminService', () => {
  it('getMe() returns the mapped shape for an existing user', async () => {
    const prisma = {
      user: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'user-1',
          name: 'Staffer',
          isPlatformAdmin: true,
        }),
      },
    } as unknown as PrismaService;
    const service = new AdminService(prisma);
    await expect(service.getMe('user-1')).resolves.toEqual({
      userId: 'user-1',
      name: 'Staffer',
      isPlatformAdmin: true,
    });
  });

  it('getMe() throws NotFoundException for a missing user', async () => {
    const prisma = {
      user: { findUnique: jest.fn().mockResolvedValue(null) },
    } as unknown as PrismaService;
    const service = new AdminService(prisma);
    await expect(service.getMe('ghost')).rejects.toThrow(NotFoundException);
  });
});
