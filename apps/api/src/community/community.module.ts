import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { PermissionGuard } from '../auth/permission.guard';
import { CommunityController } from './community.controller';
import { CommunityService } from './community.service';
import { PushNotificationService } from './push-notification.service';
@Module({ imports:[AuthModule], controllers:[CommunityController], providers:[CommunityService,PushNotificationService,PermissionGuard], exports:[PushNotificationService] })
export class CommunityModule {}