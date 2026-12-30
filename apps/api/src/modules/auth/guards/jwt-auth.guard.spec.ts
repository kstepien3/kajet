import { type ExecutionContext, UnauthorizedException } from '@nestjs/common';

import { SESSION_COOKIE_NAME } from '@core/index';

import { JwtAuthGuard } from './jwt-auth.guard';

describe('JwtAuthGuard', () => {
  const userId = '550e8400-e29b-41d4-a716-446655440000';

  function setup(overrides?: { headers?: Record<string, string>; cookies?: Record<string, string>; dbUser?: unknown }) {
    const tokenService = {
      verifySessionToken: vi.fn((token: string) =>
        token === 'valid-token' ? { sub: userId, email: 'anna@example.com', iat: 1, exp: 9999999999 } : null
      ),
    };
    const prisma = {
      user: {
        findUnique: vi
          .fn()
          .mockResolvedValue(
            overrides && 'dbUser' in overrides ? overrides.dbUser : { id: userId, email: 'anna@example.com' }
          ),
      },
    };
    const request: Record<string, unknown> = {
      headers: overrides?.headers ?? {},
      cookies: overrides?.cookies ?? {},
    };
    const context = {
      switchToHttp: () => ({
        getRequest: () => request,
      }),
    } as unknown as ExecutionContext;

    const guard = new JwtAuthGuard(tokenService as never, prisma as never);
    return { guard, context, request, tokenService, prisma };
  }

  it('should authenticate via Bearer token and attach user to request', async () => {
    const { guard, context, request } = setup({
      headers: { authorization: 'Bearer valid-token' },
    });

    await expect(guard.canActivate(context)).resolves.toBe(true);
    expect(request['user']).toEqual({ id: userId, email: 'anna@example.com' });
  });

  it('should authenticate via HTTP-only session cookie when Bearer header is absent', async () => {
    const { guard, context, request } = setup({
      cookies: { [SESSION_COOKIE_NAME]: 'valid-token' },
    });

    await expect(guard.canActivate(context)).resolves.toBe(true);
    expect(request['user']).toEqual({ id: userId, email: 'anna@example.com' });
  });

  it('should reject requests with missing, invalid, or orphaned user tokens', async () => {
    const missing = setup();
    await expect(missing.guard.canActivate(missing.context)).rejects.toThrow(UnauthorizedException);

    const invalid = setup({ headers: { authorization: 'Bearer bad-token' } });
    await expect(invalid.guard.canActivate(invalid.context)).rejects.toThrow(UnauthorizedException);

    const orphaned = setup({
      headers: { authorization: 'Bearer valid-token' },
      dbUser: null,
    });
    await expect(orphaned.guard.canActivate(orphaned.context)).rejects.toThrow(UnauthorizedException);
  });
});
