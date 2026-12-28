import {
  ExecutionContext,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Pool } from 'pg';
import { PermissionGuard } from './permission.guard';

describe('PermissionGuard', () => {
  let guard: PermissionGuard;
  let reflector: { getAllAndOverride: jest.Mock };
  let pool: { query: jest.Mock };
  let request: { user?: { sub?: string }; params: Record<string, string> };
  const context = () => ({
    getHandler: () => jest.fn(),
    getClass: () => class TestController {},
    switchToHttp: () => ({ getRequest: () => request }),
  }) as unknown as ExecutionContext;

  beforeEach(() => {
    reflector = { getAllAndOverride: jest.fn().mockReturnValue('members.read') };
    pool = { query: jest.fn()};
    request = { user: { sub: 'user-1' }, params: { societyId: 'society-1' } };
    guard = new PermissionGuard(
      reflector as unknown as Reflector,
      pool as unknown as Pool,
    );
  });

  it('allows routes without a required permission', async () => {
    reflector.getAllAndOverride.mockReturnValue(undefined);
    await expect(guard.canActivate(context())).resolves.toBe(true);
    expect(pool.query).not.toHaveBeenCalled();
  });

  it('requires an authenticated user when permission metadata exists', async () => {
    request.user = undefined;
    await expect(guard.canActivate(context())).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('requires an explicit society scope', async () => {
    request.params = {};
    await expect(guard.canActivate(context())).rejects.toBeInstanceOf(ForbiddenException);
    expect(pool.query).not.toHaveBeenCalled();
  });

  it('allows an explicitly provisioned system Super Admin across societies', async () => {
    pool.query.mockResolvedValueOnce({ rowCount: 1, rows: [{ '?column?': 1 }] });
    await expect(guard.canActivate(context())).resolves.toBe(true);
    expect(pool.query).toHaveBeenCalledTimes(1);
    expect(pool.query.mock.calls[0][1]).toEqual(['user-1']);
    expect(pool.query.mock.calls[0][0]).toContain("r.is_system_role = TRUE");
  });

  it('allows a permission granted within the requested society', async () => {
    pool.query
      .mockResolvedValueOnce({ rowCount: 0, rows: [] })
      .mockResolvedValueOnce({ rowCount: 1, rows: [{ '?column?': 1 }] });
    await expect(guard.canActivate(context())).resolves.toBe(true);
    expect(pool.query).toHaveBeenCalledTimes(2);
    expect(pool.query.mock.calls[1][0]).toContain('ur.society_id = $2');
    expect(pool.query.mock.calls[1][1]).toEqual(['user-1', 'society-1', 'members.read']);
  });

  it('denies a permission that is not granted in the requested society', async () => {
    pool.query
      .mockResolvedValueOnce({ rowCount: 0, rows: [] })
      .mockResolvedValueOnce({ rowCount: 0, rows: [] });
    await expect(guard.canActivate(context())).rejects.toBeInstanceOf(ForbiddenException);
  });
});
