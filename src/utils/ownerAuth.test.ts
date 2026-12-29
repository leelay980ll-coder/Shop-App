import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_OWNER_PASSWORD,
  changeOwnerPassword,
  hashOwnerPassword,
  verifyOwnerPassword,
} from './ownerAuth.ts';

test('verifyOwnerPassword supports default PIN when unset and rejects wrong PIN', () => {
  assert.equal(verifyOwnerPassword(DEFAULT_OWNER_PASSWORD), true);
  assert.equal(verifyOwnerPassword('0000'), false);
});

test('changeOwnerPassword validates current password, length, and confirmation cleanly', () => {
  const wrongCurrent = changeOwnerPassword({
    currentPassword: '9999',
    newPassword: 'abcd',
    confirmPassword: 'abcd',
  });
  assert.deepEqual(wrongCurrent, { ok: false, error: 'WRONG_CURRENT' });

  const tooShort = changeOwnerPassword({
    currentPassword: DEFAULT_OWNER_PASSWORD,
    newPassword: '12',
    confirmPassword: '12',
  });
  assert.deepEqual(tooShort, { ok: false, error: 'TOO_SHORT' });

  const mismatch = changeOwnerPassword({
    currentPassword: DEFAULT_OWNER_PASSWORD,
    newPassword: 'newpin99',
    confirmPassword: 'newpin88',
  });
  assert.deepEqual(mismatch, { ok: false, error: 'MISMATCH' });

  const success = changeOwnerPassword({
    currentPassword: DEFAULT_OWNER_PASSWORD,
    newPassword: 'mySecretPin88',
    confirmPassword: 'mySecretPin88',
  });
  assert.equal(success.ok, true);
  assert.ok(success.nextHash && success.nextHash !== hashOwnerPassword(DEFAULT_OWNER_PASSWORD));

  assert.equal(verifyOwnerPassword('7777', success.nextHash), false);
  assert.equal(verifyOwnerPassword('mySecretPin88', success.nextHash), true);
});
