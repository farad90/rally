import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { BullModule } from '@nestjs/bullmq';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { SentryModule } from '@sentry/nestjs/setup';
import { GLOBAL_THROTTLE } from './common/throttle-config';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { HealthModule } from './health/health.module';
import { PrismaModule } from './prisma/prisma.module';
import { RealtimeModule } from './realtime/realtime.module';
import { validateEnv } from './config/env.validation';
import { AuthModule } from './auth/auth.module';
import { UsersModule } from './users/users.module';
import { CompetitionsModule } from './competitions/competitions.module';
import { CommunitiesModule } from './communities/communities.module';
import { SocialModule } from './social/social.module';
import { ActivityModule } from './activity/activity.module';
import { NotificationsModule } from './notifications/notifications.module';
import { ChatModule } from './chat/chat.module';
import { VenuesModule } from './venues/venues.module';
import { MediaModule } from './media/media.module';
import { AccountDeletionModule } from './account-deletion/account-deletion.module';
import { ToursModule } from './tours/tours.module';
import { EngagementModule } from './engagement/engagement.module';
import { CoachModule } from './coach/coach.module';
import { PostsModule } from './posts/posts.module';
import { AdminModule } from './admin/admin.module';
import { PartnerRequestsModule } from './partner-requests/partner-requests.module';
import { FeatureFlagsModule } from './feature-flags/feature-flags.module';
import { ReviewsModule } from './reviews/reviews.module';
import { GuestPlayersModule } from './guest-players/guest-players.module';
import { PlayerTraitsModule } from './player-traits/player-traits.module';

@Module({
  imports: [
    // Roadmap V2 A11/1.6 — must be the first import in the array per
    // @sentry/nestjs's own setup docs (wires the interceptor that attaches
    // request/route context to captured errors and traces). A genuine
    // no-op when SENTRY_DSN is unset (see instrument.ts).
    SentryModule.forRoot(),
    ConfigModule.forRoot({
      isGlobal: true,
      validate: validateEnv,
    }),
    // A2 (Roadmap V2) — a real, global IP-based rate limit on every route,
    // replacing "no protection at all" for OTP request/reset-password/
    // comment/like and everything else that had none. In-memory storage
    // (the package default) — fine for this stage's single-instance
    // deployment (matches AuthService's own existing per-identifier lock's
    // documented same assumption); swap to a Redis-backed storage adapter
    // if/when there's ever more than one API instance behind a load
    // balancer. A generous default (100 req/min) so normal app usage never
    // trips it; the auth-sensitive routes below get a much stricter
    // override via `@Throttle()`. See common/throttle-config.ts for why
    // this is test-aware.
    ThrottlerModule.forRoot({
      throttlers: [GLOBAL_THROTTLE],
    }),
    BullModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        connection: {
          host: config.getOrThrow<string>('REDIS_HOST'),
          port: config.getOrThrow<number>('REDIS_PORT'),
          password: config.get<string>('REDIS_PASSWORD') || undefined,
        },
      }),
    }),
    PrismaModule,
    RealtimeModule,
    ActivityModule,
    NotificationsModule,
    AuthModule,
    UsersModule,
    CompetitionsModule,
    CommunitiesModule,
    SocialModule,
    ChatModule,
    VenuesModule,
    MediaModule,
    AccountDeletionModule,
    ToursModule,
    EngagementModule,
    CoachModule,
    PostsModule,
    AdminModule,
    PartnerRequestsModule,
    FeatureFlagsModule,
    ReviewsModule,
    GuestPlayersModule,
    PlayerTraitsModule,
    HealthModule,
  ],
  controllers: [AppController],
  providers: [AppService, { provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
