import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { CreateMemberDto } from './dto/create-member.dto';
import { MembersService } from './members.service';
@Controller('flats/:flatId/members')
export class MembersController {
 constructor(private readonly members: MembersService) {}
 @Post() create(@Param('flatId', ParseUUIDPipe) flatId: string, @Body() dto: CreateMemberDto) { return this.members.create(flatId, dto); }
 @Get() list(@Param('flatId', ParseUUIDPipe) flatId: string, @Query('includeInactive') includeInactive?: string) { return this.members.listForFlat(flatId, includeInactive === 'true'); }
}
