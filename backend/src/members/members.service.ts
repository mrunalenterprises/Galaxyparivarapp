import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { Pool } from 'pg';
import { PG_POOL } from '../database/database.module';
import { CreateMemberDto } from './dto/create-member.dto';
@Injectable()
export class MembersService {
 constructor(@Inject(PG_POOL) private readonly pool: Pool) {}
 async create(flatId: string, dto: CreateMemberDto) {
  const flat = await this.pool.query('SELECT id FROM flats WHERE id = $1 AND is_active = true', [flatId]);
  if (!flat.rowCount) throw new NotFoundException('Active flat not found');
  const client = await this.pool.connect();
  try {
   await client.query('BEGIN');
   const existing = await client.query('SELECT id FROM members WHERE mobile_number = $1', [dto.mobileNumber]);
   let memberId: string;
   if (existing.rowCount) memberId = existing.rows[0].id;
   else { const created = await client.query('INSERT INTO members (full_name, mobile_number, email) VALUES ($1, $2, $3) RETURNING id', [dto.fullName, dto.mobileNumber, dto.email ?? null]); memberId = created.rows[0].id; }
   const link = await client.query('INSERT INTO flat_memberships (flat_id, member_id, relationship, family_relation) VALUES ($1, $2, $3, $4) ON CONFLICT (flat_id, member_id) DO NOTHING RETURNING id', [flatId, memberId, dto.relationship, dto.familyRelation ?? null]);
   if (!link.rowCount) throw new BadRequestException('Member is already linked to this flat');
   await client.query('COMMIT');
   return { memberId, membershipId: link.rows[0].id, status: 'pending_approval' };
  } catch (error) { await client.query('ROLLBACK'); throw error; }
  finally { client.release(); }
 }
 async listForFlat(flatId: string, includeInactive: boolean) {
  const flat = await this.pool.query('SELECT id FROM flats WHERE id = $1', [flatId]);
  if (!flat.rowCount) throw new NotFoundException('Flat not found');
  const result = await this.pool.query("SELECT m.id, m.full_name AS \"fullName\", m.mobile_number AS \"mobileNumber\", m.email, fm.relationship, fm.family_relation AS \"familyRelation\", fm.status FROM flat_memberships fm JOIN members m ON m.id = fm.member_id WHERE fm.flat_id = $1 AND ($2::boolean OR fm.status <> 'inactive') ORDER BY m.full_name", [flatId, includeInactive]);
  return result.rows;
 }
}
