import { ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { Pool } from 'pg';
import { PG_POOL } from '../database/database.constants';
import { PushNotificationService } from '../community/push-notification.service';

interface EventInput {
  title: string;
  description?: string;
  eventType: 'pooja' | 'festival' | 'meeting' | 'other';
  eventDate: string;
  startsAt?: string;
  endsAt?: string;
  contributionPerFlat: number;
  participationScope?: 'all_members' | 'optional';
}

@Injectable()
export class EventsService {
  constructor(@Inject(PG_POOL) private readonly pool: Pool, private readonly push: PushNotificationService) {}

  async list(societyId: string) {
    const result = await this.pool.query(
      `SELECT e.id, e.title, e.description, e.event_type AS "eventType",
              e.event_date AS "eventDate", e.starts_at AS "startsAt", e.ends_at AS "endsAt",
              e.contribution_per_flat AS "contributionPerFlat",
              e.participation_scope AS "participationScope", e.status,
              e.published_at AS "publishedAt", e.created_at AS "createdAt",
              COUNT(DISTINCT c.id)::int AS "flatCount",
              COUNT(DISTINCT p.id)::int AS "memberCount"
       FROM society_events e
       LEFT JOIN event_flat_contributions c ON c.event_id = e.id
       LEFT JOIN event_member_participation p ON p.event_id = e.id
       WHERE e.society_id = $1
       GROUP BY e.id
       ORDER BY e.event_date DESC, e.created_at DESC`,
      [societyId],
    );
    return result.rows;
  }

  async get(societyId: string, eventId: string) {
    const result = await this.pool.query(
      `SELECT e.id, e.title, e.description, e.event_type AS "eventType",
              e.event_date AS "eventDate", e.starts_at AS "startsAt", e.ends_at AS "endsAt",
              e.contribution_per_flat AS "contributionPerFlat",
              e.participation_scope AS "participationScope", e.status,
              e.published_at AS "publishedAt", e.created_at AS "createdAt",
              (SELECT COUNT(*)::int FROM event_flat_contributions c WHERE c.event_id = e.id) AS "flatCount",
              (SELECT COUNT(*)::int FROM event_member_participation p WHERE p.event_id = e.id) AS "memberCount"
       FROM society_events e WHERE e.id = $1 AND e.society_id = $2`,
      [eventId, societyId],
    );
    if (!result.rows[0]) throw new NotFoundException('Event not found in this society');
    return result.rows[0];
  }

  async create(societyId: string, actorUserId: string, dto: EventInput) {
    if (dto.startsAt && dto.endsAt && dto.endsAt <= dto.startsAt) {
      throw new ConflictException('Event end time must be later than start time');
    }
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const inserted = await client.query(
        `INSERT INTO society_events
          (society_id, title, description, event_type, event_date, starts_at, ends_at,
           contribution_per_flat, participation_scope, created_by_user_id)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
         RETURNING id, title, description, event_type AS "eventType",
                   event_date AS "eventDate", starts_at AS "startsAt", ends_at AS "endsAt",
                   contribution_per_flat AS "contributionPerFlat",
                   participation_scope AS "participationScope", status, created_at AS "createdAt"`,
        [societyId, dto.title.trim(), dto.description?.trim() || null, dto.eventType,
          dto.eventDate, dto.startsAt || null, dto.endsAt || null, dto.contributionPerFlat,
          dto.participationScope || 'all_members', actorUserId],
      );
      const event = inserted.rows[0];
      await client.query(
        `INSERT INTO audit_logs(society_id, actor_user_id, action, entity_type, entity_id, details)
         VALUES ($1,$2,'event.created','society_event',$3,$4::jsonb)`,
        [societyId, actorUserId, event.id, JSON.stringify({
          eventType: dto.eventType, eventDate: dto.eventDate,
          contributionPerFlat: dto.contributionPerFlat,
        })],
      );
      await client.query('COMMIT');
      return event;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  async publish(societyId: string, eventId: string, actorUserId: string) {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const updated = await client.query(
        `UPDATE society_events SET status = 'published', published_at = NOW(), updated_at = NOW()
         WHERE id = $1 AND society_id = $2 AND status = 'draft'
         RETURNING id, title, contribution_per_flat AS "contributionPerFlat", participation_scope AS "participationScope"`,
        [eventId, societyId],
      );
      if (!updated.rows[0]) throw new NotFoundException('Draft event not found in this society');
      const event = updated.rows[0];
      const contributions = await client.query(
        `INSERT INTO event_flat_contributions(event_id, flat_id, amount_due)
         SELECT $1, f.id, $2
         FROM flats f JOIN wings w ON w.id = f.wing_id AND w.society_id = f.society_id
         WHERE f.society_id = $3 AND f.is_active = TRUE AND w.is_active = TRUE
         ON CONFLICT (event_id, flat_id) DO NOTHING
         RETURNING id`,
        [eventId, event.contributionPerFlat, societyId],
      );
      const participants = await client.query(
        `INSERT INTO event_member_participation(event_id, member_id, flat_id)
         SELECT $1, fm.member_id, fm.flat_id
         FROM flat_memberships fm
         JOIN flats f ON f.id = fm.flat_id
         JOIN wings w ON w.id = f.wing_id AND w.society_id = f.society_id
         JOIN members m ON m.id = fm.member_id AND m.society_id = f.society_id
         WHERE f.society_id = $2 AND f.is_active = TRUE AND w.is_active = TRUE
           AND m.is_active = TRUE AND fm.status = 'active'
         ON CONFLICT (event_id, member_id, flat_id) DO NOTHING
         RETURNING id`,
        [eventId, societyId],
      );
      await client.query(
        `INSERT INTO user_notifications(society_id,user_id,title,message,notification_type,entity_type,entity_id)
         SELECT DISTINCT $1,ur.user_id,$2,'नवीन कार्यक्रमाची माहिती आणि contribution तपशील App मध्ये पहा.',
           'event','society_event',$3 FROM user_roles ur WHERE ur.society_id=$1
         ON CONFLICT DO NOTHING`,
        [societyId,'नवीन कार्यक्रम: '+event.title,eventId],
      );
      await client.query(
        `INSERT INTO audit_logs(society_id, actor_user_id, action, entity_type, entity_id, details)
         VALUES ($1,$2,'event.published','society_event',$3,$4::jsonb)`,
        [societyId, actorUserId, eventId, JSON.stringify({
          flatContributionRecords: contributions.rowCount,
          memberParticipationRecords: participants.rowCount,
        })],
      );
      await client.query('COMMIT');
      await this.push.sendToSociety(societyId,'नवीन कार्यक्रम जाहीर',event.title,'society_event',eventId);
      return {
        eventId, status: 'published',
        flatContributionRecords: contributions.rowCount,
        memberParticipationRecords: participants.rowCount,
      };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }
}
