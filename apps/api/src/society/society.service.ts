import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Pool } from 'pg';
import { PG_POOL } from '../database/database.constants';
import { CreateWingDto } from './dto/create-wing.dto';
import { UpdateWingDto } from './dto/update-wing.dto';
import { CreateFlatDto } from './dto/create-flat.dto';
import { UpdateFlatDto } from './dto/update-flat.dto';

@Injectable()
export class SocietyService {
  constructor(@Inject(PG_POOL) private readonly pool: Pool) {}

  async getSociety(societyId: string) {
    const result = await this.pool.query(
      `SELECT id, name, timezone, default_language AS "defaultLanguage",
              is_active AS "isActive", created_at AS "createdAt"
       FROM societies WHERE id = $1 LIMIT 1`,
      [societyId],
    );
    if (!result.rows[0]) throw new NotFoundException('Society not found');
    return result.rows[0];
  }

  async listWings(societyId: string) {
    const result = await this.pool.query(
      `SELECT w.id, w.code, w.name, w.sort_order AS "sortOrder",
              w.is_active AS "isActive",
              COUNT(f.id)::int AS "flatCount"
       FROM wings w
       LEFT JOIN flats f ON f.wing_id = w.id AND f.is_active = TRUE
       WHERE w.society_id = $1
       GROUP BY w.id
       ORDER BY w.sort_order, w.code`,
      [societyId],
    );
    return result.rows;
  }

  async createWing(societyId: string, actorId: string, dto: CreateWingDto) {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const inserted = await client.query(
        `INSERT INTO wings(society_id, code, name, sort_order)
         VALUES ($1, $2, $3, $4)
         RETURNING id, code, name, sort_order AS "sortOrder",
                   is_active AS "isActive"`,
        [societyId, dto.code.trim().toUpperCase(), dto.name.trim(), dto.sortOrder ?? 0],
      );
      const wing = inserted.rows[0];
      await client.query(
        `INSERT INTO audit_logs(society_id, actor_user_id, action, entity_type, entity_id, details)
         VALUES ($1, $2, 'wing.created', 'wing', $3, $4::jsonb)`,
        [societyId, actorId, wing.id, JSON.stringify({ code: wing.code, name: wing.name })],
      );
      await client.query('COMMIT');
      return wing;
    } catch (error) {
      await client.query('ROLLBACK');
      if ((error as { code?: string }).code === '23505') {
        throw new ConflictException('This wing code already exists');
      }
      throw error;
    } finally {
      client.release();
    }
  }

  async updateWing(societyId: string, wingId: string, actorId: string, dto: UpdateWingDto) {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const updated = await client.query(
        `UPDATE wings
         SET code = COALESCE($3, code),
             name = COALESCE($4, name),
             sort_order = COALESCE($5, sort_order),
             is_active = COALESCE($6, is_active)
         WHERE id = $1 AND society_id = $2
         RETURNING id, code, name, sort_order AS "sortOrder",
                   is_active AS "isActive"`,
        [
          wingId, societyId,
          dto.code?.trim().toUpperCase() ?? null,
          dto.name?.trim() ?? null,
          dto.sortOrder ?? null,
          dto.isActive ?? null,
        ],
      );
      if (!updated.rows[0]) throw new NotFoundException('Wing not found');
      await client.query(
        `INSERT INTO audit_logs(society_id, actor_user_id, action, entity_type, entity_id, details)
         VALUES ($1, $2, 'wing.updated', 'wing', $3, $4::jsonb)`,
        [societyId, actorId, wingId, JSON.stringify(dto)],
      );
      await client.query('COMMIT');
      return updated.rows[0];
    } catch (error) {
      await client.query('ROLLBACK');
      if ((error as { code?: string }).code === '23505') {
        throw new ConflictException('This wing code already exists');
      }
      throw error;
    } finally {
      client.release();
    }
  }

  async listFlats(societyId: string, wingId: string) {
    const result = await this.pool.query(
      `SELECT f.id, f.wing_id AS "wingId", f.flat_number AS "flatNumber",
              f.floor_number AS "floorNumber", f.is_active AS "isActive"
       FROM flats f
       JOIN wings w ON w.id = f.wing_id
       WHERE f.society_id = $1 AND f.wing_id = $2
       ORDER BY f.flat_number`,
      [societyId, wingId],
    );
    return result.rows;
  }

  async createFlat(societyId: string, wingId: string, actorId: string, dto: CreateFlatDto) {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const wing = await client.query(
        'SELECT id FROM wings WHERE id = $1 AND society_id = $2 AND is_active = TRUE',
        [wingId, societyId],
      );
      if (!wing.rows[0]) throw new NotFoundException('Active wing not found');
      const inserted = await client.query(
        `INSERT INTO flats(society_id, wing_id, flat_number, floor_number)
         VALUES ($1, $2, $3, $4)
         RETURNING id, wing_id AS "wingId", flat_number AS "flatNumber",
                   floor_number AS "floorNumber", is_active AS "isActive"`,
        [societyId, wingId, dto.flatNumber.trim(), dto.floorNumber ?? null],
      );
      const flat = inserted.rows[0];
      await client.query(
        `INSERT INTO audit_logs(society_id, actor_user_id, action, entity_type, entity_id, details)
         VALUES ($1, $2, 'flat.created', 'flat', $3, $4::jsonb)`,
        [societyId, actorId, flat.id, JSON.stringify({ wingId, flatNumber: flat.flatNumber })],
      );
      await client.query('COMMIT');
      return flat;
    } catch (error) {
      await client.query('ROLLBACK');
      if ((error as { code?: string }).code === '23505') {
        throw new ConflictException('This flat number already exists in the wing');
      }
      throw error;
    } finally {
      client.release();
    }
  }

  async updateFlat(societyId: string, wingId: string, flatId: string, actorId: string, dto: UpdateFlatDto) {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const updated = await client.query(
        `UPDATE flats f
         SET flat_number = COALESCE($4, f.flat_number),
             floor_number = CASE WHEN $5::boolean THEN $6::integer ELSE f.floor_number END,
             is_active = COALESCE($7, f.is_active)
         WHERE f.id = $1 AND f.wing_id = $2 AND f.society_id = $3
         RETURNING f.id, f.wing_id AS "wingId", f.flat_number AS "flatNumber",
                   f.floor_number AS "floorNumber", f.is_active AS "isActive"`,
        [
          flatId, wingId, societyId,
          dto.flatNumber?.trim() ?? null,
          Object.prototype.hasOwnProperty.call(dto, 'floorNumber'),
          dto.floorNumber ?? null,
          dto.isActive ?? null,
        ],
      );
      if (!updated.rows[0]) throw new NotFoundException('Flat not found');
      await client.query(
        `INSERT INTO audit_logs(society_id, actor_user_id, action, entity_type, entity_id, details)
         VALUES ($1, $2, 'flat.updated', 'flat', $3, $4::jsonb)`,
        [societyId, actorId, flatId, JSON.stringify(dto)],
      );
      await client.query('COMMIT');
      return updated.rows[0];
    } catch (error) {
      await client.query('ROLLBACK');
      if ((error as { code?: string }).code === '23505') {
        throw new ConflictException('This flat number already exists in the wing');
      }
      throw error;
    } finally {
      client.release();
    }
  }
}
