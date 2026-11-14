import crypto from 'node:crypto';

const userCodeAlphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateUserCode() {
  return Array.from(
    { length: 6 },
    () => userCodeAlphabet[crypto.randomInt(userCodeAlphabet.length)],
  ).join('');
}
