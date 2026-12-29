import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { PushNotificationService } from '../community/push-notification.service';
import { PermissionGuard } from '../auth/permission.guard';
import { PaymentsController } from './payments.controller';
import { PaymentsService } from './payments.service';

@Module({
  imports: [AuthModule],
  controllers: [PaymentsController],
  providers: [PaymentsService, PushNotificationService, PermissionGuard],
})
export class PaymentsModule {}
