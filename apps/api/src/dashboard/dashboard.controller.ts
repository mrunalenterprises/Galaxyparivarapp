import { Controller, Get, Param, Req, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PermissionGuard } from '../auth/permission.guard';
import { RequirePermission } from '../auth/require-permission.decorator';
import { DashboardService } from './dashboard.service';

interface AuthRequest extends Request { user: { sub: string }; }

@Controller('societies/:societyId/dashboard')
@UseGuards(JwtAuthGuard, PermissionGuard)
export class DashboardController {
  constructor(private readonly dashboard: DashboardService) {}
  @Get('admin')
  @RequirePermission('ledger.read')
  admin(@Param('societyId') societyId: string) { return this.dashboard.admin(societyId); }
  @Get('member')
  @RequirePermission('notifications.read')
  member(@Param('societyId') societyId: string, @Req() request: AuthRequest) {
    return this.dashboard.member(societyId, request.user.sub);
  }
}
