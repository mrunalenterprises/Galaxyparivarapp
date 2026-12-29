import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { JwtAuthGuard } from './jwt-auth.guard';

describe('JwtAuthGuard', () => {
  let guard: JwtAuthGuard;
  let jwt: { verifyAsync: jest.Mock };
  let request: { headers: Record<string, string>; user?: unknown };
  const context = () => ({
    switchToHttp: () => ({ getRequest: () => request }),
  }) as unknown as ExecutionContext;

  beforeEach(() => {
    jwt = { verifyAsync: jest.fn() };
    guard = new JwtAuthGuard(jwt as unknown as JwtService);
    request = { headers: {} };
  });

  it('rejects requests without a bearer token', async () => {
    await expect(guard.canActivate(context()))
      .rejects.toBeInstanceOf(UnauthorizedException);
    expect(jwt.verifyAsync).not.toHaveBeenCalled();
  });

  it('accepts a valid token and attaches its payload to the request', async () => {
    const payload = { sub: 'user-1', roles: ['member'] };
    request.headers.authorization = 'Bearer valid-token';
    jwt.verifyAsync.mockResolvedValue(payload);

    await expect(guard.canActivate(context())).resolves.toBe(true);
    expect(jwt.verifyAsync).toHaveBeenCalledWith('valid-token');
    expect(request.user).toEqual(payload);
  });

  it('rejects an invalid or expired token', async () => {
    request.headers.authorization = 'Bearer expired-token';
    jwt.verifyAsync.mockRejectedValue(new Error('jwt expired'));

    await expect(guard.canActivate(context()))
      .rejects.toBeInstanceOf(UnauthorizedException);
  });
});
