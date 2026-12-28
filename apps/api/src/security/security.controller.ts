import { Controller, Get, Param, Post, Patch, Body, Query, Req, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PermissionGuard } from '../auth/permission.guard';
import { RequirePermission } from '../auth/require-permission.decorator';
import { CreateVisitorDto } from './dto/create-visitor.dto';
import { DecideVisitorDto } from './dto/decide-visitor.dto';
import { SecurityService } from './security.service';

interface AuthRequest extends Request { user: { sub: string }; }

@Controller('societies/:societyId/security/visitors')
@UseGuards(JwtAuthGuard, PermissionGuard)
export class SecurityController {
  constructor(private readonly security: SecurityService) {}

  @Get()
  @RequirePermission('security.visitors.read')
  list(@Param('societyId') societyId:string,@Query('status') status?:string) {
    return this.security.list(societyId,status);
  }

  @Post()
  @RequirePermission('security.visitors.manage')
  register(@Param('societyId') societyId:string,@Req() req:AuthRequest,@Body() dto:CreateVisitorDto) {
    return this.security.register(societyId,req.user.sub,dto);
  }

  @Get('my/pending-approvals')
  @RequirePermission('security.visitors.owner.respond')
  pendingOwnerApprovals(@Param('societyId') societyId:string,@Req() req:AuthRequest) {
    return this.security.pendingOwnerApprovals(societyId,req.user.sub);
  }

  @Post(':visitorId/owner-decision')
  @RequirePermission('security.visitors.owner.respond')
  ownerDecision(@Param('societyId') societyId:string,@Param('visitorId') visitorId:string,@Req() req:AuthRequest,@Body() dto:DecideVisitorDto) {
    return this.security.ownerDecision(societyId,visitorId,req.user.sub,dto);
  }

  @Post(':visitorId/check-in')
  @RequirePermission('security.visitors.manage')
  checkIn(@Param('societyId') societyId:string,@Param('visitorId') visitorId:string,@Req() req:AuthRequest) {
    return this.security.checkIn(societyId,visitorId,req.user.sub);
  }

  @Post(':visitorId/check-out')
  @RequirePermission('security.visitors.manage')
  checkOut(@Param('societyId') societyId:string,@Param('visitorId') visitorId:string,@Req() req:AuthRequest) {
    return this.security.checkOut(societyId,visitorId,req.user.sub);
  }
}
