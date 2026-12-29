import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { DatabaseModule } from './database/database.module';
import { HealthModule } from './health/health.module';
import { AuthModule } from './auth/auth.module';
import { SocietyModule } from './society/society.module';
import { MembersModule } from './members/members.module';
import { EventsModule } from './events/events.module';
import { PaymentsModule } from './payments/payments.module';
import { CommunityModule } from './community/community.module';
import { DashboardModule } from './dashboard/dashboard.module';
import { SecurityModule } from './security/security.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    DatabaseModule,
    HealthModule,
    AuthModule,
    SocietyModule,
    MembersModule,
    EventsModule,
    PaymentsModule,
    CommunityModule,
    DashboardModule,
    SecurityModule,
  ],
})
export class AppModule {}
