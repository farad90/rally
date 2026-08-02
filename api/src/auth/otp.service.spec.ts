import { Test } from '@nestjs/testing';
import { UnauthorizedException } from '@nestjs/common';
import { OtpService } from './otp.service';
import { PrismaService } from '../prisma/prisma.service';
import { SmsProvider } from './sms.provider';
import { EmailProvider } from './email.provider';

describe('OtpService', () => {
  const ORIGINAL_ENV = process.env;
  let service: OtpService;
  let prisma: { otpCode: { create: jest.Mock; findFirst: jest.Mock; update: jest.Mock } };
  let sms: { send: jest.Mock };
  let email: { send: jest.Mock };

  beforeEach(async () => {
    process.env = { ...ORIGINAL_ENV, NODE_ENV: 'test' };
    prisma = {
      otpCode: { create: jest.fn(), findFirst: jest.fn(), update: jest.fn() },
    };
    sms = { send: jest.fn().mockResolvedValue(undefined) };
    email = { send: jest.fn().mockResolvedValue(undefined) };

    const moduleRef = await Test.createTestingModule({
      providers: [
        OtpService,
        { provide: PrismaService, useValue: prisma },
        { provide: SmsProvider, useValue: sms },
        { provide: EmailProvider, useValue: email },
      ],
    }).compile();
    service = moduleRef.get(OtpService);
  });

  afterAll(() => {
    process.env = ORIGINAL_ENV;
  });

  describe('request', () => {
    it('persists the OTP code before attempting delivery, and routes a mobile request to SmsProvider only', async () => {
      const code = await service.request('mobile', '+15551234567');

      expect(prisma.otpCode.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            method: 'mobile',
            identifier: '+15551234567',
          }),
        }),
      );
      expect(sms.send).toHaveBeenCalledTimes(1);
      expect(sms.send.mock.calls[0][0]).toBe('+15551234567');
      expect(email.send).not.toHaveBeenCalled();
      expect(code).toMatch(/^\d{6}$/);
    });

    it('routes an email request to EmailProvider only', async () => {
      await service.request('email', 'user@example.com');

      expect(email.send).toHaveBeenCalledTimes(1);
      expect(email.send.mock.calls[0][0]).toBe('user@example.com');
      expect(sms.send).not.toHaveBeenCalled();
    });

    it('does not return the raw code in production', async () => {
      process.env.NODE_ENV = 'production';
      const code = await service.request('email', 'user@example.com');
      expect(code).toBeUndefined();
    });

    it('returns the raw code outside production', async () => {
      process.env.NODE_ENV = 'test';
      const code = await service.request('email', 'user@example.com');
      expect(code).toMatch(/^\d{6}$/);
    });

    it('propagates a real delivery failure rather than silently succeeding', async () => {
      sms.send.mockRejectedValue(new Error('Twilio: invalid number'));
      await expect(service.request('mobile', '+15551234567')).rejects.toThrow(
        'Twilio: invalid number',
      );
      // The code must still have been persisted before the delivery
      // attempt failed — a support agent or retry can still act on it.
      expect(prisma.otpCode.create).toHaveBeenCalledTimes(1);
    });
  });

  describe('verify', () => {
    it('throws when there is no active code for the identifier', async () => {
      prisma.otpCode.findFirst.mockResolvedValue(null);
      await expect(
        service.verify('email', 'user@example.com', '123456'),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('throws when the code does not match', async () => {
      const bcrypt = require('bcrypt');
      prisma.otpCode.findFirst.mockResolvedValue({
        id: 'otp_1',
        codeHash: await bcrypt.hash('654321', 10),
      });
      await expect(
        service.verify('email', 'user@example.com', '123456'),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('consumes the code on a correct match', async () => {
      const bcrypt = require('bcrypt');
      prisma.otpCode.findFirst.mockResolvedValue({
        id: 'otp_1',
        codeHash: await bcrypt.hash('123456', 10),
      });
      await service.verify('email', 'user@example.com', '123456');
      expect(prisma.otpCode.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'otp_1' },
          data: expect.objectContaining({ consumedAt: expect.any(Date) }),
        }),
      );
    });
  });
});
