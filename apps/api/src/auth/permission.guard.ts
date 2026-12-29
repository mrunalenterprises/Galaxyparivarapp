import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Request } from 'express';
import { Pool } from 'pg';
import { Inject } from '@nestjs/common';
import { PG_POOL } from '../database/database.constants';
import { REQUIRED_PERMISSION } from './require-permission.decorator';

interface RequestWithUser extends Request {
  user?: { sub?: string };
}

@Injectable()
export class PermissionGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    @Inject(PG_POOL) private readonly pool: Pool,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const permission = this.reflector.getAllAndOverride<string>(
      REQUIRED_PERMISSION,
      [context.getHandler(), context.getClass()],
    );
    if (!permission) return true;

    const request = context.switchToHttp().getRequest<RequestWithUser>();
    const userId = request.user?.sub;
    const societyId = request.params.societyId;
    if (!userId) throw new UnauthorizedException();
    if (!societyId) throw new ForbiddenException('Society scope is required');

    // A database-provisioned system Super Admin may administer every society.
    // The role must be explicitly marked as a system role; ordinary society roles
    // cannot gain global access merely by reusing the same display name.
    const superAdmin = await this.pool.query(
      `SELECT 1
       FROM user_roles ur
       JOIN roles r ON r.id = ur.role_id
       WHERE ur.user_id = $1
         AND LOWER(r.code) = 'super_admin'
         AND r.is_system_role = TRUE
       LIMIT 1`,
      [userId],
    );
    if (superAdmin.rowCount && superAdmin.rowCount > 0) return true;

    const result = await this.pool.query(
      `SELECT 1
       FROM user_roles ur
       JOIN role_permissions rp ON rp.role_id = ur.role_id
       JOIN permissions p ON p.id = rp.permission_id
       WHERE ur.user_id = $1
         AND ur.society_id = $2
         AND p.code = $3
       LIMIT 1`,
      [userId, societyId, permission],
    );

    if (result.rowCount === 0) {
      throw new ForbiddenException('You do not have permission for this action');
    }
    return true;
  }
}
