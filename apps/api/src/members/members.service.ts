import { ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { Pool } from 'pg';
import * as bcrypt from 'bcryptjs';
import { PG_POOL } from '../database/database.constants';
import { CreateMemberDto } from './dto/create-member.dto';

@Injectable()
export class MembersService {
  constructor(@Inject(PG_POOL) private readonly pool: Pool) {}

  async listMembers(societyId: string, search?: string) {
    const result = await this.pool.query(
      `SELECT m.id, m.full_name AS "fullName",
              m.mobile_number AS "mobileNumber", m.email,
              m.is_active AS "isActive", m.created_at AS "createdAt",
              COALESCE(
                json_agg(json_build_object(
                  'membershipId', fm.id, 'flatId', f.id,
                  'flatNumber', f.flat_number, 'wingCode', w.code,
                  'wingName', w.name, 'relationship', fm.relationship,
                  'familyRelation', fm.family_relation, 'status', fm.status
                ) ORDER BY w.sort_order, f.flat_number)
                FILTER (WHERE fm.id IS NOT NULL AND f.id IS NOT NULL), '[]'::json
              ) AS memberships
       FROM members m
       LEFT JOIN flat_memberships fm ON fm.member_id = m.id
       LEFT JOIN flats f ON f.id = fm.flat_id AND f.society_id = m.society_id
       LEFT JOIN wings w ON w.id = f.wing_id AND w.society_id = m.society_id
       WHERE m.society_id = $1
         AND ($2::text IS NULL OR m.full_name ILIKE '%' || $2 || '%'
              OR m.mobile_number ILIKE '%' || $2 || '%')
       GROUP BY m.id
       ORDER BY m.full_name ASC`,
      [societyId, search?.trim() || null],
    );
    return result.rows;
  }

  async listPendingMemberships(societyId: string) {
    const result = await this.pool.query(
      `SELECT fm.id AS "membershipId", fm.relationship,
              fm.family_relation AS "familyRelation", fm.created_at AS "requestedAt",
              m.id AS "memberId", m.full_name AS "fullName",
              m.mobile_number AS "mobileNumber", f.id AS "flatId",
              f.flat_number AS "flatNumber", w.code AS "wingCode", w.name AS "wingName"
       FROM flat_memberships fm
       JOIN members m ON m.id = fm.member_id
       JOIN flats f ON f.id = fm.flat_id
       JOIN wings w ON w.id = f.wing_id
       WHERE w.society_id = $1 AND fm.status = 'pending_approval'
       ORDER BY fm.created_at ASC`,
      [societyId],
    );
    return result.rows;
  }

  async createMember(societyId: string, actorUserId: string, dto: CreateMemberDto) {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const flat = await client.query(
        `SELECT f.id FROM flats f
         JOIN wings w ON w.id = f.wing_id
         WHERE f.id = $1 AND w.society_id = $2
           AND f.is_active = TRUE AND w.is_active = TRUE`,
        [dto.flatId, societyId],
      );
      if (!flat.rows[0]) throw new NotFoundException('Active flat not found in this society');

      const inserted = await client.query(
        `INSERT INTO members(society_id, full_name, mobile_number, email)
         VALUES ($1, $2, $3, $4)
         RETURNING id, full_name AS "fullName", mobile_number AS "mobileNumber",
                   email, is_active AS "isActive", created_at AS "createdAt"`,
        [societyId, dto.fullName.trim(), dto.mobileNumber, dto.email?.trim().toLowerCase() || null],
      );
      const member = inserted.rows[0];

      // Every member created by the administration gets a matching login account.
      // The initial password is the member's own mobile number; only its bcrypt
      // hash is stored. Existing mobile accounts are never overwritten.
      const initialPasswordHash = await bcrypt.hash(dto.mobileNumber, 12);
      const loginAccount = await client.query(
        `INSERT INTO users(member_id, mobile_number, password_hash, full_name, preferred_language)
         VALUES ($1, $2, $3, $4, 'mr')
         RETURNING id, mobile_number AS "mobileNumber"`,
        [member.id, dto.mobileNumber, initialPasswordHash, dto.fullName.trim()],
      );
      const userId = loginAccount.rows[0].id;

      await client.query(
        `UPDATE members SET linked_user_id = $2, updated_at = NOW() WHERE id = $1`,
        [member.id, userId],
      );

      const memberRole = await client.query(
        `INSERT INTO roles(society_id, code, name, is_system_role)
         VALUES ($1, 'member', 'Society Member', FALSE)
         ON CONFLICT (society_id, code)
         DO UPDATE SET name = EXCLUDED.name
         RETURNING id`,
        [societyId],
      );
      const profilePermission = await client.query(
        `INSERT INTO permissions(code, description)
         VALUES ('members.profile.read', 'Read own linked member and household profile')
         ON CONFLICT (code) DO UPDATE SET description = EXCLUDED.description
         RETURNING id`,
      );
      await client.query(
        `INSERT INTO role_permissions(role_id, permission_id)
         VALUES ($1, $2) ON CONFLICT DO NOTHING`,
        [memberRole.rows[0].id, profilePermission.rows[0].id],
      );
      await client.query(
        `INSERT INTO user_roles(user_id, role_id, society_id)
         VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`,
        [userId, memberRole.rows[0].id, societyId],
      );

      const membership = await client.query(
        `INSERT INTO flat_memberships(flat_id, member_id, relationship, family_relation)
         VALUES ($1, $2, $3, $4)
         RETURNING id, status, relationship`,
        [dto.flatId, member.id, dto.relationship, dto.familyRelation?.trim() || null],
      );
      await client.query(
        `INSERT INTO audit_logs(society_id, actor_user_id, action, entity_type, entity_id, details)
         VALUES ($1, $2, 'member.created', 'member', $3, $4::jsonb)`,
        [societyId, actorUserId, member.id, JSON.stringify({
          mobileNumber: dto.mobileNumber, flatId: dto.flatId,
          membershipId: membership.rows[0].id, status: membership.rows[0].status,
        })],
      );
      await client.query('COMMIT');
      return { ...member, membership: membership.rows[0], loginAccount: { created: true, mobileNumber: dto.mobileNumber, initialPasswordIsMobileNumber: true } };
    } catch (error) {
      await client.query('ROLLBACK');
      if ((error as { code?: string }).code === '23505') {
        throw new ConflictException('A member with this mobile number is already registered');
      }
      throw error;
    } finally {
      client.release();
    }
  }

  async decideMembership(
    societyId: string, membershipId: string, actorUserId: string,
    status: 'active' | 'rejected',
  ) {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const updated = await client.query(
        `UPDATE flat_memberships fm
         SET status = $3, approved_by_user_id = $4, approved_at = NOW()
         FROM flats f JOIN wings w ON w.id = f.wing_id
         WHERE fm.id = $1 AND fm.flat_id = f.id
           AND w.society_id = $2 AND fm.status = 'pending_approval'
         RETURNING fm.id, fm.status, fm.relationship,
                   fm.approved_at AS "approvedAt"`,
        [membershipId, societyId, status, actorUserId],
      );
      if (!updated.rows[0]) {
        throw new NotFoundException('Pending membership not found in this society');
      }
      await client.query(
        `INSERT INTO audit_logs(society_id, actor_user_id, action, entity_type, entity_id, details)
         VALUES ($1, $2, $3, 'flat_membership', $4, $5::jsonb)`,
        [societyId, actorUserId, status === 'active' ? 'membership.approved' : 'membership.rejected',
          membershipId, JSON.stringify({ status })],
      );
      await client.query('COMMIT');
      return updated.rows[0];
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  async updateMember(
    societyId: string, memberId: string, actorUserId: string,
    dto: { fullName: string; mobileNumber: string; email?: string },
  ) {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const updated = await client.query(
        `UPDATE members
         SET full_name = $3, mobile_number = $4, email = $5, updated_at = NOW()
         WHERE id = $1 AND society_id = $2
         RETURNING id, full_name AS "fullName", mobile_number AS "mobileNumber",
                   email, is_active AS "isActive", updated_at AS "updatedAt"`,
        [memberId, societyId, dto.fullName.trim(), dto.mobileNumber,
          dto.email?.trim().toLowerCase() || null],
      );
      if (!updated.rows[0]) {
        throw new NotFoundException('Member not found in this society');
      }
      await client.query(
        `INSERT INTO audit_logs(society_id, actor_user_id, action, entity_type, entity_id, details)
         VALUES ($1, $2, 'member.updated', 'member', $3, $4::jsonb)`,
        [societyId, actorUserId, memberId, JSON.stringify({
          fullName: dto.fullName.trim(), mobileNumber: dto.mobileNumber,
          email: dto.email?.trim().toLowerCase() || null,
        })],
      );
      await client.query('COMMIT');
      return updated.rows[0];
    } catch (error) {
      await client.query('ROLLBACK');
      if ((error as { code?: string }).code === '23505') {
        throw new ConflictException('A member with this mobile number is already registered');
      }
      throw error;
    } finally {
      client.release();
    }
  }

  async listFlatMembers(societyId: string, flatId: string) {
    const result = await this.pool.query(
      `SELECT fm.id AS "membershipId", fm.relationship,
              fm.family_relation AS "familyRelation", fm.status,
              fm.created_at AS "joinedAt",
              m.id AS "memberId", m.full_name AS "fullName",
              m.mobile_number AS "mobileNumber", m.email
       FROM flat_memberships fm
       JOIN members m ON m.id = fm.member_id
       JOIN flats f ON f.id = fm.flat_id
       JOIN wings w ON w.id = f.wing_id
       WHERE fm.flat_id = $1 AND f.society_id = $2
         AND w.society_id = $2
       ORDER BY CASE fm.relationship WHEN 'owner' THEN 0 WHEN 'tenant' THEN 1 ELSE 2 END,
                m.full_name ASC`,
      [flatId, societyId],
    );
    return result.rows;
  }

  async createMembership(
    societyId: string, actorUserId: string,
    dto: { flatId: string; memberId: string; relationship: 'owner' | 'tenant' | 'family'; familyRelation?: string },
  ) {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const valid = await client.query(
        `SELECT f.id
         FROM flats f
         JOIN wings w ON w.id = f.wing_id
         JOIN members m ON m.id = $3 AND m.society_id = $2
         WHERE f.id = $1 AND f.society_id = $2
           AND f.is_active = TRUE AND w.is_active = TRUE`,
        [dto.flatId, societyId, dto.memberId],
      );
      if (!valid.rows[0]) {
        throw new NotFoundException('Active flat or member not found in this society');
      }

      const inserted = await client.query(
        `INSERT INTO flat_memberships(flat_id, member_id, relationship, family_relation)
         VALUES ($1, $2, $3, $4)
         RETURNING id, flat_id AS "flatId", member_id AS "memberId",
                   relationship, family_relation AS "familyRelation", status,
                   created_at AS "createdAt"`,
        [dto.flatId, dto.memberId, dto.relationship, dto.familyRelation?.trim() || null],
      );
      const membership = inserted.rows[0];
      await client.query(
        `INSERT INTO audit_logs(society_id, actor_user_id, action, entity_type, entity_id, details)
         VALUES ($1, $2, 'membership.created', 'flat_membership', $3, $4::jsonb)`,
        [societyId, actorUserId, membership.id, JSON.stringify({
          flatId: dto.flatId, memberId: dto.memberId,
          relationship: dto.relationship, status: membership.status,
        })],
      );
      await client.query('COMMIT');
      return membership;
    } catch (error) {
      await client.query('ROLLBACK');
      if ((error as { code?: string }).code === '23505') {
        throw new ConflictException('This member is already linked to this flat');
      }
      throw error;
    } finally {
      client.release();
    }
  }

  async linkLoginAccount(societyId: string, memberId: string, userId: string, actorUserId: string) {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const linked = await client.query(
        `UPDATE members m
         SET linked_user_id = $3, updated_at = NOW()
         WHERE m.id = $1 AND m.society_id = $2 AND m.is_active = TRUE
           AND EXISTS (
             SELECT 1 FROM users u
             WHERE u.id = $3 AND u.is_active = TRUE
               AND u.mobile_number = m.mobile_number
           )
         RETURNING m.id, m.full_name AS "fullName", m.mobile_number AS "mobileNumber",
                   m.linked_user_id AS "linkedUserId"`,
        [memberId, societyId, userId],
      );
      if (!linked.rows[0]) {
        throw new NotFoundException('Active member and matching active login account were not found in this society');
      }
      await client.query(
        `INSERT INTO audit_logs(society_id, actor_user_id, action, entity_type, entity_id, details)
         VALUES ($1,$2,'member.login_linked','member',$3,'{}'::jsonb)`,
        [societyId, actorUserId, memberId],
      );
      await client.query('COMMIT');
      return linked.rows[0];
    } catch (error) {
      await client.query('ROLLBACK');
      if ((error as { code?: string }).code === '23505') {
        throw new ConflictException('This login account or member is already linked');
      }
      throw error;
    } finally {
      client.release();
    }
  }

  async getMyProfile(societyId: string, userId: string) {
    const result = await this.pool.query(
      `SELECT m.id AS "memberId", m.full_name AS "fullName",
              m.mobile_number AS "mobileNumber", m.email,
              COALESCE(
                json_agg(json_build_object(
                  'membershipId', fm.id, 'flatId', f.id,
                  'flatNumber', f.flat_number, 'wingCode', w.code,
                  'wingName', w.name, 'floorNumber', f.floor_number,
                  'relationship', fm.relationship, 'familyRelation', fm.family_relation
                ) ORDER BY w.sort_order, f.flat_number)
                FILTER (WHERE fm.id IS NOT NULL), '[]'::json
              ) AS memberships
       FROM members m
       LEFT JOIN flat_memberships fm ON fm.member_id = m.id AND fm.status = 'active'
       LEFT JOIN flats f ON f.id = fm.flat_id AND f.society_id = m.society_id AND f.is_active = TRUE
       LEFT JOIN wings w ON w.id = f.wing_id AND w.society_id = m.society_id AND w.is_active = TRUE
       WHERE m.society_id = $1 AND m.linked_user_id = $2 AND m.is_active = TRUE
       GROUP BY m.id`,
      [societyId, userId],
    );
    if (!result.rows[0]) throw new NotFoundException('No member profile is linked to this login account');
    return result.rows[0];
  }

}
