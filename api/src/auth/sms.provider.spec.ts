import { Test } from '@nestjs/testing';
import { TwilioSmsProvider } from './sms.provider';

describe('TwilioSmsProvider', () => {
  const ORIGINAL_ENV = process.env;
  const originalFetch = global.fetch;
  let mockFetch: jest.Mock;

  beforeEach(() => {
    process.env = { ...ORIGINAL_ENV };
    mockFetch = jest.fn();
    global.fetch = mockFetch as unknown as typeof fetch;
  });

  afterAll(() => {
    process.env = ORIGINAL_ENV;
    global.fetch = originalFetch;
  });

  async function buildProvider(): Promise<TwilioSmsProvider> {
    const moduleRef = await Test.createTestingModule({
      providers: [TwilioSmsProvider],
    }).compile();
    return moduleRef.get(TwilioSmsProvider);
  }

  it('no-ops (does not throw, does not call fetch) when credentials are unset', async () => {
    delete process.env.TWILIO_ACCOUNT_SID;
    delete process.env.TWILIO_AUTH_TOKEN;
    delete process.env.TWILIO_FROM_NUMBER;

    const provider = await buildProvider();
    await expect(
      provider.send('+15551234567', 'Your code is 123456'),
    ).resolves.toBeUndefined();
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it('no-ops when the account SID/token are set but TWILIO_FROM_NUMBER is missing', async () => {
    process.env.TWILIO_ACCOUNT_SID = 'AC_test';
    process.env.TWILIO_AUTH_TOKEN = 'token_test';
    delete process.env.TWILIO_FROM_NUMBER;

    const provider = await buildProvider();
    await provider.send('+15551234567', 'Your code is 123456');
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it('POSTs to Twilio\'s REST API with Basic Auth and a form-encoded body when fully configured', async () => {
    process.env.TWILIO_ACCOUNT_SID = 'AC_test';
    process.env.TWILIO_AUTH_TOKEN = 'token_test';
    process.env.TWILIO_FROM_NUMBER = '+15559876543';
    mockFetch.mockResolvedValue({ ok: true, status: 201 });

    const provider = await buildProvider();
    await provider.send('+15551234567', 'Your code is 123456');

    expect(mockFetch).toHaveBeenCalledTimes(1);
    const [url, init] = mockFetch.mock.calls[0];
    expect(url).toBe(
      'https://api.twilio.com/2010-04-01/Accounts/AC_test/Messages.json',
    );
    expect(init.method).toBe('POST');
    expect(init.headers.Authorization).toBe(
      `Basic ${Buffer.from('AC_test:token_test').toString('base64')}`,
    );
    expect(init.headers['Content-Type']).toBe(
      'application/x-www-form-urlencoded',
    );
    const body = init.body as URLSearchParams;
    expect(body.get('To')).toBe('+15551234567');
    expect(body.get('From')).toBe('+15559876543');
    expect(body.get('Body')).toBe('Your code is 123456');
  });

  it('propagates a real Twilio API error rather than swallowing it', async () => {
    process.env.TWILIO_ACCOUNT_SID = 'AC_test';
    process.env.TWILIO_AUTH_TOKEN = 'token_test';
    process.env.TWILIO_FROM_NUMBER = '+15559876543';
    mockFetch.mockResolvedValue({
      ok: false,
      status: 400,
      text: () => Promise.resolve('{"code":21211,"message":"Invalid \'To\' Phone Number"}'),
    });

    const provider = await buildProvider();
    await expect(
      provider.send('+15551234567', 'Your code is 123456'),
    ).rejects.toThrow(/Twilio SMS send failed \(400\)/);
  });

  it('propagates a transport-level failure (network down) rather than swallowing it', async () => {
    process.env.TWILIO_ACCOUNT_SID = 'AC_test';
    process.env.TWILIO_AUTH_TOKEN = 'token_test';
    process.env.TWILIO_FROM_NUMBER = '+15559876543';
    mockFetch.mockRejectedValue(new Error('network down'));

    const provider = await buildProvider();
    await expect(
      provider.send('+15551234567', 'Your code is 123456'),
    ).rejects.toThrow('network down');
  });
});
