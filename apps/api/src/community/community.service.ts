import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { Pool } from 'pg';
import { PG_POOL } from '../database/database.constants';
import { PushNotificationService } from './push-notification.service';
@Injectable()
export class CommunityService {
 constructor(@Inject(PG_POOL) private readonly pool:Pool, private readonly push:PushNotificationService){}
 async announcements(societyId:string){
  const r=await this.pool.query(`SELECT id,title,message,priority,status,published_at AS "publishedAt",created_at AS "createdAt" FROM society_announcements WHERE society_id=$1 AND status='published' ORDER BY CASE priority WHEN 'urgent' THEN 1 WHEN 'important' THEN 2 ELSE 3 END,created_at DESC`,[societyId]); return r.rows;
 }
 async createAnnouncement(societyId:string,actor:string,dto:{title:string;message:string;priority?:string;status?:string}){
  const status=dto.status||'published';
  const client=await this.pool.connect();
  try{await client.query('BEGIN');
   const r=await client.query(`INSERT INTO society_announcements(society_id,title,message,priority,status,created_by_user_id,published_at) VALUES($1,$2,$3,$4,$5,$6,CASE WHEN $5='published' THEN NOW() END) RETURNING id,title,message,priority,status,published_at AS "publishedAt",created_at AS "createdAt"`,[societyId,dto.title.trim(),dto.message.trim(),dto.priority||'normal',status,actor]);
   if(status==='published') await client.query(`INSERT INTO user_notifications(society_id,user_id,title,message,notification_type,entity_type,entity_id) SELECT DISTINCT $1,ur.user_id,$2,$3,'announcement','announcement',$4 FROM user_roles ur WHERE ur.society_id=$1 ON CONFLICT DO NOTHING`,[societyId,dto.title.trim(),dto.message.trim(),r.rows[0].id]);
   await client.query(`INSERT INTO audit_logs(society_id,actor_user_id,action,entity_type,entity_id,details) VALUES($1,$2,'announcement.created','society_announcement',$3,$4::jsonb)`,[societyId,actor,r.rows[0].id,JSON.stringify({status,priority:dto.priority||'normal'})]);
   await client.query('COMMIT');
   if(status==='published') await this.push.sendToSociety(societyId,dto.title.trim(),dto.message.trim(),'announcement',r.rows[0].id);
   return r.rows[0];
  }catch(e){await client.query('ROLLBACK');throw e;}finally{client.release();}
 }
 async submitFeedback(societyId:string,actor:string,dto:{category:string;subject:string;message:string}){
  const r=await this.pool.query(`INSERT INTO society_feedback(society_id,submitted_by_user_id,category,subject,message) VALUES($1,$2,$3,$4,$5) RETURNING id,category,subject,message,status,created_at AS "createdAt"`,[societyId,actor,dto.category,dto.subject.trim(),dto.message.trim()]);return r.rows[0];
 }
 async myFeedback(societyId:string,actor:string){
  const r=await this.pool.query(`SELECT id,category,subject,message,status,response,created_at AS "createdAt",reviewed_at AS "reviewedAt" FROM society_feedback WHERE society_id=$1 AND submitted_by_user_id=$2 ORDER BY created_at DESC`,[societyId,actor]);return r.rows;
 }
 async feedback(societyId:string,status?:string){
  const valid=status&&['open','in_progress','resolved','rejected'].includes(status)?status:null;
  const r=await this.pool.query(`SELECT f.id,f.category,f.subject,f.message,f.status,f.response,f.created_at AS "createdAt",u.full_name AS "submittedBy" FROM society_feedback f JOIN users u ON u.id=f.submitted_by_user_id WHERE f.society_id=$1 AND ($2::text IS NULL OR f.status=$2) ORDER BY f.created_at DESC`,[societyId,valid]);return r.rows;
 }
 async decideFeedback(societyId:string,id:string,actor:string,dto:{status:string;response?:string}){
  const r=await this.pool.query(`UPDATE society_feedback SET status=$3,response=$4,reviewed_by_user_id=$5,reviewed_at=NOW(),updated_at=NOW() WHERE id=$1 AND society_id=$2 RETURNING id,status,response,reviewed_at AS "reviewedAt"`,[id,societyId,dto.status,dto.response?.trim()||null,actor]);
  if(!r.rows[0])throw new NotFoundException('Feedback not found in this society');
  const owner=await this.pool.query(`SELECT submitted_by_user_id,subject FROM society_feedback WHERE id=$1`,[id]);
  await this.pool.query(`INSERT INTO user_notifications(society_id,user_id,title,message,notification_type,entity_type,entity_id) VALUES($1,$2,$3,$4,'feedback','society_feedback',$5)`,[societyId,owner.rows[0].submitted_by_user_id,'Feedback update: '+owner.rows[0].subject,dto.response?.trim()||'Your feedback status is now '+dto.status,id]);
  await this.pool.query(`INSERT INTO audit_logs(society_id,actor_user_id,action,entity_type,entity_id,details) VALUES($1,$2,'feedback.updated','society_feedback',$3,$4::jsonb)`,[societyId,actor,id,JSON.stringify({status:dto.status})]);
  await this.push.sendToUser(societyId,owner.rows[0].submitted_by_user_id,'तक्रार / सूचनेची स्थिती बदलली',dto.response?.trim()||'आपल्या feedback ची स्थिती '+dto.status+' झाली आहे.','society_feedback',id);
  return r.rows[0];
 }
 async registerPushDevice(societyId:string,userId:string,dto:{token:string;platform:'android'|'ios'}){
  return this.push.register(societyId,userId,dto.token,dto.platform);
 }
 async unregisterPushDevice(societyId:string,userId:string,token:string){
  return this.push.unregister(societyId,userId,token);
 }
 async notifications(societyId:string,userId:string){
  const r=await this.pool.query(`SELECT id,title,message,notification_type AS "type",entity_type AS "entityType",entity_id AS "entityId",read_at AS "readAt",created_at AS "createdAt" FROM user_notifications WHERE society_id=$1 AND user_id=$2 ORDER BY created_at DESC LIMIT 100`,[societyId,userId]);return r.rows;
 }
 async markRead(societyId:string,id:string,userId:string){
  const r=await this.pool.query(`UPDATE user_notifications SET read_at=COALESCE(read_at,NOW()) WHERE id=$1 AND society_id=$2 AND user_id=$3 RETURNING id,read_at AS "readAt"`,[id,societyId,userId]);
  if(!r.rows[0])throw new NotFoundException('Notification not found');return r.rows[0];
 }
}