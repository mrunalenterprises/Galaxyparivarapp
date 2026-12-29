import { Body, Controller, Get, Param, Post, Req, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PermissionGuard } from '../auth/permission.guard';
import { RequirePermission } from '../auth/require-permission.decorator';
import { CreateEventDto } from './dto/create-event.dto';
import { EventsService } from './events.service';

interface AuthRequest extends Request { user: { sub: string }; }

@Controller('societies/:societyId/events')
@UseGuards(JwtAuthGuard, PermissionGuard)
export class EventsController {
  constructor(private readonly events: EventsService) {}

  @Get()
  @RequirePermission('events.read')
  list(@Param('societyId') societyId: string) {
    return this.events.list(societyId);
  }

  @Get(':eventId')
  @RequirePermission('events.read')
  get(@Param('societyId') societyId: string, @Param('eventId') eventId: string) {
    return this.events.get(societyId, eventId);
  }

  @Post()
  @RequirePermission('events.manage')
  create(@Param('societyId') societyId: string, @Req() request: AuthRequest, @Body() dto: CreateEventDto) {
    return this.events.create(societyId, request.user.sub, dto);
  }

  @Post(':eventId/publish')
  @RequirePermission('events.manage')
  publish(@Param('societyId') societyId: string, @Param('eventId') eventId: string, @Req() request: AuthRequest) {
    return this.events.publish(societyId, eventId, request.user.sub);
  }
}
