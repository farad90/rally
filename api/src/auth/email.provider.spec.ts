import { Test } from '@nestjs/testing';
import sgMail from '@sendgrid/mail';
import { SendGridEmailProvider } from './email.provider';

// Jest hoists jest.mock() above imports, and the factory runs eagerly the
// moment '@sendgrid/mail' is first required (transitively, via
// email.provider.ts's own import) — so the mock functions must be created
// INSIDE the factory itself, never referenced from an outer `const`
// (referencing an outer const here throws "Cannot access ... before
// initialization", since the factory runs before that const is
// initialized). Retrieved afterward via the mocked module's own exports.
jest.mock('@sendgrid/mail', () => ({
  __esModule: true,
  default: { setApiKey: jest.fn(), send: jest.fn() },
}));

const mockSetApiKey = sgMail.setApiKey as jest.Mock;
const mockSend = sgMail.send as jest.Mock;

describe('SendGridEmailProvider', () => {
  const ORIGINAL_ENV = process.env;

  beforeEach(() => {
    jest.clearAllMocks();
    process.env = { ...ORIGINAL_ENV };
  });

  afterAll(() => {
    process.env = ORIGINAL_ENV;
  });

  async function buildProvider(): Promise<SendGridEmailProvider> {
    const moduleRef = await Test.createTestingModule({
      providers: [SendGridEmailProvider],
    }).compile();
    return moduleRef.get(SendGridEmailProvider);
  }

  it('no-ops (does not throw, does not call SendGrid) when the API key is unset', async () => {
    delete process.env.SENDGRID_API_KEY;
    delete process.env.SENDGRID_FROM_EMAIL;

    const provider = await buildProvider();
    await expect(
      provider.send('user@example.com', 'Your code', 'Your code is 123456'),
    ).resolves.toBeUndefined();
    expect(mockSend).not.toHaveBeenCalled();
  });

  it('no-ops when the API key is set but SENDGRID_FROM_EMAIL is missing', async () => {
    process.env.SENDGRID_API_KEY = 'SG.test';
    delete process.env.SENDGRID_FROM_EMAIL;

    const provider = await buildProvider();
    await provider.send('user@example.com', 'Your code', 'Your code is 123456');
    expect(mockSend).not.toHaveBeenCalled();
  });

  it('sends via the real SendGrid client when fully configured', async () => {
    process.env.SENDGRID_API_KEY = 'SG.test';
    process.env.SENDGRID_FROM_EMAIL = 'noreply@rally.dev';
    mockSend.mockResolvedValue([{ statusCode: 202 }]);

    const provider = await buildProvider();
    await provider.send('user@example.com', 'Your code', 'Your code is 123456');

    expect(mockSetApiKey).toHaveBeenCalledWith('SG.test');
    expect(mockSend).toHaveBeenCalledWith({
      to: 'user@example.com',
      from: 'noreply@rally.dev',
      subject: 'Your code',
      text: 'Your code is 123456',
    });
  });

  it('propagates a real SendGrid API error rather than swallowing it', async () => {
    process.env.SENDGRID_API_KEY = 'SG.test';
    process.env.SENDGRID_FROM_EMAIL = 'noreply@rally.dev';
    mockSend.mockRejectedValue(new Error('SendGrid: invalid recipient'));

    const provider = await buildProvider();
    await expect(
      provider.send('user@example.com', 'Your code', 'Your code is 123456'),
    ).rejects.toThrow('SendGrid: invalid recipient');
  });
});
