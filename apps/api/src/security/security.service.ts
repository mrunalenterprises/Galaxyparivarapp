import { ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { createHash, randomBytes } from 'crypto';
import { Pool } from 'pg';
import { PG_POOL } from '../database/database.constants';
import { PushNotificationService } from '../community/push-notification.service';

@Injectable()
export class SecurityService {
  constructor(@Inject(PG_POOL) private readonly pool: Pool, private readonly push: PushNotificationService) {}

  async register(societyId: string, actorUserId: string, dto: {
    flatId: string; visitorName: string; mobileNumber?: string; purpose: string;
    visitorType: string; vehicleNumber?: string;
  }) {
    const flat = await this.pool.query(
      'SELECT id FROM flats WHERE id=$1 AND society_id=$2 AND is_active=TRUE',
      [dto.flatId, societyId],
    );
    if (!flat.rows[0]) throw new NotFoundException('Active flat not found in this society');
    const result = await this.pool.query(
      `INSERT INTO society_visitors
        (society_id,flat_id,visitor_name,mobile_number,purpose,visitor_type,vehicle_number,created_by_user_id)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
       RETURNING id,flat_id AS "flatId",visitor_name AS "visitorName",
         mobile_number AS "mobileNumber",purpose,visitor_type AS "visitorType",
         vehicle_number AS "vehicleNumber",status,created_at AS "createdAt"`,
      [societyId,dto.flatId,dto.visitorName.trim(),dto.mobileNumber || null,
        dto.purpose.trim(),dto.visitorType,dto.vehicleNumber?.trim() || null,actorUserId],
    );
    const visitor = result.rows[0];
    const owners = await this.pool.query<{userId:string;fullName:string}>(
      `SELECT DISTINCT m.linked_user_id AS "userId",m.full_name AS "fullName"
       FROM flat_memberships fm
       JOIN members m ON m.id=fm.member_id
       WHERE fm.flat_id=$1 AND fm.status='active' AND fm.relationship='owner'
         AND m.society_id=$2 AND m.is_active=TRUE AND m.linked_user_id IS NOT NULL`,
      [dto.flatId,societyId],
    );
    for (const owner of owners.rows) {
      const title = 'Visitor approval required';
      const message = visitor.visitorName+' तुमच्या Flat मध्ये येण्यासाठी Gate वर आले आहेत. कारण: '+visitor.purpose;
      await this.pool.query(
        `INSERT INTO user_notifications(society_id,user_id,title,message,notification_type,entity_type,entity_id)
         VALUES($1,$2,$3,$4,'visitor_approval','society_visitor',$5)`,
        [societyId,owner.userId,title,message,visitor.id],
      );
      await this.push.sendToUser(societyId,owner.userId,title,message,'society_visitor',visitor.id);
    }
    await this.audit(societyId, actorUserId, 'visitor.registered', visitor.id, { flatId: dto.flatId, ownerAlerts: owners.rows.length });
    return {...visitor, ownerAlertCount:owners.rows.length, awaitingOwnerApproval:true};
  }

  async pendingOwnerApprovals(societyId:string,userId:string) {
    const result=await this.pool.query(
      `SELECT v.id,v.visitor_name AS "visitorName",v.mobile_number AS "mobileNumber",
        v.purpose,v.visitor_type AS "visitorType",v.vehicle_number AS "vehicleNumber",
        v.created_at AS "createdAt",w.code AS "wingCode",f.flat_number AS "flatNumber"
       FROM society_visitors v
       JOIN flats f ON f.id=v.flat_id JOIN wings w ON w.id=f.wing_id
       JOIN flat_memberships fm ON fm.flat_id=v.flat_id AND fm.status='active' AND fm.relationship='owner'
       JOIN members m ON m.id=fm.member_id AND m.linked_user_id=$2 AND m.society_id=$1 AND m.is_active=TRUE
       WHERE v.society_id=$1 AND v.status='pending'
       ORDER BY v.created_at DESC LIMIT 100`,
      [societyId,userId],
    );
    return result.rows;
  }

  async ownerDecision(societyId:string,visitorId:string,userId:string,dto:{status:'approved'|'denied';reviewNote?:string}) {
    const result=await this.pool.query(
      `UPDATE society_visitors v
       SET status=$4,reviewed_by_user_id=$3,review_note=$5,owner_responded_at=NOW(),updated_at=NOW()
       WHERE v.id=$1 AND v.society_id=$2 AND v.status='pending'
         AND EXISTS (
           SELECT 1 FROM flat_memberships fm
           JOIN members m ON m.id=fm.member_id
           WHERE fm.flat_id=v.flat_id AND fm.status='active' AND fm.relationship='owner'
             AND m.linked_user_id=$3 AND m.society_id=$2 AND m.is_active=TRUE
         )
       RETURNING v.id,v.flat_id AS "flatId",v.visitor_name AS "visitorName",v.status`,
      [visitorId,societyId,userId,dto.status,dto.reviewNote?.trim()||null],
    );
    if(!result.rows[0]) throw new ConflictException('Visitor request is no longer pending or you are not an active linked owner of this flat');
    let qrPassToken:string|undefined;
    let qrPassExpiresAt:string|undefined;
    if(dto.status==='approved') {
      qrPassToken=randomBytes(32).toString('hex');
      const expires=await this.pool.query(
        `INSERT INTO society_visitor_qr_passes(society_id,visitor_id,token_hash,expires_at)
         VALUES($1,$2,$3,NOW()+INTERVAL '24 hours')
         ON CONFLICT(visitor_id) DO UPDATE SET token_hash=EXCLUDED.token_hash,
           expires_at=EXCLUDED.expires_at,redeemed_at=NULL,created_at=NOW()
         RETURNING expires_at AS "expiresAt"`,
        [societyId,visitorId,createHash('sha256').update(qrPassToken).digest('hex')],
      );
      qrPassExpiresAt=expires.rows[0].expiresAt;
    }
    await this.audit(societyId,userId,'visitor.owner_'+dto.status,visitorId,{reviewNote:dto.reviewNote||null,qrPassIssued:!!qrPassToken});
    const gateUsers=await this.pool.query<{userId:string}>(
      `SELECT DISTINCT ur.user_id AS "userId" FROM user_roles ur
       JOIN roles r ON r.id=ur.role_id WHERE ur.society_id=$1 AND r.code='security_guard'`,
      [societyId],
    );
    const title=dto.status==='approved'?'Visitor approved by flat owner':'Visitor denied by flat owner';
    const message=result.rows[0].visitorName+' — '+(dto.status==='approved'?'Gate check-in allowed':'Entry denied')+'.';
    for(const guard of gateUsers.rows) {
      await this.pool.query(
        `INSERT INTO user_notifications(society_id,user_id,title,message,notification_type,entity_type,entity_id)
         VALUES($1,$2,$3,$4,'visitor_status','society_visitor',$5)`,
        [societyId,guard.userId,title,message,visitorId],
      );
      await this.push.sendToUser(societyId,guard.userId,title,message,'society_visitor',visitorId);
    }
    return {...result.rows[0],...(qrPassToken?{qrPassToken,qrPassExpiresAt}: {})};
  }

  async list(societyId: string, filters: {status?:string;from?:string;to?:string;wingId?:string;flatId?:string;limit?:number} = {}) {
    const valid = filters.status && ['pending','approved','denied','checked_in','checked_out'].includes(filters.status) ? filters.status : null;
    const from = filters.from || null;
    const to = filters.to || null;
    const result = await this.pool.query(
      `SELECT v.id,v.flat_id AS "flatId",w.id AS "wingId",w.code AS "wingCode",f.flat_number AS "flatNumber",
        v.visitor_name AS "visitorName",v.mobile_number AS "mobileNumber",v.purpose,
        v.visitor_type AS "visitorType",v.vehicle_number AS "vehicleNumber",v.status,
        v.entry_at AS "entryAt",v.exit_at AS "exitAt",v.review_note AS "reviewNote",
        v.created_at AS "createdAt",creator.full_name AS "registeredBy",
        reviewer.full_name AS "reviewedBy",
        ARRAY(SELECT p.photo_type FROM society_visitor_photos p WHERE p.visitor_id=v.id ORDER BY p.photo_type) AS "photoTypes"
       FROM society_visitors v
       JOIN flats f ON f.id=v.flat_id
       JOIN wings w ON w.id=f.wing_id
       JOIN users creator ON creator.id=v.created_by_user_id
       LEFT JOIN users reviewer ON reviewer.id=v.reviewed_by_user_id
       WHERE v.society_id=$1 AND ($2::text IS NULL OR v.status=$2)
         AND ($3::date IS NULL OR v.created_at >= $3::date)
         AND ($4::date IS NULL OR v.created_at < ($4::date + INTERVAL '1 day'))
         AND ($5::uuid IS NULL OR w.id=$5)
         AND ($6::uuid IS NULL OR f.id=$6)
       ORDER BY v.created_at DESC LIMIT $7`,
      [societyId,valid,from,to,filters.wingId||null,filters.flatId||null,Math.min(Math.max(filters.limit||300,1),5000)],
    );
    return result.rows;
  }

  async dailyReport(societyId:string, date:string) {
    const result=await this.pool.query(
      `SELECT COUNT(*)::int AS "totalVisitors",
        COUNT(*) FILTER(WHERE status='pending')::int AS "pendingApproval",
        COUNT(*) FILTER(WHERE status='approved')::int AS "approved",
        COUNT(*) FILTER(WHERE status='denied')::int AS "denied",
        COUNT(*) FILTER(WHERE status='checked_in')::int AS "currentlyInside",
        COUNT(*) FILTER(WHERE status='checked_out')::int AS "checkedOut",
        COUNT(*) FILTER(WHERE entry_at::date=$2::date)::int AS "entries",
        COUNT(*) FILTER(WHERE exit_at::date=$2::date)::int AS "exits"
       FROM society_visitors WHERE society_id=$1 AND created_at >= $2::date
         AND created_at < ($2::date + INTERVAL '1 day')`,
      [societyId,date],
    );
    return {date,...result.rows[0]};
  }

  async savePhoto(societyId:string,visitorId:string,actorUserId:string,photoType:'visitor'|'vehicle'|'entry'|'exit',mimeType:string,data:Buffer) {
    const visitor=await this.pool.query(
      "SELECT id,status FROM society_visitors WHERE id=$1 AND society_id=$2",
      [visitorId,societyId],
    );
    if(!visitor.rows[0]) throw new NotFoundException('Visitor not found');
    if(photoType==='entry'&&visitor.rows[0].status!=='approved') throw new ConflictException('Entry photo can be added only after owner approval');
    if(photoType==='exit'&&visitor.rows[0].status!=='checked_in') throw new ConflictException('Exit photo can be added only while visitor is inside');
    const saved=await this.pool.query(
      `INSERT INTO society_visitor_photos(society_id,visitor_id,photo_type,mime_type,photo_data,captured_by_user_id)
       VALUES($1,$2,$3,$4,$5,$6)
       ON CONFLICT(visitor_id,photo_type) DO UPDATE SET mime_type=EXCLUDED.mime_type,
         photo_data=EXCLUDED.photo_data,captured_by_user_id=EXCLUDED.captured_by_user_id,created_at=NOW()
       RETURNING id,photo_type AS "photoType",mime_type AS "mimeType",created_at AS "createdAt"`,
      [societyId,visitorId,photoType,mimeType,data,actorUserId],
    );
    await this.audit(societyId,actorUserId,'visitor.photo_'+photoType,visitorId,{mimeType,bytes:data.length});
    return saved.rows[0];
  }

  async getPhoto(societyId:string,visitorId:string,photoType:string) {
    const result=await this.pool.query(
      'SELECT mime_type AS "mimeType",photo_data AS "photoData" FROM society_visitor_photos WHERE society_id=$1 AND visitor_id=$2 AND photo_type=$3',
      [societyId,visitorId,photoType],
    );
    if(!result.rows[0]) throw new NotFoundException('Visitor photo not found');
    return result.rows[0];
  }

  async checkInWithQr(societyId:string,visitorId:string,actorUserId:string,token:string,mimeType:string,photoData:Buffer) {
    if(!/^[a-f0-9]{64}$/.test(token)) { await this.audit(societyId,actorUserId,'visitor.qr_rejected',visitorId,{reason:'invalid_token_format'}); throw new ConflictException('Invalid visitor QR pass'); }
    if(!['image/jpeg','image/png','image/webp'].includes(mimeType)) { await this.audit(societyId,actorUserId,'visitor.qr_rejected',visitorId,{reason:'unsupported_photo_type'}); throw new ConflictException('Unsupported entry photo type'); }
    if(!photoData?.length||photoData.length>5*1024*1024) { await this.audit(societyId,actorUserId,'visitor.qr_rejected',visitorId,{reason:'invalid_entry_photo'}); throw new ConflictException('Entry photo is required and must be 5 MB or smaller'); }
    const tokenHash=createHash('sha256').update(token).digest('hex');
    const client=await this.pool.connect();
    try {
      await client.query('BEGIN');
      const result=await client.query(
        `WITH valid_pass AS (
           UPDATE society_visitor_qr_passes p SET redeemed_at=NOW()
           WHERE p.visitor_id=$1 AND p.society_id=$2 AND p.token_hash=$3
             AND p.redeemed_at IS NULL AND p.expires_at>NOW()
             AND EXISTS(SELECT 1 FROM society_visitors v WHERE v.id=p.visitor_id AND v.status='approved')
           RETURNING p.visitor_id
         )
         UPDATE society_visitors v SET status='checked_in',entry_at=NOW(),updated_at=NOW()
         FROM valid_pass p WHERE v.id=p.visitor_id AND v.society_id=$2 AND v.status='approved'
         RETURNING v.id,v.visitor_name AS "visitorName",v.mobile_number AS "mobileNumber",
           v.purpose,v.visitor_type AS "visitorType",v.vehicle_number AS "vehicleNumber",
           v.status,v.entry_at AS "entryAt",v.flat_id AS "flatId"`,
        [visitorId,societyId,tokenHash],
      );
      if(!result.rows[0]) throw new ConflictException('QR pass is invalid, expired, already used, or visitor is not approved');
      await client.query(
        `INSERT INTO society_visitor_photos(society_id,visitor_id,photo_type,mime_type,photo_data,captured_by_user_id)
         VALUES($1,$2,'entry',$3,$4,$5)`,
        [societyId,visitorId,mimeType,photoData,actorUserId],
      );
      await client.query('COMMIT');
      await this.audit(societyId,actorUserId,'visitor.qr_checked_in',visitorId,{entryPhotoBytes:photoData.length});
      return result.rows[0];
    } catch(error) {
      await client.query('ROLLBACK');
      try { await this.audit(societyId,actorUserId,'visitor.qr_rejected',visitorId,{reason:'pass_invalid_expired_reused_or_unapproved'}); } catch { /* preserve the original gate error */ }
      throw error;
    } finally {
      client.release();
    }
  }

  async checkIn(societyId: string, visitorId: string, actorUserId: string) {
    const result = await this.pool.query(
      `UPDATE society_visitors SET status='checked_in',entry_at=NOW(),updated_at=NOW()
       WHERE id=$1 AND society_id=$2 AND status='approved'
       RETURNING id,visitor_name AS "visitorName",status,entry_at AS "entryAt"`,
      [visitorId,societyId],
    );
    if (!result.rows[0]) throw new ConflictException('Only approved visitors can check in');
    await this.audit(societyId,actorUserId,'visitor.checked_in',visitorId,{});
    return result.rows[0];
  }

  async checkOut(societyId: string, visitorId: string, actorUserId: string) {
    const result = await this.pool.query(
      `UPDATE society_visitors SET status='checked_out',exit_at=NOW(),updated_at=NOW()
       WHERE id=$1 AND society_id=$2 AND status='checked_in'
       RETURNING id,visitor_name AS "visitorName",status,entry_at AS "entryAt",exit_at AS "exitAt"`,
      [visitorId,societyId],
    );
    if (!result.rows[0]) throw new ConflictException('Visitor is not currently checked in');
    await this.audit(societyId,actorUserId,'visitor.checked_out',visitorId,{});
    return result.rows[0];
  }

  async securityAudit(societyId:string,from?:string,to?:string) {
    const events=await this.pool.query(
      `SELECT a.id,a.action,a.entity_id AS "visitorId",a.details,a.created_at AS "createdAt",
        u.full_name AS "actorName",u.mobile_number AS "actorMobile",
        v.visitor_name AS "visitorName",v.mobile_number AS "visitorMobile",
        w.code AS "wingCode",f.flat_number AS "flatNumber"
       FROM audit_logs a
       LEFT JOIN users u ON u.id=a.actor_user_id
       LEFT JOIN society_visitors v ON v.id::text=a.entity_id AND v.society_id=a.society_id
       LEFT JOIN flats f ON f.id=v.flat_id
       LEFT JOIN wings w ON w.id=f.wing_id
       WHERE a.society_id=$1 AND a.entity_type='society_visitor'
         AND a.action LIKE 'visitor.%'
         AND ($2::date IS NULL OR a.created_at >= $2::date)
         AND ($3::date IS NULL OR a.created_at < ($3::date + INTERVAL '1 day'))
       ORDER BY a.created_at DESC LIMIT 500`,
      [societyId,from||null,to||null],
    );
    const repeated=await this.pool.query(
      `SELECT mobile_number AS "visitorMobile",COUNT(*)::int AS "attemptCount",
        MAX(visitor_name) AS "visitorName",MAX(created_at) AS "lastSeenAt",
        COUNT(DISTINCT flat_id)::int AS "flatCount"
       FROM society_visitors
       WHERE society_id=$1 AND mobile_number IS NOT NULL AND mobile_number<>''
         AND created_at>=NOW()-INTERVAL '24 hours'
       GROUP BY mobile_number HAVING COUNT(*)>=3
       ORDER BY COUNT(*) DESC LIMIT 100`,
      [societyId],
    );
    const denied=await this.pool.query(
      `SELECT v.flat_id AS "flatId",w.code AS "wingCode",f.flat_number AS "flatNumber",
        COUNT(*)::int AS "deniedCount",MAX(v.updated_at) AS "lastDeniedAt"
       FROM society_visitors v JOIN flats f ON f.id=v.flat_id JOIN wings w ON w.id=f.wing_id
       WHERE v.society_id=$1 AND v.status='denied' AND v.updated_at>=NOW()-INTERVAL '24 hours'
       GROUP BY v.flat_id,w.code,f.flat_number HAVING COUNT(*)>=3
       ORDER BY COUNT(*) DESC LIMIT 100`,
      [societyId],
    );
    const qrRejected=events.rows.filter((e:any)=>e.action==='visitor.qr_rejected').length;
    const alerts=[
      ...repeated.rows.map((r:any)=>({type:'repeated_mobile',severity:'warning',title:'Repeated visitor registrations',description:r.visitorMobile+' — '+r.attemptCount+' registrations in 24 hours across '+r.flatCount+' flats',...r})),
      ...denied.rows.map((r:any)=>({type:'repeated_denial',severity:'review',title:'Multiple denied visitor requests',description:r.wingCode+'-'+r.flatNumber+' — '+r.deniedCount+' denied requests in 24 hours',...r})),
      ...(qrRejected?[{type:'qr_rejected',severity:'review',title:'Rejected QR attempts',description:qrRejected+' rejected QR attempts in the selected audit period'}]:[]),
    ];
    return {events:events.rows,alerts,summary:{events:events.rowCount||0,repeatedMobileGroups:repeated.rowCount||0,repeatedDenialFlats:denied.rowCount||0,rejectedQrAttempts:qrRejected}};
  }


  async myShifts(societyId:string,userId:string) {
    const q=await this.pool.query(
      'SELECT sh.id,sh.shift_start AS "shiftStart",sh.shift_end AS "shiftEnd",sh.status,a.check_in_at AS "checkInAt",a.check_out_at AS "checkOutAt" FROM security_guard_shifts sh LEFT JOIN security_guard_attendance a ON a.shift_id=sh.id WHERE sh.society_id=$1 AND sh.guard_user_id=$2 AND sh.shift_start>=NOW()-INTERVAL \'2 days\' ORDER BY sh.shift_start LIMIT 30',[societyId,userId]);
    return q.rows;
  }

  async listShifts(societyId:string) {
    const q=await this.pool.query(
      'SELECT sh.id,sh.guard_user_id AS "guardUserId",u.full_name AS "guardName",u.mobile_number AS "guardMobile",sh.shift_start AS "shiftStart",sh.shift_end AS "shiftEnd",sh.status,a.check_in_at AS "checkInAt",a.check_out_at AS "checkOutAt" FROM security_guard_shifts sh JOIN users u ON u.id=sh.guard_user_id LEFT JOIN security_guard_attendance a ON a.shift_id=sh.id WHERE sh.society_id=$1 ORDER BY sh.shift_start DESC LIMIT 300',[societyId]);
    return q.rows;
  }

  async createShift(societyId:string,actorUserId:string,dto:{guardUserId:string;shiftStart:string;shiftEnd:string}) {
    if(new Date(dto.shiftEnd)<=new Date(dto.shiftStart)) throw new ConflictException('Shift end must be after shift start');
    const guard=await this.pool.query("SELECT 1 FROM user_roles ur JOIN roles r ON r.id=ur.role_id WHERE ur.user_id=$1 AND ur.society_id=$2 AND r.code='security_guard' LIMIT 1",[dto.guardUserId,societyId]);
    if(!guard.rows[0]) throw new NotFoundException('Security guard account not found in this society');
    const q=await this.pool.query('INSERT INTO security_guard_shifts(society_id,guard_user_id,shift_start,shift_end,created_by_user_id) VALUES($1,$2,$3,$4,$5) RETURNING id,guard_user_id AS "guardUserId",shift_start AS "shiftStart",shift_end AS "shiftEnd",status',[societyId,dto.guardUserId,dto.shiftStart,dto.shiftEnd,actorUserId]);
    await this.audit(societyId,actorUserId,'guard.shift_created',q.rows[0].id,{guardUserId:dto.guardUserId});
    return q.rows[0];
  }

  async dutyAction(societyId:string,shiftId:string,userId:string,action:'check-in'|'check-out',note?:string) {
    const client=await this.pool.connect();
    try {
      await client.query('BEGIN');
      const sh=await client.query('SELECT id,status FROM security_guard_shifts WHERE id=$1 AND society_id=$2 AND guard_user_id=$3 FOR UPDATE',[shiftId,societyId,userId]);
      if(!sh.rows[0]) throw new NotFoundException('Your assigned shift was not found');
      if(action==='check-in') {
        if(sh.rows[0].status!=='scheduled') throw new ConflictException('This shift is not available for check-in');
        await client.query('INSERT INTO security_guard_attendance(shift_id,guard_user_id,check_in_note) VALUES($1,$2,$3)',[shiftId,userId,note?.trim()||null]);
        await client.query("UPDATE security_guard_shifts SET status='active',updated_at=NOW() WHERE id=$1",[shiftId]);
      } else {
        const q=await client.query('UPDATE security_guard_attendance SET check_out_at=NOW(),check_out_note=$3 WHERE shift_id=$1 AND guard_user_id=$2 AND check_out_at IS NULL AND check_in_at IS NOT NULL RETURNING id',[shiftId,userId,note?.trim()||null]);
        if(!q.rows[0]) throw new ConflictException('Duty is not checked in or has already ended');
        await client.query("UPDATE security_guard_shifts SET status='completed',updated_at=NOW() WHERE id=$1",[shiftId]);
      }
      await client.query('COMMIT');
      await this.audit(societyId,userId,'guard.duty_'+action,shiftId,{note:note?.trim()||null});
      return {shiftId,status:action==='check-in'?'active':'completed'};
    } catch(error) { await client.query('ROLLBACK'); throw error; }
    finally { client.release(); }
  }

  async handovers(societyId:string,userId:string) {
    const q=await this.pool.query('SELECT h.id,h.shift_id AS "shiftId",h.from_guard_user_id AS "fromGuardUserId",fu.full_name AS "fromGuardName",h.to_guard_user_id AS "toGuardUserId",tu.full_name AS "toGuardName",h.note,h.created_at AS "createdAt",h.acknowledged_at AS "acknowledgedAt" FROM security_guard_handovers h JOIN users fu ON fu.id=h.from_guard_user_id JOIN users tu ON tu.id=h.to_guard_user_id WHERE h.society_id=$1 AND (h.from_guard_user_id=$2 OR h.to_guard_user_id=$2) ORDER BY h.created_at DESC LIMIT 100',[societyId,userId]);
    return q.rows;
  }

  async createHandover(societyId:string,shiftId:string,userId:string,dto:{toGuardUserId:string;note:string}) {
    const sh=await this.pool.query('SELECT id FROM security_guard_shifts WHERE id=$1 AND society_id=$2 AND guard_user_id=$3',[shiftId,societyId,userId]);
    if(!sh.rows[0]) throw new NotFoundException('Assigned shift not found');
    const recipient=await this.pool.query("SELECT 1 FROM user_roles ur JOIN roles r ON r.id=ur.role_id WHERE ur.user_id=$1 AND ur.society_id=$2 AND r.code='security_guard'",[dto.toGuardUserId,societyId]);
    if(!recipient.rows[0]) throw new NotFoundException('Receiving security guard not found');
    const q=await this.pool.query('INSERT INTO security_guard_handovers(society_id,shift_id,from_guard_user_id,to_guard_user_id,note) VALUES($1,$2,$3,$4,$5) RETURNING id,shift_id AS "shiftId",to_guard_user_id AS "toGuardUserId",note,created_at AS "createdAt"',[societyId,shiftId,userId,dto.toGuardUserId,dto.note.trim()]);
    await this.audit(societyId,userId,'guard.handover_created',shiftId,{handoverId:q.rows[0].id});
    await this.pool.query("INSERT INTO user_notifications(society_id,user_id,title,message,notification_type,entity_type,entity_id) VALUES($1,$2,'Gate duty handover','तुमच्यासाठी नवीन Gate Duty handover note आहे.','guard_handover','security_guard_handover',$3)",[societyId,dto.toGuardUserId,q.rows[0].id]);
    await this.push.sendToUser(societyId,dto.toGuardUserId,'Gate duty handover','तुमच्यासाठी नवीन Gate Duty handover note आहे.','security_guard_handover',q.rows[0].id);
    return q.rows[0];
  }

  async acknowledgeHandover(societyId:string,handoverId:string,userId:string) {
    const q=await this.pool.query('UPDATE security_guard_handovers SET acknowledged_at=NOW() WHERE id=$1 AND society_id=$2 AND to_guard_user_id=$3 AND acknowledged_at IS NULL RETURNING id,acknowledged_at AS "acknowledgedAt"',[handoverId,societyId,userId]);
    if(!q.rows[0]) throw new ConflictException('Handover not found, already acknowledged, or not assigned to you');
    await this.audit(societyId,userId,'guard.handover_acknowledged',handoverId,{});
    return q.rows[0];
  }

  private async audit(societyId:string,actorUserId:string,action:string,visitorId:string,details:Record<string,unknown>) {
    await this.pool.query(
      `INSERT INTO audit_logs(society_id,actor_user_id,action,entity_type,entity_id,details)
       VALUES($1,$2,$3,'society_visitor',$4,$5::jsonb)`,
      [societyId,actorUserId,action,visitorId,JSON.stringify(details)],
    );
  }
}
