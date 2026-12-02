import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';

const SCRYPT_PREFIX = 'scrypt';
const SALT_BYTES = 16;
const KEY_LENGTH = 64;
const SCRYPT_OPTIONS = { N: 16_384, r: 8, p: 1 } as const;
const DUMMY_HASH = `${SCRYPT_PREFIX}$${'0'.repeat(SALT_BYTES * 2)}$${'0'.repeat(KEY_LENGTH * 2)}`;

function deriveKey(password: string, saltHex: string): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, saltHex, KEY_LENGTH, SCRYPT_OPTIONS, (err, derivedKey) => {
      if (err) {
        reject(err);
        return;
      }
      resolve(derivedKey);
    });
  });
}

/** Hashes a plaintext password using scrypt with a random 16-byte salt. */
export async function hashPassword(password: string): Promise<string> {
  const saltHex = randomBytes(SALT_BYTES).toString('hex');
  const derived = await deriveKey(password, saltHex);
  return `${SCRYPT_PREFIX}$${saltHex}$${derived.toString('hex')}`;
}

/** Verifies a plaintext password against a stored `scrypt$salt$hash` string in constant time. */
export async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== SCRYPT_PREFIX) {
    return false;
  }

  const [, saltHex, expectedHex] = parts;
  if (!/^[\da-f]{32}$/.test(saltHex) || !/^[\da-f]{128}$/.test(expectedHex)) {
    return false;
  }

  const expectedBuffer = Buffer.from(expectedHex, 'hex');
  const derivedBuffer = await deriveKey(password, saltHex);
  if (expectedBuffer.length !== derivedBuffer.length) {
    return false;
  }

  return timingSafeEqual(expectedBuffer, derivedBuffer);
}

/** Runs constant-time verification even when no user record exists to avoid timing leaks. */
export async function verifyPasswordConstantTime(password: string, storedHash: string | null): Promise<boolean> {
  if (!storedHash) {
    await verifyPassword(password, DUMMY_HASH);
    return false;
  }
  return verifyPassword(password, storedHash);
}
