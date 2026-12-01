import { validateEnv } from './env.schema';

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
    });
  });

  it('should accept KAJET_EDITION=cloud', () => {
    const result = validateEnv({
      KAJET_EDITION: 'cloud',
      DATABASE_URL: 'postgresql://kajet:pass@localhost:5432/kajet',
      REDIS_URL: 'redis://localhost:6379',
    });

    expect(result.KAJET_EDITION).toBe('cloud');
  });

  it('should throw when DATABASE_URL is missing', () => {
    expect(() =>
      validateEnv({
        REDIS_URL: 'redis://localhost:6379',
      })
    ).toThrow(/DATABASE_URL/);
  });
});
