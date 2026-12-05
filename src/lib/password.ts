import bcrypt from 'bcryptjs';

// ~250ms per hash on typical hardware; raise as hardware gets faster.
const COST = 12;

export function hashPassword(password: string) {
  return bcrypt.hash(password, COST);
}

export function verifyPassword(password: string, hash: string) {
  return bcrypt.compare(password, hash);
}

// Compared against when an email has no account, so a failed login takes the
// same time either way and doesn't reveal which emails are registered.
let dummyHash: Promise<string> | undefined;

export async function verifyNothing(password: string) {
  dummyHash ??= bcrypt.hash('no-such-account', COST);
  await bcrypt.compare(password, await dummyHash);
  return false;
}
