import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { PushNotificationService } from '../community/push-notification.service';
import { PermissionGuard } from '../auth/permission.guard';
import { EventsController } from './events.controller';
import { EventsService } from './events.service';

@Module({
  imports: [AuthModule],
  controllers: [EventsController],
  providers: [EventsService, PushNotificationService, PermissionGuard],
})
export class EventsModule {}
