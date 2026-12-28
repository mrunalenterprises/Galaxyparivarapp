import { BadRequestException, Controller, Get, Param, Post, Patch, Body, Query, Req, UseGuards, UploadedFile, UseInterceptors, Res } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Response } from 'express';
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

  @Post(':visitorId/photos/:photoType')
  @RequirePermission('security.visitors.photos.manage')
  @UseInterceptors(FileInterceptor('photo',{limits:{fileSize:5*1024*1024},fileFilter:(_req,file,cb)=>{
    const allowed=['image/jpeg','image/png','image/webp'];
    cb(allowed.includes(file.mimetype)?null:new BadRequestException('Only JPG, PNG or WebP photos are allowed'),allowed.includes(file.mimetype));
  }}))
  uploadPhoto(@Param('societyId') societyId:string,@Param('visitorId') visitorId:string,@Param('photoType') photoType:string,@Req() req:AuthRequest,@UploadedFile() file:any) {
    if(!['visitor','vehicle','entry','exit'].includes(photoType)) throw new BadRequestException('Invalid photo type');
    if(!file?.buffer) throw new BadRequestException('Photo file is required');
    return this.security.savePhoto(societyId,visitorId,req.user.sub,photoType as 'visitor'|'vehicle'|'entry'|'exit',file.mimetype,file.buffer);
  }

  @Get(':visitorId/photos/:photoType')
  @RequirePermission('security.visitors.photos.read')
  async getPhoto(@Param('societyId') societyId:string,@Param('visitorId') visitorId:string,@Param('photoType') photoType:string,@Res() res:Response) {
    if(!['visitor','vehicle','entry','exit'].includes(photoType)) throw new BadRequestException('Invalid photo type');
    const photo=await this.security.getPhoto(societyId,visitorId,photoType);
    res.setHeader('Content-Type',photo.mimeType);
    res.setHeader('Cache-Control','private, no-store');
    res.send(photo.photoData);
  }

  @Post(':visitorId/qr-check-in')
  @RequirePermission('security.visitors.qr.scan')
  @UseInterceptors(FileInterceptor('photo',{limits:{fileSize:5*1024*1024},fileFilter:(_req,file,cb)=>{
    const allowed=['image/jpeg','image/png','image/webp'];
    cb(allowed.includes(file.mimetype)?null:new BadRequestException('Only JPG, PNG or WebP photos are allowed'),allowed.includes(file.mimetype));
  }}))
  qrCheckIn(@Param('societyId') societyId:string,@Param('visitorId') visitorId:string,@Req() req:AuthRequest,@Body() body:{token?:string},@UploadedFile() file:any) {
    if(typeof body?.token!=='string') throw new BadRequestException('QR token is required');
    if(!file?.buffer) throw new BadRequestException('Entry photo is required');
    return this.security.checkInWithQr(societyId,visitorId,req.user.sub,body.token,file.mimetype,file.buffer);
  }

  @Post(':visitorId/check-out')
  @RequirePermission('security.visitors.manage')
  checkOut(@Param('societyId') societyId:string,@Param('visitorId') visitorId:string,@Req() req:AuthRequest) {
    return this.security.checkOut(societyId,visitorId,req.user.sub);
  }
}
