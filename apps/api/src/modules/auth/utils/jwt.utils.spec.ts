import { signJwt, verifyJwt } from './jwt.utils';

describe('jwt.utils', () => {
  const secret = 'test-secret-that-is-at-least-32-characters-long';
  const userId = '550e8400-e29b-41d4-a716-446655440000';

  it('should sign and verify a valid HS256 JWT payload', () => {
    const token = signJwt({ sub: userId, email: 'anna@example.com' }, secret, 3600);
    const verified = verifyJwt(token, secret);

    expect(verified).not.toBeNull();
    expect(verified?.sub).toBe(userId);
    expect(verified?.email).toBe('anna@example.com');
    expect(verified?.exp).toBeGreaterThan(verified?.iat ?? 0);
  });

  it('should reject tokens signed with a different secret or tampered payload', () => {
    const token = signJwt({ sub: userId, email: 'anna@example.com' }, secret, 3600);
    const [header, _payload, signature] = token.split('.');
    const tamperedPayload = Buffer.from(
      JSON.stringify({ sub: userId, email: 'attacker@example.com', iat: 1, exp: 9999999999 })
    ).toString('base64url');

    expect(verifyJwt(token, 'wrong-secret-that-is-at-least-32-chars')).toBeNull();
    expect(verifyJwt(`${header}.${tamperedPayload}.${signature}`, secret)).toBeNull();
    expect(verifyJwt('malformed.token', secret)).toBeNull();
  });

  it('should reject expired tokens', () => {
    const expired = signJwt({ sub: userId, email: 'anna@example.com' }, secret, -10);

    expect(verifyJwt(expired, secret)).toBeNull();
  });
});
