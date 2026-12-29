import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { PermissionGuard } from '../auth/permission.guard';
import { DashboardController } from './dashboard.controller';
import { DashboardService } from './dashboard.service';

@Module({ imports: [AuthModule], controllers: [DashboardController], providers: [DashboardService, PermissionGuard] })
export class DashboardModule {}
