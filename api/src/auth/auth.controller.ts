import {
  Body,
  Controller,
  Delete,
  HttpCode,
  HttpStatus,
  Param,
  ParseEnumPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { AuthMethodType } from '@prisma/client';
import { AUTH_THROTTLE } from '../common/throttle-config';
import { AuthService } from './auth.service';
import { SignupDto } from './dto/signup.dto';
import { LoginDto } from './dto/login.dto';
import { LinkDto } from './dto/link.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { OtpRequestDto } from './dto/otp-request.dto';
import { OtpVerifyDto } from './dto/otp-verify.dto';
import { RefreshTokenDto } from './dto/refresh-token.dto';
import { JwtAuthGuard } from './jwt-auth.guard';
import { CurrentUser } from './current-user.decorator';
import type { RequestUser } from './current-user.decorator';

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  // A2 (Roadmap V2) — these four are the real abuse surface (OTP/account
  // enumeration, credential stuffing, password-reset abuse) that had
  // ZERO rate limiting before this task, unlike `login` which already had
  // its own in-memory per-identifier lock (kept, see AuthService — it
  // protects a different axis, one account targeted from many IPs, that
  // this IP-keyed limit alone can't catch). 5 attempts per 15 minutes per
  // IP — generous for a real user, meaningfully slows automated abuse.
  /** 200 + `{ devCode }` outside production (see OtpService.request);
   *  `devCode` is omitted in production, same shape either way. */
  @Throttle(AUTH_THROTTLE)
  @Post('otp/request')
  @HttpCode(HttpStatus.OK)
  requestOtp(@Body() dto: OtpRequestDto) {
    return this.auth.requestOtp(
      dto.method,
      dto.identifier,
      dto.requireExistingAccount,
    );
  }

  /** Item 11 — real correctness+expiry check from the OTP-entry screen
   *  itself, not deferred to the flow's final consuming step. */
  @Throttle(AUTH_THROTTLE)
  @Post('otp/verify')
  @HttpCode(HttpStatus.NO_CONTENT)
  verifyOtp(@Body() dto: OtpVerifyDto) {
    return this.auth.verifyOtp(dto.method, dto.identifier, dto.code);
  }

  @Throttle(AUTH_THROTTLE)
  @Post('signup')
  signup(@Body() dto: SignupDto) {
    return this.auth.signup(dto);
  }

  @Throttle(AUTH_THROTTLE)
  @Post('login')
  login(@Body() dto: LoginDto) {
    return this.auth.login(dto);
  }

  @Post('refresh')
  refresh(@Body() dto: RefreshTokenDto) {
    return this.auth.refreshTokens(dto.refreshToken);
  }

  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  logout(@Body() dto: RefreshTokenDto) {
    return this.auth.logout(dto.refreshToken);
  }

  @Throttle(AUTH_THROTTLE)
  @Post('reset-password')
  @HttpCode(HttpStatus.NO_CONTENT)
  resetPassword(@Body() dto: ResetPasswordDto) {
    return this.auth.resetPassword(dto);
  }

  @UseGuards(JwtAuthGuard)
  @Post('link')
  link(@CurrentUser() user: RequestUser, @Body() dto: LinkDto) {
    return this.auth.link(user.userId, dto);
  }

  @UseGuards(JwtAuthGuard)
  @Delete('methods/:type')
  async unlink(
    @CurrentUser() user: RequestUser,
    @Param('type', new ParseEnumPipe(AuthMethodType)) type: AuthMethodType,
  ) {
    const ok = await this.auth.unlink(user.userId, type);
    return { ok };
  }
}
