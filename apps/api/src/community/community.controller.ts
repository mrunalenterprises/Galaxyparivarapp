import { Body, Controller, Delete, Get, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PermissionGuard } from '../auth/permission.guard';
import { RequirePermission } from '../auth/require-permission.decorator';
import { CreateAnnouncementDto } from './dto/create-announcement.dto';
import { CreateFeedbackDto } from './dto/create-feedback.dto';
import { DecideFeedbackDto } from './dto/decide-feedback.dto';
import { RegisterPushDeviceDto } from './dto/register-push-device.dto';
import { UnregisterPushDeviceDto } from './dto/unregister-push-device.dto';
import { CommunityService } from './community.service';
interface AuthRequest extends Request { user:{sub:string}; }
@Controller('societies/:societyId')
@UseGuards(JwtAuthGuard,PermissionGuard)
export class CommunityController {
 constructor(private readonly community:CommunityService){}
 @Get('announcements') @RequirePermission('announcements.read')
 announcements(@Param('societyId') id:string){return this.community.announcements(id);}
 @Post('announcements') @RequirePermission('announcements.manage')
 createAnnouncement(@Param('societyId') id:string,@Req() req:AuthRequest,@Body() dto:CreateAnnouncementDto){return this.community.createAnnouncement(id,req.user.sub,dto);}
 @Get('feedback') @RequirePermission('complaints.manage')
 feedback(@Param('societyId') id:string,@Query('status') status?:string){return this.community.feedback(id,status);}
 @Get('my/feedback') @RequirePermission('complaints.read')
 myFeedback(@Param('societyId') id:string,@Req() req:AuthRequest){return this.community.myFeedback(id,req.user.sub);}
 @Post('feedback') @RequirePermission('complaints.read')
 submitFeedback(@Param('societyId') id:string,@Req() req:AuthRequest,@Body() dto:CreateFeedbackDto){return this.community.submitFeedback(id,req.user.sub,dto);}
 @Patch('feedback/:feedbackId/decision') @RequirePermission('complaints.manage')
 decideFeedback(@Param('societyId') id:string,@Param('feedbackId') feedbackId:string,@Req() req:AuthRequest,@Body() dto:DecideFeedbackDto){return this.community.decideFeedback(id,feedbackId,req.user.sub,dto);}
 @Post('push-devices') @RequirePermission('notifications.read')
 registerPushDevice(@Param('societyId') id:string,@Req() req:AuthRequest,@Body() dto:RegisterPushDeviceDto){return this.community.registerPushDevice(id,req.user.sub,dto);}
 @Delete('push-devices') @RequirePermission('notifications.read')
 unregisterPushDevice(@Param('societyId') id:string,@Req() req:AuthRequest,@Body() dto:UnregisterPushDeviceDto){return this.community.unregisterPushDevice(id,req.user.sub,dto.token);}
 @Get('notifications') @RequirePermission('notifications.read')
 notifications(@Param('societyId') id:string,@Req() req:AuthRequest){return this.community.notifications(id,req.user.sub);}
 @Patch('notifications/:notificationId/read') @RequirePermission('notifications.read')
 markRead(@Param('societyId') id:string,@Param('notificationId') notificationId:string,@Req() req:AuthRequest){return this.community.markRead(id,notificationId,req.user.sub);}
}