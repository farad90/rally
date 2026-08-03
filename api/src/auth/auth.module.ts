import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { AuthController } from './auth.controller';
import { BotSessionController } from './bot-session.controller';
import { AuthService } from './auth.service';
import { OtpService } from './otp.service';
import { SessionService } from './session.service';
import { TelegramAuthService } from './telegram-auth.service';
import { JwtStrategy } from './jwt.strategy';
import { SmsProvider, KavenegarSmsProvider } from './sms.provider';
import { EmailProvider, SmtpEmailProvider } from './email.provider';

@Module({
  imports: [PassportModule, JwtModule.register({})],
  controllers: [AuthController, BotSessionController],
  providers: [
    AuthService,
    OtpService,
    SessionService,
    TelegramAuthService,
    JwtStrategy,
    // Roadmap V2 A12/1.1 — real providers are the default binding (same
    // convention as RealTelegramNotifier); both no-op gracefully when
    // their own vendor credentials are unset, so this never breaks local
    // dev/CI/staging without real Kavenegar/Liara-SMTP accounts.
    { provide: SmsProvider, useClass: KavenegarSmsProvider },
    { provide: EmailProvider, useClass: SmtpEmailProvider },
  ],
  exports: [SessionService],
})
export class AuthModule {}
