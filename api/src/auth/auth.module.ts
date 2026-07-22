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

@Module({
  imports: [PassportModule, JwtModule.register({})],
  controllers: [AuthController, BotSessionController],
  providers: [
    AuthService,
    OtpService,
    SessionService,
    TelegramAuthService,
    JwtStrategy,
  ],
  exports: [SessionService],
})
export class AuthModule {}
