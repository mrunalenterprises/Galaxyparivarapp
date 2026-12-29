import { ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { Pool } from 'pg';
import { PG_POOL } from '../database/database.constants';
import { PushNotificationService } from '../community/push-notification.service';

interface SubmitPaymentInput {
  amount: number;
  paymentMethod: 'upi' | 'cash' | 'bank_transfer';
  transactionReference?: string;
  proofUrl?: string;
}

@Injectable()
export class PaymentsService {
  constructor(@Inject(PG_POOL) private readonly pool: Pool, private readonly push: PushNotificationService) {}

  async submit(societyId: string, contributionId: string, actorUserId: string, dto: SubmitPaymentInput) {
    if (dto.paymentMethod === 'upi' && !dto.transactionReference?.trim() && !dto.proofUrl) {
      throw new ConflictException('UPI payment requires a transaction reference or proof URL');
    }
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const contribution = await client.query(
        `SELECT c.id, c.amount_due, c.status, e.title
         FROM event_flat_contributions c
         JOIN society_events e ON e.id = c.event_id
         WHERE c.id = $1 AND e.society_id = $2
         FOR UPDATE OF c`,
        [contributionId, societyId],
      );
      if (!contribution.rows[0]) throw new NotFoundException('Contribution not found in this society');
      if (contribution.rows[0].status !== 'pending') {
        throw new ConflictException('This contribution is not awaiting payment');
      }
      if (Number(contribution.rows[0].amount_due) !== Number(dto.amount)) {
        throw new ConflictException('Payment amount must match the contribution due');
      }
      const pending = await client.query(
        `SELECT id FROM contribution_payments
         WHERE contribution_id = $1 AND status = 'pending' LIMIT 1`,
        [contributionId],
      );
      if (pending.rows[0]) throw new ConflictException('A payment for this contribution is already awaiting Treasurer approval');

      const inserted = await client.query(
        `INSERT INTO contribution_payments
          (society_id, contribution_id, amount, payment_method, transaction_reference,
           proof_url, submitted_by_user_id)
         VALUES ($1,$2,$3,$4,$5,$6,$7)
         RETURNING id, amount, payment_method AS "paymentMethod",
                   transaction_reference AS "transactionReference", proof_url AS "proofUrl",
                   status, submitted_at AS "submittedAt"`,
        [societyId, contributionId, dto.amount, dto.paymentMethod,
          dto.transactionReference?.trim() || null, dto.proofUrl || null, actorUserId],
      );
      await client.query(
        `INSERT INTO audit_logs(society_id, actor_user_id, action, entity_type, entity_id, details)
         VALUES ($1,$2,'payment.submitted','contribution_payment',$3,$4::jsonb)`,
        [societyId, actorUserId, inserted.rows[0].id, JSON.stringify({
          contributionId, amount: dto.amount, paymentMethod: dto.paymentMethod,
        })],
      );
      await client.query('COMMIT');
      return inserted.rows[0];
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  async list(societyId: string, status?: string) {
    const validStatus = status && ['pending', 'approved', 'rejected'].includes(status) ? status : null;
    const result = await this.pool.query(
      `SELECT p.id, p.amount, p.payment_method AS "paymentMethod",
              p.transaction_reference AS "transactionReference", p.proof_url AS "proofUrl",
              p.status, p.receipt_number AS "receiptNumber",
              p.submitted_at AS "submittedAt", p.reviewed_at AS "reviewedAt",
              p.review_note AS "reviewNote", e.id AS "eventId", e.title AS "eventTitle",
              f.id AS "flatId", f.flat_number AS "flatNumber", w.code AS "wingCode",
              u.full_name AS "submittedBy"
       FROM contribution_payments p
       JOIN event_flat_contributions c ON c.id = p.contribution_id
       JOIN society_events e ON e.id = c.event_id
       JOIN flats f ON f.id = c.flat_id
       JOIN wings w ON w.id = f.wing_id
       JOIN users u ON u.id = p.submitted_by_user_id
       WHERE p.society_id = $1 AND ($2::text IS NULL OR p.status = $2)
       ORDER BY p.submitted_at DESC`,
      [societyId, validStatus],
    );
    return result.rows;
  }

  async myContributions(societyId: string, userId: string) {
    const result = await this.pool.query(
      `SELECT c.id AS "contributionId", c.amount_due AS "amountDue",
              c.status AS "contributionStatus", e.id AS "eventId",
              e.title AS "eventTitle", e.event_type AS "eventType",
              e.event_date AS "eventDate", f.flat_number AS "flatNumber",
              w.code AS "wingCode",
              p.id AS "latestPaymentId", p.status AS "latestPaymentStatus",
              p.receipt_number AS "receiptNumber", p.amount AS "latestPaymentAmount",
              p.payment_method AS "paymentMethod", p.transaction_reference AS "transactionReference"
       FROM members m
       JOIN flat_memberships fm ON fm.member_id = m.id AND fm.status = 'active'
       JOIN flats f ON f.id = fm.flat_id AND f.society_id = m.society_id AND f.is_active = TRUE
       JOIN wings w ON w.id = f.wing_id AND w.society_id = m.society_id AND w.is_active = TRUE
       JOIN event_flat_contributions c ON c.flat_id = f.id
       JOIN society_events e ON e.id = c.event_id AND e.society_id = m.society_id
       LEFT JOIN LATERAL (
         SELECT cp.id, cp.status, cp.receipt_number, cp.amount, cp.payment_method, cp.transaction_reference
         FROM contribution_payments cp
         WHERE cp.contribution_id = c.id AND cp.submitted_by_user_id = $2
         ORDER BY cp.submitted_at DESC LIMIT 1
       ) p ON TRUE
       WHERE m.society_id = $1 AND m.linked_user_id = $2 AND m.is_active = TRUE
       ORDER BY e.event_date DESC, w.code, f.flat_number`,
      [societyId, userId],
    );
    return result.rows;
  }

  async dashboard(societyId: string) {
    const result = await this.pool.query(
      `SELECT
         COUNT(*) FILTER (WHERE c.status = 'pending')::int AS "pendingContributions",
         COUNT(*) FILTER (WHERE c.status = 'paid')::int AS "paidContributions",
         COALESCE(SUM(c.amount_due) FILTER (WHERE c.status = 'pending'), 0)::numeric(12,2) AS "outstandingAmount",
         COALESCE(SUM(c.amount_due) FILTER (WHERE c.status = 'paid'), 0)::numeric(12,2) AS "collectedAmount",
         COUNT(DISTINCT e.id)::int AS "eventCount",
         COUNT(DISTINCT c.flat_id)::int AS "contributingFlatCount"
       FROM society_events e
       LEFT JOIN event_flat_contributions c ON c.event_id = e.id
       WHERE e.society_id = $1 AND e.status <> 'cancelled'`,
      [societyId],
    );
    const payments = await this.pool.query(
      `SELECT
         COUNT(*) FILTER (WHERE status = 'pending')::int AS "pendingPayments",
         COUNT(*) FILTER (WHERE status = 'approved')::int AS "approvedPayments",
         COUNT(*) FILTER (WHERE status = 'rejected')::int AS "rejectedPayments"
       FROM contribution_payments WHERE society_id = $1`,
      [societyId],
    );
    return { ...result.rows[0], ...payments.rows[0] };
  }

  async ledger(societyId: string, eventId?: string) {
    const result = await this.pool.query(
      `SELECT e.id AS "eventId", e.title AS "eventTitle", e.event_date AS "eventDate",
              w.code AS "wingCode", f.flat_number AS "flatNumber",
              c.amount_due AS "amountDue", c.status AS "contributionStatus",
              p.id AS "latestPaymentId", p.amount AS "latestPaymentAmount",
              p.status AS "latestPaymentStatus", p.receipt_number AS "receiptNumber",
              p.payment_method AS "paymentMethod", p.reviewed_at AS "paidAt"
       FROM event_flat_contributions c
       JOIN society_events e ON e.id = c.event_id
       JOIN flats f ON f.id = c.flat_id
       JOIN wings w ON w.id = f.wing_id
       LEFT JOIN LATERAL (
         SELECT cp.id, cp.amount, cp.status, cp.receipt_number, cp.payment_method, cp.reviewed_at
         FROM contribution_payments cp
         WHERE cp.contribution_id = c.id
         ORDER BY cp.submitted_at DESC LIMIT 1
       ) p ON TRUE
       WHERE e.society_id = $1 AND ($2::uuid IS NULL OR e.id = $2)
       ORDER BY e.event_date DESC, w.code, f.flat_number`,
      [societyId, eventId || null],
    );
    return result.rows;
  }

  async receipt(societyId: string, paymentId: string, actorUserId: string, treasurerAccess = false) {
    const result = await this.pool.query(
      `SELECT p.id, p.receipt_number AS "receiptNumber", p.amount,
              p.payment_method AS "paymentMethod",
              p.transaction_reference AS "transactionReference",
              p.reviewed_at AS "paidAt", p.review_note AS "reviewNote",
              e.title AS "eventTitle", e.event_date AS "eventDate",
              s.name AS "societyName", w.code AS "wingCode", f.flat_number AS "flatNumber",
              payer.full_name AS "payerName", reviewer.full_name AS "approvedBy"
       FROM contribution_payments p
       JOIN event_flat_contributions c ON c.id = p.contribution_id
       JOIN society_events e ON e.id = c.event_id
       JOIN societies s ON s.id = p.society_id
       JOIN flats f ON f.id = c.flat_id
       JOIN wings w ON w.id = f.wing_id
       JOIN users payer ON payer.id = p.submitted_by_user_id
       LEFT JOIN users reviewer ON reviewer.id = p.reviewed_by_user_id
       WHERE p.id = $1 AND p.society_id = $2 AND p.status = 'approved'
         AND ($3::boolean = TRUE OR p.submitted_by_user_id = $4)`,
      [paymentId, societyId, treasurerAccess, actorUserId],
    );
    if (!result.rows[0]) throw new NotFoundException('Approved receipt not found or access denied');
    return result.rows[0];
  }

  async decide(
    societyId: string, paymentId: string, actorUserId: string,
    dto: { status: 'approved' | 'rejected'; reviewNote?: string },
  ) {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const payment = await client.query(
        `SELECT p.id, p.contribution_id AS "contributionId", p.amount, p.status,
                p.submitted_by_user_id AS "submittedByUserId",
                c.amount_due AS "amountDue", c.status AS "contributionStatus"
         FROM contribution_payments p
         JOIN event_flat_contributions c ON c.id = p.contribution_id
         WHERE p.id = $1 AND p.society_id = $2
         FOR UPDATE OF p, c`,
        [paymentId, societyId],
      );
      if (!payment.rows[0]) throw new NotFoundException('Payment not found in this society');
      const current = payment.rows[0];
      if (current.status !== 'pending') throw new ConflictException('Payment has already been reviewed');
      if (dto.status === 'approved' && current.contributionStatus !== 'pending') {
        throw new ConflictException('Contribution is no longer awaiting payment');
      }

      const receiptNumber = dto.status === 'approved'
        ? `GP-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${paymentId.slice(0, 8).toUpperCase()}`
        : null;
      const updated = await client.query(
        `UPDATE contribution_payments
         SET status = $3, reviewed_by_user_id = $4, review_note = $5,
             reviewed_at = NOW(), receipt_number = $6
         WHERE id = $1 AND society_id = $2
         RETURNING id, status, receipt_number AS "receiptNumber",
                   reviewed_at AS "reviewedAt", review_note AS "reviewNote"`,
        [paymentId, societyId, dto.status, actorUserId, dto.reviewNote?.trim() || null, receiptNumber],
      );
      if (dto.status === 'approved') {
        await client.query(
          `UPDATE event_flat_contributions SET status = 'paid' WHERE id = $1 AND status = 'pending'`,
          [current.contributionId],
        );
      }
      await client.query(
        `INSERT INTO audit_logs(society_id, actor_user_id, action, entity_type, entity_id, details)
         VALUES ($1,$2,$3,'contribution_payment',$4,$5::jsonb)`,
        [societyId, actorUserId, dto.status === 'approved' ? 'payment.approved' : 'payment.rejected',
          paymentId, JSON.stringify({ contributionId: current.contributionId, reviewNote: dto.reviewNote || null })],
      );
      await client.query(
        `INSERT INTO user_notifications(society_id,user_id,title,message,notification_type,entity_type,entity_id)
         VALUES($1,$2,$3,$4,'payment','contribution_payment',$5)`,
        [societyId,current.submittedByUserId,
          dto.status==='approved'?'Payment मंजूर झाले':'Payment नाकारले गेले',
          dto.reviewNote?.trim() || (dto.status==='approved'?'आपले payment Treasurer ने मंजूर केले आहे.':'आपल्या payment बाबत Treasurer ने निर्णय दिला आहे.'),
          paymentId],
      );
      await client.query('COMMIT');
      await this.push.sendToUser(societyId,current.submittedByUserId,
        dto.status==='approved'?'Payment मंजूर झाले':'Payment नाकारले गेले',
        dto.reviewNote?.trim() || (dto.status==='approved'?'आपले payment Treasurer ने मंजूर केले आहे.':'आपल्या payment बाबत Treasurer ने निर्णय दिला आहे.'),
        'contribution_payment',paymentId);
      return updated.rows[0];
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }
}
