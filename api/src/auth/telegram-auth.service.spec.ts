import { ConfigService } from '@nestjs/config';
import { UnauthorizedException } from '@nestjs/common';
import { createHmac } from 'crypto';
import { TelegramAuthService } from './telegram-auth.service';

const BOT_TOKEN = 'test-bot-token-123';

// Independent re-implementation of Telegram's signing algorithm — a
// stand-in for what the real Telegram client/server does, so the test
// exercises the service's verification logic rather than tautologically
// round-tripping through the same function under test.
function signInitData(
  fields: Record<string, string>,
  botToken = BOT_TOKEN,
): string {
  const dataCheckString = Object.entries(fields)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${k}=${v}`)
    .join('\n');
  const secretKey = createHmac('sha256', 'WebAppData')
    .update(botToken)
    .digest();
  const hash = createHmac('sha256', secretKey)
    .update(dataCheckString)
    .digest('hex');
  return new URLSearchParams({ ...fields, hash }).toString();
}

function makeService(): TelegramAuthService {
  const config = {
    getOrThrow: (key: string) =>
      key === 'TELEGRAM_BOT_TOKEN' ? BOT_TOKEN : undefined,
  } as unknown as ConfigService;
  return new TelegramAuthService(config);
}

describe('TelegramAuthService', () => {
  const nowSeconds = () => Math.floor(Date.now() / 1000);

  it('accepts a correctly signed, fresh initData payload', () => {
    const service = makeService();
    const initData = signInitData({
      auth_date: String(nowSeconds()),
      query_id: 'AAH1234',
      user: JSON.stringify({
        id: 812,
        first_name: 'Amir',
        last_name: 'Hosseini',
        username: 'amirh',
        photo_url: 'https://t.me/photo.jpg',
      }),
    });

    const identity = service.verifyInitData(initData);
    expect(identity.telegramId).toBe('812');
    expect(identity.name).toBe('Amir Hosseini');
    expect(identity.photoUrl).toBe('https://t.me/photo.jpg');
  });

  it('rejects a tampered payload (hash no longer matches)', () => {
    const service = makeService();
    const initData = signInitData({
      auth_date: String(nowSeconds()),
      user: JSON.stringify({ id: 1, first_name: 'A' }),
    });
    const tampered = initData.replace(
      'first_name%22%3A%22A%22',
      'first_name%22%3A%22Mallory%22',
    );

    expect(() => service.verifyInitData(tampered)).toThrow(
      UnauthorizedException,
    );
  });

  it('rejects a payload signed with the wrong bot token', () => {
    const service = makeService();
    const initData = signInitData(
      {
        auth_date: String(nowSeconds()),
        user: JSON.stringify({ id: 1, first_name: 'A' }),
      },
      'someone-elses-bot-token',
    );

    expect(() => service.verifyInitData(initData)).toThrow(
      UnauthorizedException,
    );
  });

  it('rejects a stale payload past maxAgeSeconds', () => {
    const service = makeService();
    const initData = signInitData({
      auth_date: String(nowSeconds() - 999999),
      user: JSON.stringify({ id: 1, first_name: 'A' }),
    });

    expect(() => service.verifyInitData(initData, 3600)).toThrow(
      UnauthorizedException,
    );
  });

  it('rejects a payload missing the hash field entirely', () => {
    const service = makeService();
    const initData = new URLSearchParams({
      auth_date: String(nowSeconds()),
      user: '{}',
    }).toString();

    expect(() => service.verifyInitData(initData)).toThrow(
      UnauthorizedException,
    );
  });

  it('falls back to username, then a tg_<id> placeholder, when no name is present', () => {
    const service = makeService();
    const withUsername = signInitData({
      auth_date: String(nowSeconds()),
      user: JSON.stringify({ id: 5, username: 'justauser' }),
    });
    expect(service.verifyInitData(withUsername).name).toBe('justauser');

    const bare = signInitData({
      auth_date: String(nowSeconds()),
      user: JSON.stringify({ id: 6 }),
    });
    expect(service.verifyInitData(bare).name).toBe('tg_6');
  });
});
