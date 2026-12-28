import {
  ForbiddenException, Inject, Injectable, NotFoundException, ConflictException,
} from '@nestjs/common';
import { Pool } from 'pg';
import { PG_POOL } from '../database/database.constants';
import { CreateVisitorDto } from './dto/create-visitor.dto';

@Injectable()
export class VisitorsService {
  constructor(@Inject(PG_POOL) private readonly pool: Pool) {}

  async create(societyId: string, userId: string, dto: CreateVisitorDto) {
    const flat = await this.pool.query(
      'SELECT id FROM flats WHERE id = $1 AND society_id = $2 AND is_active = TRUE',
      [dto.flatId, societyId],
    );
    if (!flat.rows[0]) throw new NotFoundException('Active flat not found in this society');

    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const inserted = await client.query(
        `INSERT INTO visitors
          (society_id, flat_id, visitor_name, visitor_mobile, purpose, created_by_user_id)
         VALUES ($1,$2,$3,$4,$5,$6)
         RETURNING id, flat_id AS "flatId", visitor_name AS "visitorName",
           status, created_at AS "createdAt", expires_at AS "expiresAt"`,
        [societyId, dto.flatId, dto.visitorName.trim(), dto.visitorMobile ?? null,
          dto.purpose?.trim() ?? null, userId],
      );
      const visitor = inserted.rows[0];
      const owners = await client.query(
        `SELECT DISTINCT u.id
         FROM flat_memberships fm
         JOIN users u ON u.member_id = fm.member_id AND u.is_active = TRUE
         WHERE fm.flat_id = $1 AND fm.status = 'active'
           AND fm.relationship IN ('owner','tenant')`,
        [dto.flatId],
      );
      for (const owner of owners.rows) {
        await client.query(
          `INSERT INTO in_app_notifications
            (user_id,society_id,title,body,event_type,entity_id)
           VALUES ($1,$2,$3,$4,'visitor.approval_requested',$5)`,
          [owner.id, societyId, 'Visitor approval required',
            ` ${dto.visitorName.trim()} is waiting for approval at the gate.`, visitor.id],
        );
      }
      await client.query('COMMIT');
      return { ...visitor, ownerNotificationsCreated: owners.rowCount ?? 0 };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  async decide(societyId: string, visitorId: string, userId: string, approve: boolean) {
    const result = await this.pool.query(
      `UPDATE visitors v
       SET status = $4, approved_by_user_id = $3, approved_at = NOW(), updated_at = NOW()
       WHERE v.id = $1 AND v.society_id = $2 AND v.status = 'pending'
         AND v.expires_at > NOW()
         AND EXISTS (
           SELECT 1 FROM users u
           JOIN flat_memberships fm ON fm.member_id = u.member_id
           WHERE u.id = $3 AND u.is_active = TRUE
             AND fm.flat_id = v.flat_id AND fm.status = 'active'
             AND fm.relationship IN ('owner','tenant')
         )
       RETURNING v.id, v.status, v.flat_id AS "flatId", v.approved_at AS "approvedAt"`,
      [visitorId, societyId, userId, approve ? 'approved' : 'rejected'],
    );
    if (!result.rows[0]) {
      const exists = await this.pool.query(
        'SELECT id FROM visitors WHERE id=$1 AND society_id=$2',
        [visitorId, societyId],
      );
      if (!exists.rows[0]) throw new NotFoundException('Visitor request not found');
      throw new ForbiddenException('Only an active owner or tenant of this flat can decide a pending, unexpired request');
    }
    return result.rows[0];
  }

  async markEntry(societyId: string, visitorId: string) {
    const result = await this.pool.query(
      `WITH changed AS (
         UPDATE visitors SET status='checked_in', checked_in_at=NOW(), updated_at=NOW()
         WHERE id=$1 AND society_id=$2 AND status='approved' AND expires_at>NOW()
         RETURNING id, flat_id, visitor_name, status, checked_in_at
       ), notified AS (
         INSERT INTO in_app_notifications (user_id,society_id,title,body,event_type,entity_id)
         SELECT u.id, $2, 'Visitor entered society',
           c.visitor_name || ' has entered the society.', 'visitor.checked_in', c.id
         FROM changed c
         JOIN flat_memberships fm ON fm.flat_id=c.flat_id AND fm.status='active'
         JOIN users u ON u.member_id=fm.member_id AND u.is_active=TRUE
         RETURNING id
       )
       SELECT id,status,checked_in_at AS "checkedInAt" FROM changed`,
      [visitorId, societyId],
    );
    if (!result.rows[0]) throw new ConflictException('Gate entry denied: owner approval is missing or request expired');
    return result.rows[0];
  }

  async markExit(societyId: string, visitorId: string) {
    const result = await this.pool.query(
      `WITH changed AS (
         UPDATE visitors SET status='checked_out', checked_out_at=NOW(), updated_at=NOW()
         WHERE id=$1 AND society_id=$2 AND status='checked_in'
         RETURNING id, flat_id, visitor_name, status, checked_out_at
       ), notified AS (
         INSERT INTO in_app_notifications (user_id,society_id,title,body,event_type,entity_id)
         SELECT u.id, $2, 'Visitor exited society',
           c.visitor_name || ' has exited the society.', 'visitor.checked_out', c.id
         FROM changed c
         JOIN flat_memberships fm ON fm.flat_id=c.flat_id AND fm.status='active'
         JOIN users u ON u.member_id=fm.member_id AND u.is_active=TRUE
         RETURNING id
       )
       SELECT id,status,checked_out_at AS "checkedOutAt" FROM changed`,
      [visitorId, societyId],
    );
    if (!result.rows[0]) throw new ConflictException('Visitor is not currently checked in');
    return result.rows[0];
  }
}
