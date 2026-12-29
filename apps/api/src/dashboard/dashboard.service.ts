import { Inject, Injectable } from '@nestjs/common';
import { Pool } from 'pg';
import { PG_POOL } from '../database/database.constants';

@Injectable()
export class DashboardService {
  constructor(@Inject(PG_POOL) private readonly pool: Pool) {}

  async admin(societyId: string) {
    const [property, people, events, finance, community] = await Promise.all([
      this.pool.query(`SELECT
        (SELECT COUNT(*)::int FROM wings WHERE society_id=$1 AND is_active=TRUE) AS "activeWings",
        (SELECT COUNT(*)::int FROM flats WHERE society_id=$1 AND is_active=TRUE) AS "activeFlats"`, [societyId]),
      this.pool.query(`SELECT
        (SELECT COUNT(*)::int FROM members WHERE society_id=$1 AND is_active=TRUE) AS "activeMembers",
        (SELECT COUNT(*)::int FROM flat_memberships fm JOIN flats f ON f.id=fm.flat_id WHERE f.society_id=$1 AND fm.status='pending_approval') AS "pendingMemberships",
        (SELECT COUNT(*)::int FROM flat_memberships fm JOIN flats f ON f.id=fm.flat_id WHERE f.society_id=$1 AND fm.status='active') AS "activeMemberships"`, [societyId]),
      this.pool.query(`SELECT
        COUNT(*) FILTER (WHERE status='published')::int AS "publishedEvents",
        COUNT(*) FILTER (WHERE status='draft')::int AS "draftEvents",
        COUNT(*) FILTER (WHERE status='completed')::int AS "completedEvents"
        FROM society_events WHERE society_id=$1 AND status<>'cancelled'`, [societyId]),
      this.pool.query(`SELECT COUNT(*)::int AS "contributionCount",
        COALESCE(SUM(c.amount_due) FILTER (WHERE c.status <> 'waived'),0)::numeric(14,2) AS "totalDue",
        COALESCE(SUM(c.amount_due) FILTER (WHERE c.status='paid'),0)::numeric(14,2) AS "totalPaid",
        COALESCE(SUM(c.amount_due) FILTER (WHERE c.status='pending'),0)::numeric(14,2) AS "totalOutstanding",
        COUNT(*) FILTER (WHERE c.status='pending')::int AS "unpaidContributions",
        (SELECT COUNT(*)::int FROM contribution_payments WHERE society_id=$1 AND status='pending') AS "paymentsAwaitingApproval"
        FROM event_flat_contributions c JOIN society_events e ON e.id=c.event_id
        WHERE e.society_id=$1 AND e.status<>'cancelled'`, [societyId]),
      this.pool.query(`SELECT
        (SELECT COUNT(*)::int FROM society_feedback WHERE society_id=$1 AND status IN ('open','in_progress')) AS "openFeedback",
        (SELECT COUNT(*)::int FROM society_announcements WHERE society_id=$1 AND status='published') AS "publishedNotices"`, [societyId]),
    ]);
    return { property: property.rows[0], people: people.rows[0], events: events.rows[0], finance: finance.rows[0], community: community.rows[0] };
  }

  async member(societyId: string, userId: string) {
    const result = await this.pool.query(`SELECT
      (SELECT COUNT(*)::int FROM user_notifications WHERE society_id=$1 AND user_id=$2 AND read_at IS NULL) AS "unreadNotifications",
      (SELECT COUNT(*)::int FROM society_announcements WHERE society_id=$1 AND status='published') AS "publishedNotices",
      (SELECT COUNT(*)::int FROM society_feedback WHERE society_id=$1 AND submitted_by_user_id=$2) AS "mySubmissions",
      (SELECT COUNT(*)::int FROM society_feedback WHERE society_id=$1 AND submitted_by_user_id=$2 AND status='open') AS "openSubmissions",
      (SELECT COUNT(*)::int FROM society_feedback WHERE society_id=$1 AND submitted_by_user_id=$2 AND status='in_progress') AS "inProgressSubmissions",
      (SELECT COUNT(*)::int FROM society_feedback WHERE society_id=$1 AND submitted_by_user_id=$2 AND status='resolved') AS "resolvedSubmissions",
      (SELECT COUNT(*)::int FROM society_feedback WHERE society_id=$1 AND submitted_by_user_id=$2 AND status='rejected') AS "rejectedSubmissions"`, [societyId, userId]);
    return result.rows[0];
  }
}
