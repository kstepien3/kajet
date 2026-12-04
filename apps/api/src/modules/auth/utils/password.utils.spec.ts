import { hashPassword, verifyPassword, verifyPasswordConstantTime } from './password.utils';

describe('password.utils', () => {
  it('should hash and verify a matching password using scrypt', async () => {
    const hash = await hashPassword('super-secret-password');

    expect(hash).toMatch(/^scrypt\$[\da-f]{32}\$[\da-f]{128}$/);
    await expect(verifyPassword('super-secret-password', hash)).resolves.toBe(true);
    await expect(verifyPassword('wrong-password', hash)).resolves.toBe(false);
  });

  it('should produce unique salts for identical passwords', async () => {
    const hash1 = await hashPassword('same-password');
    const hash2 = await hashPassword('same-password');

    expect(hash1).not.toBe(hash2);
  });

  it('should return false for malformed hashes or null stored hashes in constant-time helper', async () => {
    await expect(verifyPassword('password', 'not-a-valid-hash')).resolves.toBe(false);
    await expect(verifyPasswordConstantTime('password', null)).resolves.toBe(false);
  });
});
