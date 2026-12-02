import { randomBytes } from 'node:crypto';
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

export const DEFAULT_JWT_SECRET_PATH = './storage/jwt.secret';
export const SESSION_COOKIE_NAME = 'kajet_session';
export const MIN_JWT_SECRET_LENGTH = 32;

export interface ResolveJwtSecretOptions {
  edition: 'self-hosted' | 'cloud';
  jwtSecret?: string;
  jwtSecretPath?: string;
}

const DURATION_MULTIPLIERS: Record<string, number> = {
  s: 1,
  m: 60,
  h: 3600,
  d: 86_400,
  w: 604_800,
};

/** Resolves the HS256 signing secret from env or self-hosted persistent secret file. */
export function resolveJwtSecret(options: ResolveJwtSecretOptions): string {
  const envSecret = options.jwtSecret?.trim();
  if (envSecret) {
    return envSecret;
  }

  if (options.edition === 'cloud') {
    throw new Error('JWT_SECRET is required when KAJET_EDITION=cloud');
  }

  const trimmedPath = options.jwtSecretPath?.trim();
  const secretPath = resolve(trimmedPath && trimmedPath.length > 0 ? trimmedPath : DEFAULT_JWT_SECRET_PATH);
  if (existsSync(secretPath)) {
    const existing = readFileSync(secretPath, 'utf8').trim();
    if (existing.length > 0) {
      if (existing.length < MIN_JWT_SECRET_LENGTH) {
        throw new Error(`JWT secret file at "${secretPath}" must be at least ${MIN_JWT_SECRET_LENGTH} characters`);
      }
      return existing;
    }
  }

  const generated = randomBytes(32).toString('hex');
  mkdirSync(dirname(secretPath), { recursive: true });
  writeFileSync(secretPath, generated, { mode: 0o600, encoding: 'utf8' });
  try {
    chmodSync(secretPath, 0o600);
  } catch {
    // POSIX chmod may fail on unsupported filesystems
  }

  return generated;
}

/** Parses duration strings (e.g. `7d`, `1h`) or numeric seconds into integer seconds. */
export function parseJwtExpiresInSeconds(raw: string): number {
  const normalized = raw.trim();
  if (/^\d+$/.test(normalized)) {
    const parsed = Number.parseInt(normalized, 10);
    if (parsed > 0) {
      return parsed;
    }
  }

  const match = /^(\d+)\s*([smhdw])$/.exec(normalized);
  if (match) {
    const amount = Number.parseInt(match[1], 10);
    const multiplier = DURATION_MULTIPLIERS[match[2]];
    if (amount > 0 && multiplier) {
      return amount * multiplier;
    }
  }

  throw new Error(`Invalid JWT_EXPIRES_IN value "${raw}". Use seconds or a duration like 1h, 7d.`);
}
