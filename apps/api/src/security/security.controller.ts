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
  list(@Param('societyId') societyId:string,@Query('status') status?:string,
    @Query('from') from?:string,@Query('to') to?:string,@Query('wingId') wingId?:string,@Query('flatId') flatId?:string) {
    this.validateDates(from,to);
    return this.security.list(societyId,{status,from,to,wingId,flatId});
  }

  @Get('reports/daily')
  @RequirePermission('security.visitors.read')
  dailyReport(@Param('societyId') societyId:string,@Query('date') date?:string) {
    const reportDate=date||new Date().toISOString().slice(0,10);
    this.validateDates(reportDate,reportDate);
    return this.security.dailyReport(societyId,reportDate);
  }

  @Get('export')
  @RequirePermission('security.visitors.read')
  async export(@Param('societyId') societyId:string,@Query('status') status:string|undefined,
    @Query('from') from:string|undefined,@Query('to') to:string|undefined,
    @Query('wingId') wingId:string|undefined,@Query('flatId') flatId:string|undefined,@Res() res:Response) {
    this.validateDates(from,to);
    const rows=await this.security.list(societyId,{status,from,to,wingId,flatId,limit:5000});
    const columns=['createdAt','wingCode','flatNumber','visitorName','mobileNumber','visitorType','purpose','vehicleNumber','status','entryAt','exitAt','registeredBy','reviewedBy','reviewNote'];
    const csv=[columns.join(','),...rows.map(row=>columns.map(key=>this.csvCell(row[key])).join(','))].join('\\r\\n');
    res.setHeader('Content-Type','text/csv; charset=utf-8');
    res.setHeader('Content-Disposition','attachment; filename="galaxy-parivar-visitor-history.csv"');
    res.setHeader('Cache-Control','private, no-store');
    res.send('\\uFEFF'+csv);
  }

  private validateDates(from?:string,to?:string) {
    const valid=(value?:string)=>!value||(/^\\d{4}-\\d{2}-\\d{2}$/.test(value)&&!Number.isNaN(Date.parse(value+'T00:00:00Z'))&&new Date(value+'T00:00:00Z').toISOString().slice(0,10)===value);
    if(!valid(from)||!valid(to)) throw new BadRequestException('Dates must use YYYY-MM-DD format');
    if(from&&to&&from>to) throw new BadRequestException('From date cannot be after To date');
  }

  private csvCell(value:unknown) {
    const raw=value===null||value===undefined?'':value instanceof Date?value.toISOString():String(value);
    return '"'+raw.replace(/"/g,'""')+'"';
  }

  @Get('audit')
  @RequirePermission('security.visitors.audit.read')
  securityAudit(@Param('societyId') societyId:string,@Query('from') from?:string,@Query('to') to?:string) {
    this.validateDates(from,to);
    return this.security.securityAudit(societyId,from,to);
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

  @Get('shifts/my')
  @RequirePermission('security.shifts.read')
  myShifts(@Param('societyId') societyId:string,@Req() req:AuthRequest) {
    return this.security.myShifts(societyId,req.user.sub);
  }

  @Get('shifts')
  @RequirePermission('security.shifts.manage')
  shifts(@Param('societyId') societyId:string) {
    return this.security.listShifts(societyId);
  }

  @Post('shifts')
  @RequirePermission('security.shifts.manage')
  createShift(@Param('societyId') societyId:string,@Req() req:AuthRequest,@Body() dto:{guardUserId:string;shiftStart:string;shiftEnd:string}) {
    if(!dto.guardUserId||!dto.shiftStart||!dto.shiftEnd) throw new BadRequestException('Guard and shift start/end are required');
    return this.security.createShift(societyId,req.user.sub,dto);
  }

  @Post('shifts/:shiftId/check-in')
  @RequirePermission('security.attendance.manage')
  dutyCheckIn(@Param('societyId') societyId:string,@Param('shiftId') shiftId:string,@Req() req:AuthRequest,@Body() dto:{note?:string}) {
    return this.security.dutyAction(societyId,shiftId,req.user.sub,'check-in',dto?.note);
  }

  @Post('shifts/:shiftId/check-out')
  @RequirePermission('security.attendance.manage')
  dutyCheckOut(@Param('societyId') societyId:string,@Param('shiftId') shiftId:string,@Req() req:AuthRequest,@Body() dto:{note?:string}) {
    return this.security.dutyAction(societyId,shiftId,req.user.sub,'check-out',dto?.note);
  }

  @Get('handovers/my')
  @RequirePermission('security.handover.manage')
  handovers(@Param('societyId') societyId:string,@Req() req:AuthRequest) {
    return this.security.handovers(societyId,req.user.sub);
  }

  @Post('shifts/:shiftId/handovers')
  @RequirePermission('security.handover.manage')
  createHandover(@Param('societyId') societyId:string,@Param('shiftId') shiftId:string,@Req() req:AuthRequest,@Body() dto:{toGuardUserId:string;note:string}) {
    if(!dto.toGuardUserId||!dto.note?.trim()) throw new BadRequestException('Receiving guard and handover note are required');
    return this.security.createHandover(societyId,shiftId,req.user.sub,dto);
  }

  @Post('handovers/:handoverId/acknowledge')
  @RequirePermission('security.handover.manage')
  acknowledgeHandover(@Param('societyId') societyId:string,@Param('handoverId') handoverId:string,@Req() req:AuthRequest) {
    return this.security.acknowledgeHandover(societyId,handoverId,req.user.sub);
  }

}
