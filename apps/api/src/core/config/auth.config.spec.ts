import { existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { parseJwtExpiresInSeconds, resolveJwtSecret } from './auth.config';

describe('auth.config', () => {
  function setup() {
    const dir = mkdtempSync(join(tmpdir(), 'kajet-jwt-test-'));
    const secretPath = join(dir, 'nested', 'jwt.secret');
    return {
      secretPath,
      cleanup: () => rmSync(dir, { recursive: true, force: true }),
    };
  }

  it('should return explicit JWT_SECRET when provided', () => {
    const { secretPath, cleanup } = setup();
    try {
      const secret = resolveJwtSecret({
        edition: 'self-hosted',
        jwtSecret: 'explicit-secret-at-least-32-chars-long',
        jwtSecretPath: secretPath,
      });

      expect(secret).toBe('explicit-secret-at-least-32-chars-long');
      expect(existsSync(secretPath)).toBe(false);
    } finally {
      cleanup();
    }
  });

  it('should generate, persist with 0600 mode, and reuse secret when self-hosted file is absent', () => {
    const { secretPath, cleanup } = setup();
    try {
      const first = resolveJwtSecret({
        edition: 'self-hosted',
        jwtSecretPath: secretPath,
      });

      expect(first).toMatch(/^[\da-f]{64}$/);
      expect(existsSync(secretPath)).toBe(true);
      expect(readFileSync(secretPath, 'utf8').trim()).toBe(first);
      expect(statSync(secretPath).mode % 0o1000).toBe(0o600);

      const second = resolveJwtSecret({
        edition: 'self-hosted',
        jwtSecretPath: secretPath,
      });
      expect(second).toBe(first);
    } finally {
      cleanup();
    }
  });

  it('should reject an existing secret file shorter than 32 characters when self-hosted', () => {
    const { secretPath, cleanup } = setup();
    try {
      const parent = dirname(secretPath);
      rmSync(parent, { recursive: true, force: true });
      resolveJwtSecret({ edition: 'self-hosted', jwtSecretPath: secretPath });
      writeFileSync(secretPath, 'too-short', 'utf8');

      expect(() =>
        resolveJwtSecret({
          edition: 'self-hosted',
          jwtSecretPath: secretPath,
        })
      ).toThrow(/at least 32 characters/);
    } finally {
      cleanup();
    }
  });

  it('should throw when KAJET_EDITION is cloud and JWT_SECRET is missing', () => {
    const { secretPath, cleanup } = setup();
    try {
      expect(() =>
        resolveJwtSecret({
          edition: 'cloud',
          jwtSecretPath: secretPath,
        })
      ).toThrow(/JWT_SECRET/);
    } finally {
      cleanup();
    }
  });

  it('should parse duration strings and numeric strings when valid and throw when invalid', () => {
    expect(parseJwtExpiresInSeconds('7d')).toBe(604_800);
    expect(parseJwtExpiresInSeconds('1h')).toBe(3600);
    expect(parseJwtExpiresInSeconds('900')).toBe(900);
    expect(() => parseJwtExpiresInSeconds('invalid')).toThrow(/JWT_EXPIRES_IN/);
  });
});
