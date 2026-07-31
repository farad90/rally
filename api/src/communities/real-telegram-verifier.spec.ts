import { ConfigService } from '@nestjs/config';
import { RealTelegramVerifier } from './real-telegram-verifier';

const BOT_TOKEN = 'test-bot-token-123';

function makeVerifier(): RealTelegramVerifier {
  const config = {
    getOrThrow: (key: string) =>
      key === 'TELEGRAM_BOT_TOKEN' ? BOT_TOKEN : undefined,
  } as unknown as ConfigService;
  return new RealTelegramVerifier(config);
}

function mockFetchOnce(response: unknown, ok = true) {
  (global as unknown as { fetch: jest.Mock }).fetch = jest
    .fn()
    .mockResolvedValueOnce({
      json: () => Promise.resolve(response),
    });
}

describe('RealTelegramVerifier', () => {
  afterEach(() => jest.restoreAllMocks());

  it.each(['creator', 'administrator', 'member'] as const)(
    'treats status "%s" as a member',
    async (status) => {
      mockFetchOnce({ ok: true, result: { status } });
      const verifier = makeVerifier();
      await expect(verifier.isMemberOfGroup('grp1', 'user1')).resolves.toBe(
        true,
      );
    },
  );

  it('treats "restricted" with is_member:true as a member', async () => {
    mockFetchOnce({
      ok: true,
      result: { status: 'restricted', is_member: true },
    });
    const verifier = makeVerifier();
    await expect(verifier.isMemberOfGroup('grp1', 'user1')).resolves.toBe(true);
  });

  it('treats "restricted" with is_member:false as NOT a member', async () => {
    mockFetchOnce({
      ok: true,
      result: { status: 'restricted', is_member: false },
    });
    const verifier = makeVerifier();
    await expect(verifier.isMemberOfGroup('grp1', 'user1')).resolves.toBe(
      false,
    );
  });

  it.each(['left', 'kicked'] as const)(
    'treats status "%s" as NOT a member',
    async (status) => {
      mockFetchOnce({ ok: true, result: { status } });
      const verifier = makeVerifier();
      await expect(verifier.isMemberOfGroup('grp1', 'user1')).resolves.toBe(
        false,
      );
    },
  );

  it('returns false (never throws) when Telegram responds not-ok', async () => {
    mockFetchOnce({ ok: false, description: 'Bad Request: chat not found' });
    const verifier = makeVerifier();
    await expect(verifier.isMemberOfGroup('grp1', 'user1')).resolves.toBe(
      false,
    );
  });

  it('returns false (never throws) when the request itself fails', async () => {
    (global as unknown as { fetch: jest.Mock }).fetch = jest
      .fn()
      .mockRejectedValueOnce(new Error('network down'));
    const verifier = makeVerifier();
    await expect(verifier.isMemberOfGroup('grp1', 'user1')).resolves.toBe(
      false,
    );
  });

  describe('getGroupInfo (Roadmap V2 C1, Phase B)', () => {
    it('returns ok:true with the group title when Telegram responds ok', async () => {
      mockFetchOnce({ ok: true, result: { title: 'Metro Tennis Club' } });
      const verifier = makeVerifier();
      await expect(verifier.getGroupInfo('grp1')).resolves.toEqual({
        ok: true,
        title: 'Metro Tennis Club',
      });
    });

    it('returns ok:false with the error description when Telegram responds not-ok', async () => {
      mockFetchOnce({ ok: false, description: 'Bad Request: chat not found' });
      const verifier = makeVerifier();
      await expect(verifier.getGroupInfo('grp1')).resolves.toEqual({
        ok: false,
        error: 'Bad Request: chat not found',
      });
    });

    it('returns ok:false (never throws) when the request itself fails', async () => {
      (global as unknown as { fetch: jest.Mock }).fetch = jest
        .fn()
        .mockRejectedValueOnce(new Error('network down'));
      const verifier = makeVerifier();
      await expect(verifier.getGroupInfo('grp1')).resolves.toEqual({
        ok: false,
        error: 'Request to Telegram failed',
      });
    });
  });
});
