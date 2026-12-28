import {
  Body, Controller, Get, Param, Patch, Post, Req, UseGuards,
} from '@nestjs/common';
import { Request } from 'express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PermissionGuard } from '../auth/permission.guard';
import { RequirePermission } from '../auth/require-permission.decorator';
import { CreateWingDto } from './dto/create-wing.dto';
import { UpdateWingDto } from './dto/update-wing.dto';
import { CreateFlatDto } from './dto/create-flat.dto';
import { UpdateFlatDto } from './dto/update-flat.dto';
import { SocietyService } from './society.service';

interface AuthRequest extends Request {
  user: { sub: string };
}

@Controller('societies/:societyId')
@UseGuards(JwtAuthGuard, PermissionGuard)
export class SocietyController {
  constructor(private readonly society: SocietyService) {}

  @Get()
  @RequirePermission('society.read')
  getSociety(@Param('societyId') societyId: string) {
    return this.society.getSociety(societyId);
  }

  @Get('wings')
  @RequirePermission('society.read')
  listWings(@Param('societyId') societyId: string) {
    return this.society.listWings(societyId);
  }

  @Post('wings')
  @RequirePermission('society.manage')
  createWing(
    @Param('societyId') societyId: string,
    @Req() request: AuthRequest,
    @Body() dto: CreateWingDto,
  ) {
    return this.society.createWing(societyId, request.user.sub, dto);
  }

  @Patch('wings/:wingId')
  @RequirePermission('society.manage')
  updateWing(
    @Param('societyId') societyId: string,
    @Param('wingId') wingId: string,
    @Req() request: AuthRequest,
    @Body() dto: UpdateWingDto,
  ) {
    return this.society.updateWing(societyId, wingId, request.user.sub, dto);
  }

  @Get('wings/:wingId/flats')
  @RequirePermission('society.read')
  listFlats(
    @Param('societyId') societyId: string,
    @Param('wingId') wingId: string,
  ) {
    return this.society.listFlats(societyId, wingId);
  }

  @Post('wings/:wingId/flats')
  @RequirePermission('society.manage')
  createFlat(
    @Param('societyId') societyId: string,
    @Param('wingId') wingId: string,
    @Req() request: AuthRequest,
    @Body() dto: CreateFlatDto,
  ) {
    return this.society.createFlat(societyId, wingId, request.user.sub, dto);
  }

  @Patch('wings/:wingId/flats/:flatId')
  @RequirePermission('society.manage')
  updateFlat(
    @Param('societyId') societyId: string,
    @Param('wingId') wingId: string,
    @Param('flatId') flatId: string,
    @Req() request: AuthRequest,
    @Body() dto: UpdateFlatDto,
  ) {
    return this.society.updateFlat(societyId, wingId, flatId, request.user.sub, dto);
  }
}
