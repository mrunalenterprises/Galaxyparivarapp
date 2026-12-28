import { Inject, Injectable, UnauthorizedException, InternalServerErrorException } from '@nestjs/common';
import { Pool } from 'pg';
import * as bcrypt from 'bcryptjs';
import * as jwt from 'jsonwebtoken';
import { PG_POOL } from '../database/database.module';
import { LoginDto } from './dto/login.dto';

@Injectable()
export class AuthService {
  constructor(@Inject(PG_POOL) private readonly pool: Pool) {}

  async login(dto: LoginDto) {
    const result = await this.pool.query(
      'SELECT id, mobile_number, password_hash, full_name FROM users WHERE mobile_number = $1 AND is_active = TRUE LIMIT 1',
      [dto.mobileNumber],
    );
    const user = result.rows[0];
    const valid = user ? await bcrypt.compare(dto.password, user.password_hash) : false;
    if (!valid) throw new UnauthorizedException('Invalid mobile number or password');

    const secret = process.env.JWT_SECRET;
    if (!secret || secret.length < 32) {
      throw new InternalServerErrorException('Authentication is not configured');
    }

    const roleResult = await this.pool.query(
      `SELECT ur.society_id AS "societyId", r.code AS "roleCode", r.name AS "roleName"
       FROM user_roles ur
       JOIN roles r ON r.id = ur.role_id
       WHERE ur.user_id = $1
       ORDER BY ur.society_id, r.code`,
      [user.id],
    );

    const roles = roleResult.rows;
    const accessToken = jwt.sign(
      { sub: user.id, mobileNumber: user.mobile_number, roles },
      secret,
      { expiresIn: '8h', issuer: 'galaxy-parivar-api', audience: 'galaxy-parivar-app' },
    );

    return {
      accessToken,
      tokenType: 'Bearer',
      expiresIn: 28800,
      user: {
        id: user.id,
        fullName: user.full_name,
        mobileNumber: user.mobile_number,
        roles,
      },
    };
  }
}
