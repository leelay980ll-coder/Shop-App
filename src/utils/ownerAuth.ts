export const DEFAULT_OWNER_PASSWORD = '7777';

/**
 * Synchronous salted 64-bit hash so owner passwords are never stored in plain text
 * and verification works instantaneously in offline Mini Apps as well as Node tests.
 */
export function hashOwnerPassword(rawPassword: string): string {
  const normalized = String(rawPassword ?? '');
  const salted = `xvshop:owner:v1:${normalized}`;
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < salted.length; i += 1) {
    const code = salted.charCodeAt(i);
    h1 ^= code;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= code + ((i + 1) * 31);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  const part1 = (h1 >>> 0).toString(16).padStart(8, '0');
  const part2 = (h2 >>> 0).toString(16).padStart(8, '0');
  return `v1:${part1}${part2}`;
}

export function verifyOwnerPassword(
  inputPassword: string,
  storedHash?: string | null
): boolean {
  const cleanStored = String(storedHash ?? '').trim();
  const targetHash = cleanStored || hashOwnerPassword(DEFAULT_OWNER_PASSWORD);
  const candidateHash = hashOwnerPassword(String(inputPassword ?? ''));

  if (candidateHash.length !== targetHash.length) return false;
  let diff = 0;
  for (let i = 0; i < candidateHash.length; i += 1) {
    diff |= candidateHash.charCodeAt(i) ^ targetHash.charCodeAt(i);
  }
  return diff === 0;
}

export interface ChangePasswordResult {
  ok: boolean;
  error?: 'WRONG_CURRENT' | 'TOO_SHORT' | 'MISMATCH';
  nextHash?: string;
}

export function changeOwnerPassword(params: {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
  storedHash?: string | null;
}): ChangePasswordResult {
  if (!verifyOwnerPassword(params.currentPassword, params.storedHash)) {
    return { ok: false, error: 'WRONG_CURRENT' };
  }
  const nextClean = String(params.newPassword ?? '').trim();
  if (nextClean.length < 4 || nextClean.length > 32) {
    return { ok: false, error: 'TOO_SHORT' };
  }
  if (nextClean !== String(params.confirmPassword ?? '').trim()) {
    return { ok: false, error: 'MISMATCH' };
  }
  return {
    ok: true,
    nextHash: hashOwnerPassword(nextClean),
  };
}
