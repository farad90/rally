import { Test } from '@nestjs/testing';
import { KavenegarSmsProvider } from './sms.provider';

describe('KavenegarSmsProvider', () => {
  const ORIGINAL_ENV = process.env;
  const originalFetch = global.fetch;
  let mockFetch: jest.Mock;

  beforeEach(() => {
    process.env = { ...ORIGINAL_ENV };
    mockFetch = jest.fn();
    global.fetch = mockFetch;
  });

  afterAll(() => {
    process.env = ORIGINAL_ENV;
    global.fetch = originalFetch;
  });

  async function buildProvider(): Promise<KavenegarSmsProvider> {
    const moduleRef = await Test.createTestingModule({
      providers: [KavenegarSmsProvider],
    }).compile();
    return moduleRef.get(KavenegarSmsProvider);
  }

  it('no-ops (does not throw, does not call fetch) when credentials are unset', async () => {
    delete process.env.KAVENEGAR_API_KEY;
    delete process.env.KAVENEGAR_OTP_TEMPLATE;

    const provider = await buildProvider();
    await expect(
      provider.send('09151234567', '123456'),
    ).resolves.toBeUndefined();
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it('no-ops when the API key is set but KAVENEGAR_OTP_TEMPLATE is missing', async () => {
    process.env.KAVENEGAR_API_KEY = 'key_test';
    delete process.env.KAVENEGAR_OTP_TEMPLATE;

    const provider = await buildProvider();
    await provider.send('09151234567', '123456');
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("POSTs to Kavenegar's verify/lookup endpoint with the template-rendered token when fully configured", async () => {
    process.env.KAVENEGAR_API_KEY = 'key_test';
    process.env.KAVENEGAR_OTP_TEMPLATE = 'rally-otp';
    mockFetch.mockResolvedValue({
      ok: true,
      status: 200,
      json: () => Promise.resolve({ return: { status: 200, message: 'ok' } }),
    });

    const provider = await buildProvider();
    await provider.send('09151234567', '123456');

    expect(mockFetch).toHaveBeenCalledTimes(1);
    const [url, init] = mockFetch.mock.calls[0];
    expect(url).toBe(
      'https://api.kavenegar.com/v1/key_test/verify/lookup.json',
    );
    expect(init.method).toBe('POST');
    expect(init.headers['Content-Type']).toBe(
      'application/x-www-form-urlencoded',
    );
    const body = init.body as URLSearchParams;
    expect(body.get('receptor')).toBe('09151234567');
    expect(body.get('token')).toBe('123456');
    expect(body.get('template')).toBe('rally-otp');
  });

  it('throws when Kavenegar returns HTTP 200 but a non-200 API status (its documented error shape)', async () => {
    process.env.KAVENEGAR_API_KEY = 'key_test';
    process.env.KAVENEGAR_OTP_TEMPLATE = 'rally-otp';
    mockFetch.mockResolvedValue({
      ok: true,
      status: 200,
      json: () =>
        Promise.resolve({
          return: { status: 411, message: 'Invalid receptor' },
        }),
    });

    const provider = await buildProvider();
    await expect(provider.send('09151234567', '123456')).rejects.toThrow(
      /Kavenegar SMS send failed \(HTTP 200, API status 411\)/,
    );
  });

  it('propagates a transport-level failure (network down) rather than swallowing it', async () => {
    process.env.KAVENEGAR_API_KEY = 'key_test';
    process.env.KAVENEGAR_OTP_TEMPLATE = 'rally-otp';
    mockFetch.mockRejectedValue(new Error('network down'));

    const provider = await buildProvider();
    await expect(provider.send('09151234567', '123456')).rejects.toThrow(
      'network down',
    );
  });
});
