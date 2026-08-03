import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../prisma/prisma.service';
import { HealthService } from './health.service';

const mockRedisInstance = {
  status: 'ready',
  connect: jest.fn().mockResolvedValue(undefined),
  ping: jest.fn().mockResolvedValue('PONG'),
  quit: jest.fn().mockResolvedValue(undefined),
  on: jest.fn(),
};

jest.mock('ioredis', () => {
  return jest.fn().mockImplementation(() => mockRedisInstance);
});

function makeService(overrides: { queryRaw?: () => Promise<unknown> } = {}) {
  const prisma = {
    $queryRaw: jest
      .fn()
      .mockImplementation(
        overrides.queryRaw ?? (() => Promise.resolve([{ '?column?': 1 }])),
      ),
  } as unknown as PrismaService;
  const config = {
    getOrThrow: (key: string) => (key === 'REDIS_PORT' ? 6379 : 'localhost'),
    get: () => undefined,
  } as unknown as ConfigService;
  const service = new HealthService(prisma, config);
  service.onModuleInit();
  return { service, prisma };
}

describe('HealthService.getReadiness', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockRedisInstance.status = 'ready';
    mockRedisInstance.ping.mockResolvedValue('PONG');
  });

  it('reports ok for both checks when the database and Redis both respond', async () => {
    const { service } = makeService();
    const result = await service.getReadiness();
    expect(result).toEqual({
      status: 'ok',
      checks: { database: 'ok', redis: 'ok' },
    });
  });

  it('reports overall error when the database check fails, but still reports redis independently', async () => {
    const { service } = makeService({
      queryRaw: () => Promise.reject(new Error('connection refused')),
    });
    const result = await service.getReadiness();
    expect(result).toEqual({
      status: 'error',
      checks: { database: 'error', redis: 'ok' },
    });
  });

  it('reports overall error when Redis ping fails, but still reports database independently', async () => {
    mockRedisInstance.ping.mockRejectedValueOnce(
      new Error('connection refused'),
    );
    const { service } = makeService();
    const result = await service.getReadiness();
    expect(result).toEqual({
      status: 'error',
      checks: { database: 'ok', redis: 'error' },
    });
  });

  it('reports overall error when both checks fail', async () => {
    mockRedisInstance.ping.mockRejectedValueOnce(new Error('down'));
    const { service } = makeService({
      queryRaw: () => Promise.reject(new Error('down')),
    });
    const result = await service.getReadiness();
    expect(result).toEqual({
      status: 'error',
      checks: { database: 'error', redis: 'error' },
    });
  });

  it('connects a lazily-created Redis client before pinging it', async () => {
    mockRedisInstance.status = 'wait';
    const { service } = makeService();
    await service.getReadiness();
    expect(mockRedisInstance.connect).toHaveBeenCalled();
  });
});
