import { Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Pool } from 'pg';
import * as bcrypt from 'bcryptjs';
import { PG_POOL } from '../database/database.constants';

interface UserRecord {
  id: string;
  mobile_number: string;
  password_hash: string;
  full_name: string;
  preferred_language: string;
}

@Injectable()
export class AuthService {
  constructor(
    @Inject(PG_POOL) private readonly pool: Pool,
    private readonly jwt: JwtService,
  ) {}

  async login(mobileNumber: string, password: string) {
    const result = await this.pool.query<UserRecord>(
      `SELECT id, mobile_number, password_hash, full_name, preferred_language
       FROM users
       WHERE mobile_number = $1 AND is_active = TRUE
       LIMIT 1`,
      [mobileNumber],
    );

    const user = result.rows[0];
    const passwordMatches = user
      ? await bcrypt.compare(password, user.password_hash)
      : false;

    if (!user || !passwordMatches) {
      throw new UnauthorizedException('Invalid mobile number or password');
    }

    // Read only this account's assigned roles. Permission checks remain
    // society-scoped in PermissionGuard and never trust JWT role claims.
    const rolesResult = await this.pool.query<{ code: string }>(
      `SELECT DISTINCT r.code
       FROM user_roles ur
       JOIN roles r ON r.id = ur.role_id
       WHERE ur.user_id = $1
       ORDER BY r.code`,
      [user.id],
    );

    const roles = rolesResult.rows.map((row) => row.code);
    const accessToken = await this.jwt.signAsync({
      sub: user.id,
      mobileNumber: user.mobile_number,
      roles,
    });

    await this.pool.query(
      'UPDATE users SET last_login_at = NOW(), updated_at = NOW() WHERE id = $1 AND is_active = TRUE',
      [user.id],
    );

    return {
      accessToken,
      tokenType: 'Bearer',
      expiresIn: '15m',
      user: {
        id: user.id,
        mobileNumber: user.mobile_number,
        fullName: user.full_name,
        preferredLanguage: user.preferred_language,
        roles,
      },
    };
  }
}
