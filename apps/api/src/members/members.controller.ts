import { Body, Controller, Get, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PermissionGuard } from '../auth/permission.guard';
import { RequirePermission } from '../auth/require-permission.decorator';
import { CreateMemberDto } from './dto/create-member.dto';
import { CreateMembershipDto } from './dto/create-membership.dto';
import { UpdateMemberDto } from './dto/update-member.dto';
import { DecideMembershipDto } from './dto/decide-membership.dto';
import { LinkMemberAccountDto } from './dto/link-member-account.dto';
import { MembersService } from './members.service';

interface AuthRequest extends Request { user: { sub: string }; }

@Controller('societies/:societyId')
@UseGuards(JwtAuthGuard, PermissionGuard)
export class MembersController {
  constructor(private readonly members: MembersService) {}

  @Get('members/me/profile')
  @RequirePermission('members.profile.read')
  myProfile(@Param('societyId') societyId: string, @Req() request: AuthRequest) {
    return this.members.getMyProfile(societyId, request.user.sub);
  }

  @Post('members/:memberId/link-account')
  @RequirePermission('members.manage')
  linkAccount(@Param('societyId') societyId: string, @Param('memberId') memberId: string,
    @Req() request: AuthRequest, @Body() dto: LinkMemberAccountDto) {
    return this.members.linkLoginAccount(societyId, memberId, dto.userId, request.user.sub);
  }

  @Get('members')
  @RequirePermission('members.read')
  listMembers(@Param('societyId') societyId: string, @Query('search') search?: string) {
    return this.members.listMembers(societyId, search);
  }

  @Get('memberships/pending')
  @RequirePermission('members.read')
  listPendingMemberships(@Param('societyId') societyId: string) {
    return this.members.listPendingMemberships(societyId);
  }

  @Get('flats/:flatId/members')
  @RequirePermission('members.read')
  listFlatMembers(
    @Param('societyId') societyId: string,
    @Param('flatId') flatId: string,
  ) {
    return this.members.listFlatMembers(societyId, flatId);
  }

  @Post('memberships')
  @RequirePermission('members.manage')
  createMembership(
    @Param('societyId') societyId: string,
    @Req() request: AuthRequest,
    @Body() dto: CreateMembershipDto,
  ) {
    return this.members.createMembership(societyId, request.user.sub, dto);
  }

  @Post('members')
  @RequirePermission('members.manage')
  createMember(@Param('societyId') societyId: string, @Req() request: AuthRequest, @Body() dto: CreateMemberDto) {
    return this.members.createMember(societyId, request.user.sub, dto);
  }

  @Patch('memberships/:membershipId/decision')
  @RequirePermission('members.manage')
  decideMembership(@Param('societyId') societyId: string, @Param('membershipId') membershipId: string, @Req() request: AuthRequest, @Body() dto: DecideMembershipDto) {
    return this.members.decideMembership(societyId, membershipId, request.user.sub, dto.status);
  }

  @Patch('members/:memberId')
  @RequirePermission('members.manage')
  updateMember(
    @Param('societyId') societyId: string,
    @Param('memberId') memberId: string,
    @Req() request: AuthRequest,
    @Body() dto: UpdateMemberDto,
  ) {
    return this.members.updateMember(societyId, memberId, request.user.sub, dto);
  }
}
