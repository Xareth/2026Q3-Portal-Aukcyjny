/**
 * Opis: Hashowanie i weryfikacja haseł (bcryptjs). Zgodne z wzorcem "Wzór API".
 */
import bcrypt from 'bcryptjs';

const BCRYPT_ROUNDS = 12;
const BCRYPT_PREFIX_RE = /^\$2[aby]\$/;

export function isBcryptHash(value: string): boolean {
  return BCRYPT_PREFIX_RE.test(value);
}

export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, BCRYPT_ROUNDS);
}

export async function verifyPassword(plain: string, stored: string): Promise<boolean> {
  if (isBcryptHash(stored)) {
    return bcrypt.compare(plain, stored);
  }
  return plain === stored;
}
