import { validateEnv } from './env.schema';

const VALID_JWT_SECRET = 'a1b2c3d4e5f6g7h8i9j0k1l2m3n4o5p6';

describe('validateEnv', () => {
  it('should parse valid environment variables with self-hosted edition default', () => {
    const result = validateEnv({
      DATABASE_URL: 'postgresql://kajet:pass@localhost:5432/kajet',
      REDIS_URL: 'redis://localhost:6379',
    });

    expect(result).toEqual({
      NODE_ENV: 'development',
      KAJET_EDITION: 'self-hosted',
      PORT: 3000,
      DATABASE_URL: 'postgresql://kajet:pass@localhost:5432/kajet',
      REDIS_URL: 'redis://localhost:6379',
      JWT_SECRET_PATH: './storage/jwt.secret',
      JWT_EXPIRES_IN: '7d',
    });
  });

  it('should treat empty JWT_SECRET as undefined in self-hosted mode', () => {
    const result = validateEnv({
      DATABASE_URL: 'postgresql://kajet:pass@localhost:5432/kajet',
      REDIS_URL: 'redis://localhost:6379',
      JWT_SECRET: '   ',
    });

    expect(result.JWT_SECRET).toBeUndefined();
  });

  it('should reject JWT_SECRET shorter than 32 characters when provided', () => {
    expect(() =>
      validateEnv({
        DATABASE_URL: 'postgresql://kajet:pass@localhost:5432/kajet',
        REDIS_URL: 'redis://localhost:6379',
        JWT_SECRET: 'too-short-secret',
      })
    ).toThrow(/JWT_SECRET/);
  });

  it('should accept KAJET_EDITION=cloud when JWT_SECRET is provided', () => {
    const result = validateEnv({
      KAJET_EDITION: 'cloud',
      DATABASE_URL: 'postgresql://kajet:pass@localhost:5432/kajet',
      REDIS_URL: 'redis://localhost:6379',
      JWT_SECRET: VALID_JWT_SECRET,
    });

    expect(result.KAJET_EDITION).toBe('cloud');
    expect(result.JWT_SECRET).toBe(VALID_JWT_SECRET);
  });

  it('should reject KAJET_EDITION=cloud when JWT_SECRET is missing or empty', () => {
    expect(() =>
      validateEnv({
        KAJET_EDITION: 'cloud',
        DATABASE_URL: 'postgresql://kajet:pass@localhost:5432/kajet',
        REDIS_URL: 'redis://localhost:6379',
      })
    ).toThrow(/JWT_SECRET/);

    expect(() =>
      validateEnv({
        KAJET_EDITION: 'cloud',
        DATABASE_URL: 'postgresql://kajet:pass@localhost:5432/kajet',
        REDIS_URL: 'redis://localhost:6379',
        JWT_SECRET: '',
      })
    ).toThrow(/JWT_SECRET/);
  });

  it('should throw when DATABASE_URL is missing', () => {
    expect(() =>
      validateEnv({
        REDIS_URL: 'redis://localhost:6379',
      })
    ).toThrow(/DATABASE_URL/);
  });

  it('should throw when JWT_EXPIRES_IN is invalid', () => {
    expect(() =>
      validateEnv({
        DATABASE_URL: 'postgresql://kajet:pass@localhost:5432/kajet',
        REDIS_URL: 'redis://localhost:6379',
        JWT_EXPIRES_IN: 'not-a-duration',
      })
    ).toThrow(/JWT_EXPIRES_IN/);
  });
});
