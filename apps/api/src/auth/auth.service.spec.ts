import { UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Pool } from 'pg';
import * as bcrypt from 'bcryptjs';
import { AuthService } from './auth.service';

jest.mock('bcryptjs', () => ({
  compare: jest.fn(),
}));

describe('AuthService', () => {
  let service: AuthService;
  let pool: { query: jest.Mock };
  let jwt: { signAsync: jest.Mock };

  beforeEach(() => {
    pool = { query: jest.fn() };
    jwt = { signAsync: jest.fn().mockResolvedValue('signed-access-token') };
    service = new AuthService(pool as unknown as Pool, jwt as unknown as JwtService);
  });

  it('returns a bearer token and safe user details for valid credentials', async () => {
    pool.query
      .mockResolvedValueOnce({
        rows: [{
          id: 'user-1',
          mobile_number: '9876543210',
          password_hash: 'hashed-password',
          full_name: 'Galaxy Member',
          preferred_language: 'mr',
        }],
      })
      .mockResolvedValueOnce({ rows: [{ code: 'member' }] });
    (bcrypt.compare as jest.Mock).mockResolvedValue(true);

    const result = await service.login('9876543210', 'correct-password');

    expect(result).toEqual({
      accessToken: 'signed-access-token',
      tokenType: 'Bearer',
      expiresIn: '15m',
      user: {
        id: 'user-1',
        mobileNumber: '9876543210',
        fullName: 'Galaxy Member',
        preferredLanguage: 'mr',
        roles: ['member'],
      },
    });
    expect(jwt.signAsync).toHaveBeenCalledWith({
      sub: 'user-1',
      mobileNumber: '9876543210',
      roles: ['member'],
    });
    expect(result.user).not.toHaveProperty('password_hash');
  });

  it('rejects an unknown mobile number without checking a password hash', async () => {
    pool.query.mockResolvedValueOnce({ rows: [] });

    await expect(service.login('9000000000', 'some-password'))
      .rejects.toBeInstanceOf(UnauthorizedException);

    expect(bcrypt.compare).not.toHaveBeenCalled();
    expect(jwt.signAsync).not.toHaveBeenCalled();
  });

  it('rejects an incorrect password', async () => {
    pool.query.mockResolvedValueOnce({
      rows: [{
        id: 'user-1',
        mobile_number: '9876543210',
        password_hash: 'hashed-password',
        full_name: 'Galaxy Member',
        preferred_language: 'mr',
      }],
    });
    (bcrypt.compare as jest.Mock).mockResolvedValue(false);

    await expect(service.login('9876543210', 'wrong-password'))
      .rejects.toBeInstanceOf(UnauthorizedException);

    expect(jwt.signAsync).not.toHaveBeenCalled();
  });
});
