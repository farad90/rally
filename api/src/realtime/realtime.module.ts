import { Global, Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { RealtimeGateway } from './realtime.gateway';

// Global for the same reason as ActivityModule/NotificationsModule — the
// gateway is a cross-cutting concern other otherwise-unrelated services
// (MessagesService, NotificationsService) need to reach without an
// explicit per-module import wire-up. `JwtModule.register({})` mirrors
// AuthModule's own registration (secret passed per-call via ConfigService,
// not module-level options) — AuthModule doesn't export JwtService, so
// this needs its own instance.
@Global()
@Module({
  imports: [JwtModule.register({})],
  providers: [RealtimeGateway],
  exports: [RealtimeGateway],
})
export class RealtimeModule {}
