import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { PermissionGuard } from '../auth/permission.guard';
import { VisitorsController } from './visitors.controller';
import { VisitorsService } from './visitors.service';

@Module({
  imports: [AuthModule],
  controllers: [VisitorsController],
  providers: [VisitorsService, PermissionGuard],
})
export class VisitorsModule {}
