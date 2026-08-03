import { Test } from '@nestjs/testing';
import nodemailer from 'nodemailer';
import { SmtpEmailProvider } from './email.provider';

// Same jest.mock hoisting constraint email.provider's original SendGrid
// spec already documented: mock functions must be created INSIDE the
// factory (referencing an outer const throws "Cannot access ... before
// initialization"), retrieved afterward via the mocked module's exports.
jest.mock('nodemailer', () => ({
  __esModule: true,
  default: { createTransport: jest.fn() },
}));

const mockCreateTransport = nodemailer.createTransport as jest.Mock;
const mockSendMail = jest.fn();

describe('SmtpEmailProvider', () => {
  const ORIGINAL_ENV = process.env;

  beforeEach(() => {
    jest.clearAllMocks();
    process.env = { ...ORIGINAL_ENV };
    mockCreateTransport.mockReturnValue({ sendMail: mockSendMail });
  });

  afterAll(() => {
    process.env = ORIGINAL_ENV;
  });

  async function buildProvider(): Promise<SmtpEmailProvider> {
    const moduleRef = await Test.createTestingModule({
      providers: [SmtpEmailProvider],
    }).compile();
    return moduleRef.get(SmtpEmailProvider);
  }

  it('no-ops (does not throw, does not build a transport) when SMTP env vars are unset', async () => {
    delete process.env.SMTP_HOST;
    delete process.env.SMTP_PORT;
    delete process.env.SMTP_USER;
    delete process.env.SMTP_PASS;
    delete process.env.SMTP_FROM_EMAIL;

    const provider = await buildProvider();
    await expect(
      provider.send('user@example.com', 'Your code', 'Your code is 123456'),
    ).resolves.toBeUndefined();
    expect(mockCreateTransport).not.toHaveBeenCalled();
    expect(mockSendMail).not.toHaveBeenCalled();
  });

  it('no-ops when host/port/user/pass are set but SMTP_FROM_EMAIL is missing', async () => {
    process.env.SMTP_HOST = 'smtp.liara.email';
    process.env.SMTP_PORT = '587';
    process.env.SMTP_USER = 'user_test';
    process.env.SMTP_PASS = 'pass_test';
    delete process.env.SMTP_FROM_EMAIL;

    const provider = await buildProvider();
    await provider.send('user@example.com', 'Your code', 'Your code is 123456');
    expect(mockSendMail).not.toHaveBeenCalled();
  });

  it('sends via a real STARTTLS (587) transport when fully configured', async () => {
    process.env.SMTP_HOST = 'smtp.liara.email';
    process.env.SMTP_PORT = '587';
    process.env.SMTP_USER = 'user_test';
    process.env.SMTP_PASS = 'pass_test';
    process.env.SMTP_FROM_EMAIL = 'noreply@rally.dev';
    mockSendMail.mockResolvedValue({ messageId: 'abc' });

    const provider = await buildProvider();
    await provider.send('user@example.com', 'Your code', 'Your code is 123456');

    expect(mockCreateTransport).toHaveBeenCalledWith({
      host: 'smtp.liara.email',
      port: 587,
      secure: false,
      auth: { user: 'user_test', pass: 'pass_test' },
    });
    expect(mockSendMail).toHaveBeenCalledWith({
      to: 'user@example.com',
      from: 'noreply@rally.dev',
      subject: 'Your code',
      text: 'Your code is 123456',
    });
  });

  it('uses implicit TLS (secure: true) for port 465', async () => {
    process.env.SMTP_HOST = 'smtp.liara.email';
    process.env.SMTP_PORT = '465';
    process.env.SMTP_USER = 'user_test';
    process.env.SMTP_PASS = 'pass_test';
    process.env.SMTP_FROM_EMAIL = 'noreply@rally.dev';
    mockSendMail.mockResolvedValue({ messageId: 'abc' });

    await buildProvider();

    expect(mockCreateTransport).toHaveBeenCalledWith(
      expect.objectContaining({ port: 465, secure: true }),
    );
  });

  it('propagates a real SMTP send error rather than swallowing it', async () => {
    process.env.SMTP_HOST = 'smtp.liara.email';
    process.env.SMTP_PORT = '587';
    process.env.SMTP_USER = 'user_test';
    process.env.SMTP_PASS = 'pass_test';
    process.env.SMTP_FROM_EMAIL = 'noreply@rally.dev';
    mockSendMail.mockRejectedValue(new Error('SMTP: invalid recipient'));

    const provider = await buildProvider();
    await expect(
      provider.send('user@example.com', 'Your code', 'Your code is 123456'),
    ).rejects.toThrow('SMTP: invalid recipient');
  });
});
