import { Module } from '@nestjs/common';
import { DatabaseModule } from './database/database.module';
import { HealthController } from './health.controller';
import { MembersModule } from './members/members.module';
@Module({ imports: [DatabaseModule, MembersModule], controllers: [HealthController] })
export class AppModule {}
