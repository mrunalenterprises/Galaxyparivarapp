import { Body, Controller, Param, Post, Req, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PermissionGuard } from '../auth/permission.guard';
import { RequirePermission } from '../auth/require-permission.decorator';
import { CreateVisitorDto } from './dto/create-visitor.dto';
import { VisitorsService } from './visitors.service';

interface AuthRequest extends Request { user: { sub: string }; }

@Controller('societies/:societyId/visitors')
@UseGuards(JwtAuthGuard)
export class VisitorsController {
  constructor(private readonly visitors: VisitorsService) {}

  @Post()
  @UseGuards(PermissionGuard)
  @RequirePermission('visitor.manage')
  create(@Param('societyId') societyId: string, @Req() req: AuthRequest,
    @Body() dto: CreateVisitorDto) {
    return this.visitors.create(societyId, req.user.sub, dto);
  }

  @Post(':visitorId/approve')
  approve(@Param('societyId') societyId: string, @Param('visitorId') visitorId: string,
    @Req() req: AuthRequest) {
    return this.visitors.decide(societyId, visitorId, req.user.sub, true);
  }

  @Post(':visitorId/reject')
  reject(@Param('societyId') societyId: string, @Param('visitorId') visitorId: string,
    @Req() req: AuthRequest) {
    return this.visitors.decide(societyId, visitorId, req.user.sub, false);
  }

  @Post(':visitorId/gate-entry')
  @UseGuards(PermissionGuard)
  @RequirePermission('visitor.manage')
  gateEntry(@Param('societyId') societyId: string, @Param('visitorId') visitorId: string) {
    return this.visitors.markEntry(societyId, visitorId);
  }

  @Post(':visitorId/gate-exit')
  @UseGuards(PermissionGuard)
  @RequirePermission('visitor.manage')
  gateExit(@Param('societyId') societyId: string, @Param('visitorId') visitorId: string) {
    return this.visitors.markExit(societyId, visitorId);
  }
}
