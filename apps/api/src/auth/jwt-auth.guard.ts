import {
  CanActivate,
  ExecutionContext,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Request } from 'express';
import { Pool } from 'pg';
import { PG_POOL } from '../database/database.constants';

interface JwtClaims {
  sub?: string;
  [key: string]: unknown;
}

interface AuthenticatedRequest extends Request {
  user?: JwtClaims;
}

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    @Inject(PG_POOL) private readonly pool: Pool,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const authorization = request.headers.authorization;
    if (!authorization?.startsWith('Bearer ')) {
      throw new UnauthorizedException('Bearer token required');
    }

    try {
      const payload = await this.jwt.verifyAsync<JwtClaims>(
        authorization.slice(7),
      );
      if (typeof payload.sub !== 'string' || payload.sub.length === 0) {
        throw new UnauthorizedException('Invalid access token');
      }

      // Re-check account status on every request so disabling an account
      // immediately revokes its otherwise still-valid short-lived JWT.
      const account = await this.pool.query(
        'SELECT 1 FROM users WHERE id = $1 AND is_active = TRUE LIMIT 1',
        [payload.sub],
      );
      if (account.rowCount !== 1) {
        throw new UnauthorizedException('Account is inactive or unavailable');
      }

      request.user = payload;
      return true;
    } catch (error) {
      if (error instanceof UnauthorizedException) throw error;
      throw new UnauthorizedException('Invalid or expired access token');
    }
  }
}
