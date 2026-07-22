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
import { AuthMethodType } from '@prisma/client';
import { AuthService } from './auth.service';
import { SignupDto } from './dto/signup.dto';
import { LoginDto } from './dto/login.dto';
import { LinkDto } from './dto/link.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { OtpRequestDto } from './dto/otp-request.dto';
import { RefreshTokenDto } from './dto/refresh-token.dto';
import { JwtAuthGuard } from './jwt-auth.guard';
import { CurrentUser } from './current-user.decorator';
import type { RequestUser } from './current-user.decorator';

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  /** 200 + `{ devCode }` outside production (see OtpService.request);
   *  `devCode` is omitted in production, same shape either way. */
  @Post('otp/request')
  @HttpCode(HttpStatus.OK)
  requestOtp(@Body() dto: OtpRequestDto) {
    return this.auth.requestOtp(dto.method, dto.identifier);
  }

  @Post('signup')
  signup(@Body() dto: SignupDto) {
    return this.auth.signup(dto);
  }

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
