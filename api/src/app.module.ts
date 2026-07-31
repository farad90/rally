import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { BullModule } from '@nestjs/bullmq';
import { AppController } from './app.controller';
import { AppService } from './app.service';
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

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validate: validateEnv,
    }),
    BullModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        connection: {
          host: config.getOrThrow<string>('REDIS_HOST'),
          port: config.getOrThrow<number>('REDIS_PORT'),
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
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
